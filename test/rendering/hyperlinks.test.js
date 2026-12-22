import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, '../..');

// Strips SGR codes and OSC 8 hyperlink sequences (plain or tmux DCS-wrapped)
const stripAll = (s) => s
  .replaceAll(/\u001BPtmux;[\s\S]*?\u001B\\/g, '')
  .replaceAll(/\u001B\]8;;[^\u0007]*\u0007/g, '')
  .replaceAll(/\u001B\[[0-9;]*m/g, '');

// Hyperlink support and tmux detection are read from environment at import time,
// so render in a child process with a controlled environment.
const render = (markdown, environment) => {
  const script = `
    import { renderMarkdown } from ${JSON.stringify(join(PROJECT_ROOT, 'index.js'))};
    process.stdout.write(renderMarkdown(${JSON.stringify(markdown)}, { lineWidth: { value: 40 } }));
  `;
  const childEnvironment = { ...process.env, FORCE_HYPERLINK: '1', ...environment };
  if (!environment.TMUX) delete childEnvironment.TMUX;
  const result = spawnSync('node', ['--input-type=module', '-e', script], {
    env: childEnvironment,
    encoding: 'utf8',
  });
  assert.strictEqual(result.status, 0, result.stderr);
  return result.stdout;
};

const MARKDOWN = 'Read the [Contributor Covenant](https://example.com/a) and [GitHub](https://example.com/b) and [Node](https://example.com/c) rules before you start contributing.';
const EXPECTED_WORDS = MARKDOWN.replaceAll(/\[([^\]]+)\]\([^)]+\)/g, '$1').split(/\s+/);

describe('Hyperlinks', () => {
  for (const [name, environment] of [['outside tmux', { TERM: 'xterm-256color' }], ['inside tmux', { TMUX: '/tmp/tmux-1000/default,1,0', TERM: 'tmux-256color' }]]) {
    it(`wrapped paragraph keeps link text intact ${name}`, () => {
      const output = render(MARKDOWN, environment);
      const words = stripAll(output).split(/\s+/).filter(Boolean);
      assert.deepStrictEqual(words, EXPECTED_WORDS);
    });

    it(`emits plain OSC 8 hyperlinks ${name}`, () => {
      const output = render(MARKDOWN, environment);
      assert.ok(output.includes('\u001B]8;;https://example.com/b\u0007'));
      assert.ok(!output.includes('\u001BPtmux;'));
    });
  }
});

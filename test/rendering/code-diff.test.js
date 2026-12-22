import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import stringWidth from 'string-width';

import { renderHTML, renderMarkdown } from '../../index.js';

const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const ESC = '\u{1B}';
const FENCE = '```';

const PATCH = [
  '--- a/app.js',
  '+++ b/app.js',
  '@@ -1,3 +1,3 @@',
  ' const a = 1;',
  '-const b = 2;',
  '+const b = 3;',
  '+  indented();',
].join('\n');

const EXPECTED = [
  '   --- a/app.js',
  '   +++ b/app.js',
  '   @@ -1,3 +1,3 @@',
  '   const a = 1;',
  ' - const b = 2;',
  ' + const b = 3;',
  ' +   indented();',
];

const options = (block = {}, width = 80) => ({ lineWidth: { value: width }, theme: { code: { block } } });
const fenced = (language, source) => `${FENCE}${language}\n${source}\n${FENCE}`;
const lines = (output) => stripVTControlCharacters(output).split('\n').filter((line) => line.trim() !== '');

describe('Diff code blocks', () => {
  it('shows every marker once and keeps the code aligned', () => {
    assert.deepStrictEqual(lines(renderMarkdown(fenced('diff', PATCH), options())), EXPECTED);
  });

  it('does not double the space after the marker in hand-written diffs', () => {
    const source = '  if (a) {\n-   b();\n+   c();\n+\n  }\n~ note';
    assert.deepStrictEqual(lines(renderMarkdown(fenced('diff', source), options())), [
      '   if (a) {', ' -   b();', ' +   c();', ' + ', '   }', ' ~ note',
    ]);
  });

  it('prints the same text without colors', () => {
    const childEnvironment = { ...process.env, NO_COLOR: '1' };
    delete childEnvironment.FORCE_COLOR;
    const { stdout, stderr } = spawnSync('node', [join(PROJECT_ROOT, 'bin/markdown.js'), '--width', '80'], {
      input: fenced('diff', PATCH),
      env: childEnvironment,
      encoding: 'utf8',
    });
    assert.strictEqual(stderr, '');
    assert.deepStrictEqual(stdout.split('\n').filter((line) => line.trim() !== ''), EXPECTED);
  });

  it('uses the colors from code.block.diff', () => {
    const output = renderMarkdown(fenced('diff', '+new\n-old'), options({
      diff: { added: { color: 'cyan', indicator: { marker: 'A', color: 'magenta' } } },
    }));
    assert.ok(output.includes(`${ESC}[35mA${ESC}[39m ${ESC}[36mnew${ESC}[39m`), JSON.stringify(output));
    assert.ok(output.includes(`${ESC}[41m`), 'removed lines keep the default color');
  });

  it('can be enabled for any language with data-cli-block-diff-enabled', () => {
    const output = renderHTML('<pre><code class="language-js" data-cli-block-diff-enabled="true"> a();\n-b();\n+c();</code></pre>', options());
    assert.deepStrictEqual(lines(output), ['   a();', ' - b();', ' + c();']);
  });

  it('can be disabled for a diff block', () => {
    const output = renderHTML('<pre><code class="language-diff" data-cli-block-diff-enabled="false">+a\n-b</code></pre>', options());
    assert.deepStrictEqual(lines(output), [' 1 +a', ' 2 -b']);
  });

  it('leaves code without changes alone when diffs are enabled in the theme', () => {
    const source = 'const sum = a\n  + b\n  - c;';
    const output = renderMarkdown(fenced('js', source), options({ diff: { enabled: true } }));
    assert.deepStrictEqual(lines(output), [' 1 const sum = a', ' 2   + b', ' 3   - c;']);
  });

  it('wraps long lines within the width and does not color the gutter', () => {
    const output = renderMarkdown(fenced('diff', `+${'word '.repeat(30).trim()}`), options({}, 40));
    const printed = lines(output);
    assert.ok(printed.length > 1);
    assert.ok(printed.every((line) => stringWidth(line) <= 40), printed.join('\n'));
    assert.ok(printed.slice(1).every((line) => line.startsWith(' ↳ word')), printed.join('\n'));
    for (const line of output.split('\n').filter((text) => text.includes('↳'))) {
      assert.ok(line.indexOf('↳') < line.indexOf(`${ESC}[42m`), JSON.stringify(line));
    }
  });
});

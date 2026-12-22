import { describe, it } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const PROJECT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const HTML = '<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>';

// Color support is detected from environment/TTY at import time, so render in a child process
const render = (environment) => {
  const childEnvironment = { ...process.env, ...environment };
  for (const key of ['FORCE_COLOR', 'NO_COLOR']) {
    if (!(key in environment)) delete childEnvironment[key];
  }
  const result = spawnSync('node', [join(PROJECT_ROOT, 'bin/html.js')], {
    input: HTML,
    env: childEnvironment,
    encoding: 'utf8',
  });
  assert.strictEqual(result.status, 0, result.stderr);
  return result.stdout;
};

describe('Table border color', () => {
  it('emits no ANSI codes when stdout is not a TTY', () => {
    const output = render({ COLORTERM: 'truecolor' });
    assert.ok(output.includes('┌'));
    assert.ok(!output.includes('\u001B['), JSON.stringify(output));
  });

  it('emits no ANSI codes with NO_COLOR', () => {
    const output = render({ NO_COLOR: '1', FORCE_COLOR: '1' });
    assert.ok(!output.includes('\u001B['), JSON.stringify(output));
  });

  it('colors borders with the theme color when color is forced', () => {
    const output = render({ FORCE_COLOR: '1' });
    assert.ok(output.includes('\u001B[90m┌'), JSON.stringify(output));
  });
});

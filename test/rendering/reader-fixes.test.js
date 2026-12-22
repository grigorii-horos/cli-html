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
const BEL = '\u{07}';
const FENCE = '```';

const width = (value, extra = {}) => ({ lineWidth: { value }, ...extra });
const plain = (text) => stripVTControlCharacters(text);
const html = (source, columns = 80, extra = {}) => plain(renderHTML(source, width(columns, extra)));
const markdown = (source, columns = 80, extra = {}) => plain(renderMarkdown(source, width(columns, extra)));

// Joins the text of one table column, so hard-wrapped words can be compared
const columnText = (output, index) => output.split('\n')
  .filter((line) => line.startsWith('│'))
  .map((line) => line.split('│')[index + 1].trim())
  .join('');

describe('Terminal control characters in documents', () => {
  // Render without colors, so any escape character must come from the document
  const render = (source, format) => {
    const childEnvironment = { ...process.env, NO_COLOR: '1', FORCE_HYPERLINK: '0' };
    delete childEnvironment.FORCE_COLOR;
    const result = spawnSync('node', [join(PROJECT_ROOT, `bin/${format}.js`)], { input: source, env: childEnvironment, encoding: 'utf8' });
    assert.strictEqual(result.status, 0, result.stderr);
    return result.stdout;
  };

  it('drops raw escape sequences from Markdown, including code', () => {
    const attack = `${ESC}]52;c;aGk=${BEL}${ESC}[2J`;
    const output = render(`safe${attack} text\n\n${FENCE}\ncode${attack}\n${FENCE}\n`, 'markdown');
    assert.ok(!output.includes(ESC) && !output.includes(BEL), JSON.stringify(output));
    assert.ok(output.includes('safe text'));
    assert.ok(output.includes('code'));
    assert.ok(!output.includes('52;c'));
  });

  it('drops escape characters written as HTML entities, in text and attributes', () => {
    const output = render('<p>a&#27;]0;title&#7;b</p><img alt="pic&#27;[2J"><p title="x">c&#x9b;d</p>', 'html');
    assert.ok(!output.includes(ESC) && !output.includes(BEL), JSON.stringify(output));
    assert.ok(output.includes('ab'));
    assert.ok(output.includes('pic'));
  });

  it('drops 8-bit control characters and never leaves a partial sequence behind', () => {
    const output = render(`x\u{9B}31my ${ESC}${ESC}[31m[2Jz`, 'markdown');
    assert.ok(!/[\u{00}-\u{08}\u{0B}-\u{1F}\u{7F}-\u{9F}]/u.test(output), JSON.stringify(output));
  });

  it('does not let a carriage return overwrite the line', () => {
    assert.ok(!render('<pre>rm -rf&#13;ls</pre>', 'html').includes('\r'));
  });

  it('keeps tabs and line breaks in preformatted text', () => {
    assert.ok(html('<pre>a\tb\nc</pre>').includes('a\tb\n c'));
  });
});

describe('Table columns', () => {
  const long = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor';

  it('keeps long words whole while other columns can shrink', () => {
    const output = markdown(`|Option|Type|Description|\n|-|-|-|\n|\`--very-long-option-name\`|string|${long}|`, 60);
    assert.ok(output.includes('--very-long-option-name'), output);
  });

  it('breaks a word that cannot fit instead of truncating it', () => {
    const word = 'abcdefghij'.repeat(12);
    const output = markdown(`|A|B|\n|-|-|\n|${word}|${long}|`, 60);
    assert.ok(!output.includes('…'), output);
    assert.strictEqual(columnText(output, 0), `A${word}`);
    assert.ok(output.split('\n').every((line) => stringWidth(line) <= 60), output);
  });

  it('breaks long words with alignment indicators and inside code blocks', () => {
    const word = 'abcdefghij'.repeat(12);
    const theme = { theme: { table: { alignment: { enabled: true } } } };
    const aligned = markdown(`|A|\n|-:|\n|${word}|`, 60, theme);
    assert.ok(!aligned.includes('…'), aligned);
    const code = html(`<table><tr><td><pre><code>${word}</code></pre></td></tr></table>`, 60);
    assert.ok(!code.includes('…'), code);
    assert.strictEqual((code.match(/[a-j]/g) ?? []).length, word.length);
  });

  it('moves a value below its label when the list view is too narrow for both', () => {
    const output = markdown(`|Name|Description|\n|-|-|\n|a|${long}|`, 40);
    assert.ok(output.includes('Name: a\nDescription:\nLorem ipsum'), output);
    assert.ok(output.split('\n').every((line) => stringWidth(line) <= 40), output);
  });

  // Limits are far above the expected time (well under a second) but far below
  // the time these documents took with quadratic or exponential work
  const timed = (render) => {
    const start = performance.now();
    const output = render();
    return { output, seconds: (performance.now() - start) / 1000 };
  };

  it('renders deeply nested tables without doubling the work per level', () => {
    let source = long;
    for (let level = 0; level < 18; level++) source = `<table><tr><td>${source}</td><td>side</td></tr></table>`;
    const { output, seconds } = timed(() => html(source, 100));
    assert.ok(seconds < 5, `took ${seconds}s`);
    assert.strictEqual(output.match(/side/g).length, 18, output);
    assert.ok(output.includes('tempor'), output);
  });

  it('renders long cells in linear time', () => {
    const cell = `${long} `.repeat(20);
    const source = `|Name|Description|\n|-|-|\n${`|item|${cell}|\n`.repeat(40)}`;
    const { output, seconds } = timed(() => renderMarkdown(source, width(100)));
    assert.ok(seconds < 5, `took ${seconds}s`);
    assert.ok(!output.includes(`${ESC}[10m`));
  });
});

describe('Deep nesting', () => {
  it('keeps the text of content nested deeper than the limit', () => {
    const nested = (levels) => `${'<div>'.repeat(levels)}<p>deep <b>text</b></p><p>second</p><script>hidden()</script>${'</div>'.repeat(levels)}`;
    for (const levels of [120, 3000]) {
      const output = html(`<p>top</p>${nested(levels)}<p>after</p>`);
      assert.match(output, /deep text\s+second/, String(levels));
      assert.ok(output.includes('after'));
      assert.ok(!output.includes('hidden'));
    }
  });
});

describe('Front matter', () => {
  it('is not rendered', () => {
    const output = markdown('---\ntitle: Post\ntags: [a, b]\n---\n\n# Hello');
    assert.strictEqual(output.trim(), '# Hello');
  });

  it('accepts CRLF line endings and a "..." terminator', () => {
    assert.strictEqual(markdown('---\r\ntitle: Post\r\n---\r\n# Hello').trim(), '# Hello');
    assert.strictEqual(markdown('---\ntitle: Post\n...\n# Hello').trim(), '# Hello');
  });

  it('leaves thematic breaks and later "---" blocks alone', () => {
    assert.ok(markdown('---\nJust a paragraph\n---\n').includes('Just a paragraph'));
    assert.ok(markdown('---\n\nkey: value\n\n---\n').includes('key: value'));
    assert.ok(markdown('Intro\n\n---\nkey: value\n---\n').includes('key: value'));
  });
});

describe('Link targets', () => {
  const theme = { theme: { a: { href: { enabled: true } } } };

  it('shows relative targets', () => {
    assert.ok(markdown('[guide](./docs/guide.md)', 80, theme).includes('guide [./docs/guide.md]'));
    assert.ok(markdown('[guide](docs/guide.md#install)', 80, theme).includes('guide [docs/guide.md#install]'));
  });

  it('does not repeat the target when it is the link text', () => {
    assert.strictEqual(markdown('[LICENSE](LICENSE) and https://example.com', 80, theme).trim(), 'LICENSE and https://example.com');
  });

  it('does not show in-page anchors and unsupported schemes', () => {
    assert.strictEqual(markdown('[top](#top)', 80, theme).trim(), 'top');
    assert.strictEqual(html('<a href="javascript:alert(1)">run</a>', 80, theme).trim(), 'run');
  });

  it('ignores line breaks inside URLs and matches schemes case-insensitively', () => {
    assert.ok(html('<a href="HTTPS://example.com/a\nb">x</a>', 80, theme).includes('[HTTPS://example.com/ab]'));
  });
});

describe('Meter defaults', () => {
  it('uses max="1" like browsers when max is missing', () => {
    const output = html('<meter value="0.5"></meter>');
    assert.ok(output.includes(`[${'█'.repeat(15)}${'░'.repeat(15)}] 0.5/1`), output);
  });
});

describe('Meter in a table', () => {
  it('fits the bar into a narrow column', () => {
    const output = html('<table><tr><td>some long text in the first column of the table</td><td><meter value="0.5"></meter></td></tr></table>', 60);
    const bars = output.split('\n').filter((line) => line.includes('█'));
    assert.strictEqual(bars.length, 1, output);
    assert.match(bars[0], /\[█+░+\]/);
  });
});

describe('Alert colors', () => {
  it('match GitHub: caution is red, important is purple', () => {
    assert.ok(renderMarkdown('> [!CAUTION]\n> hot', width(80)).includes(`${ESC}[31m`));
    assert.ok(renderMarkdown('> [!IMPORTANT]\n> note', width(80)).includes(`${ESC}[35m`));
  });
});

describe('Code blocks without line numbers', () => {
  const theme = { theme: { code: { block: { numbers: { enabled: false }, label: { enabled: true } } } } };
  const source = `${FENCE}js\nconst a = 1;\n${FENCE}`;

  it('still show the language label', () => {
    assert.strictEqual(markdown(source, 80, theme).trim(), '[JavaScript]\n const a = 1;');
  });

  it('still highlight lines', () => {
    const output = renderHTML('<pre><code data-cli-highlight-lines="1" data-cli-numbers-enabled="false">a</code></pre>', width(80));
    assert.ok(output.includes(`${ESC}[103m`), JSON.stringify(output));
  });
});

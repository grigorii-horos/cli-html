# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [7.0.1] - Unreleased

### Fixed

- ```` ```diff ```` blocks: the `+` and `-` markers were printed twice without colors, and with colors the
  `code.block.diff` styles were not applied. The marker now takes the place of the line number once.
- `data-cli-block-diff-enabled="true"` had no effect on languages other than `diff`.
- `--- a/file` / `+++ b/file` headers and indented lines starting with `+` or `-` no longer count as changes.
- With `code.block.diff.enabled` in the theme, code without changes keeps its line numbers.

## [7.0.0] - 2026-12-22

### Breaking changes

- **Node.js 20 or newer is required** (`string-width` and `supports-hyperlinks` already needed it).
- **JSX support is optional.** `react`, `react-dom`, `@babel/core`, `@babel/preset-env` and
  `@babel/preset-react` are now optional peer dependencies. Install them to use `renderJSX()` or the
  `jsx` command:
  `npm install @babel/core @babel/preset-env @babel/preset-react react react-dom`.
  Both report what to install when they are missing.
- **Package `exports`.** Only `cli-html`, `cli-html/config.yaml` and `cli-html/package.json` can be
  imported; deep imports such as `cli-html/lib/...` are no longer allowed.
- **Removed internal modules** that were never used by the renderer: `lib/utils/streaming.js`,
  `validate-theme.js`, `debug.js`, `performance.js`, `errors.js` and ~30 unused helpers.
  `index.d.ts` no longer declares functions that `index.js` never exported.
- **CLI:** invalid arguments exit with code 2; unknown options are rejected instead of being treated
  as a file name. `--streaming` and `--verbose` (documented but never implemented) are accepted
  with a warning.
- **Terminal control sequences in documents are removed** (see Security). Text that was colored with
  ANSI codes before being passed to `renderHTML()` / `renderMarkdown()` loses those colors; use
  `data-cli-color` instead.
- **Visible output changes:**
  - content of `figure`, `details` and `fieldset` now uses the `color` from `config.yaml` (gray);
  - numbers of long ordered lists are right-aligned (` 9.` / `10.`);
  - alerts and `:::` containers color the quote bar instead of the body text;
  - footnote references render as `⁽1⁾` instead of `⁽[1]⁾`;
  - `[!CAUTION]` is red and `[!IMPORTANT]` is magenta, as on GitHub (they were the other way round);
  - `<meter>` without `max` uses `max="1"` like browsers (it was 100);
  - YAML front matter at the start of a Markdown file is not rendered;
  - relative link targets are shown next to the link text, and a target equal to the text is not repeated.

### Security

- Escape sequences and control characters in the document (raw or written as entities like `&#27;`)
  reached the terminal, so a page could change the window title, write to the clipboard or repaint the
  screen. They are now removed from text and attributes.
- `markdown-it` and `parse5` updated to versions without known denial-of-service issues.

### Added

- `--width <n>` option for `html`, `markdown`/`md` and `jsx`; `-h`/`--help`; `-` reads stdin.
- CSS `text-align` (`left`/`center`/`right`/`start`/`end`) and the `align` attribute on block elements.
- Markdown `::: name [title]` containers.
- `<ol reversed>` and `<li value>`.
- Table cell padding: `table.padding` / `data-cli-padding-left` / `-right`.
- Table border color in the theme: `table.border.color`.
- `details.collapse.enabled` / `data-cli-collapse-enabled` to show only the summary of a closed `<details>`.
- `kbd` key styling (`data-cli-key-*`) and `del`/`ins` diff markers (`data-cli-diff-*`) as data attributes.
- `data-cli-*` names that follow the config path (`data-cli-block-numbers-*`, `data-cli-checkbox-checked-*`,
  `data-cli-border-color`, `data-cli-color-indicator-marker`, `data-cli-animation-indicator-*`, ...);
  the older short names keep working as aliases.
- `fieldset.required` and `optgroup.disabled` theme settings.
- A warning (`CliHtmlRenderWarning`) when a tag fails to render or content is nested too deeply,
  instead of silently dropping it.

### Fixed

- Words wider than their table column were cut off with `…`; columns now keep whole words where possible
  and break only words that cannot fit. `<meter>` bars adapt to the column width.
- Tables printed color codes for their borders even with `NO_COLOR` or when piped.
- Links inside tmux were wrapped in a passthrough sequence that broke wrapped lines.
- Content nested deeper than 100 levels was dropped; the limit is now 256 and deeper content is
  rendered as plain text.
- Code blocks without line numbers lost their language label and highlighted lines.
- List view of tables: long values no longer run past the line width.
- ```` ```diff ```` code blocks and code blocks with an unknown language rendered empty.
- HTML entities were decoded twice (`&amp;lt;` showed as `<`).
- Theme shorthand `h1: "red"` wiped out markers and other settings instead of setting the color;
  themes with color functions were mixed up by the theme cache.
- `checked="checked"` / `checked="true"` checkboxes and radios rendered unchecked.
- `<meta name="cli-render-*">` could overwrite any setting with a boolean; only `line-width` and
  `ascii-mode` are accepted now.
- CLI config files with a `theme:` key lost `lineWidth` and `asciiMode`; `| head` crashed with EPIPE.
- Output wider than the line width: headings, `dialog`, `figure`, `details`, `fieldset` (content,
  titles, and boxes re-wrapped at the terminal width), wide tables, numbered code blocks.
- `<center>` did not center against the line width.
- Tables: `table.responsive.enabled` from the theme was ignored, responsive mode printed literal `\n`,
  only the first `<thead>` row was shown, row numbers skipped the first row of header-less tables,
  `round`/`classic` border styles were not recognized, the border color recolored box characters
  inside cells, and empty `td`/`tr` colors did not inherit from `tbody`/`tfoot`/`table`.
- Lists: `start="abc"` printed `NaN`, invalid `type` printed `undefined`, roman numerals for 0,
  misaligned continuation lines after item 10, `ul`/`ol` colors were ignored.
- `meter`: `NaN` and empty bars for `min == max` or invalid values, thresholds from `config.yaml`
  and `optimum` ignored, only the first `%v` in a label was replaced.
- `progress` with `max <= 0`, disabled `<select>`, `<option label>`, media titles from `<source>` or
  URLs with a query string, negative password counts, the color input indicator marker.
- Blockquote, figure, details and fieldset content color; fieldset legend color and `required-enabled`.

### Performance

- Tables with long cells took quadratic time (20 rows of 1200 characters: 4.2 s, now 0.1 s).
- Nested tables render in a single measuring pass, so the render cache that hid their cost is removed
  (together with the `CACHE_RENDER` and `ENABLE_AUTO_GC` environment variables).

### Internal

- CI: `package-lock.json` is committed (every job failed at `npm ci`), lint is enforced with zero
  warnings, the Node matrix is 20/22/24, and every example is rendered and checked for warnings.
- Snapshot tests for all examples (`UPDATE_SNAPSHOTS=1 npm test` to refresh); coverage went from
  87% to 97% of lines.
- Documentation, types (`index.d.ts`), `DATA_ATTRIBUTES.md`, `examples/THEMES.md` and the examples
  now match what the code reads.

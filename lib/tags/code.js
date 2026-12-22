import chalk from 'chalk';
import { highlight, supportsLanguage } from 'cli-highlight';
import stringWidth from 'string-width';
import wrapAnsi from 'wrap-ansi';

import { blockTag } from '../tag-helpers/block-tag.js';
import inlineTag from '../tag-helpers/inline-tag.js';
import { getAttribute, indentify } from '../utilities.js';
import { getAttr } from '../core/attr.js';
import { applyColor as applyColorCore } from '../core/color.js';
import { languages } from '../data/languages.js';
import { trimTrailingNewline } from '../utils/string.js';

/**
 * Read a data-cli-* attribute of a code block feature. The canonical name keeps
 * every config level (`code.block.numbers.color` -> data-cli-block-numbers-color);
 * the shorter name without `block-` is still accepted.
 * @param {object} tag - <code> tag
 * @param {string} path - Path below `code.block`
 * @param {string} [legacyPath] - Older attribute path
 * @returns {string | null} - Attribute value
 */
const blockAttr = (tag, path, legacyPath = path) => getAttr(tag, `block.${path}`) ?? getAttr(tag, legacyPath);

/**
 * Create a language label for code block
 * @param {string} langName - Language name (e.g., 'js', 'python')
 * @param {object} options - Label options
 * @returns {string} - Formatted language label
 */
const createLanguageLabel = (langName, options) => {
  const {
    color = 'white',
    prefixMarker = '',
    prefixColor = 'white',
    suffixMarker = '',
    suffixColor = 'white',
  } = options;

  // Get language display name
  const displayName = languages[langName] || langName.toUpperCase();

  // Build label parts
  const parts = [];

  if (prefixMarker) {
    const styledPrefix = applyColorCore(prefixColor, prefixMarker);
    parts.push(styledPrefix);
  }

  // Apply color to the language name
  const styledDisplayName = applyColorCore(color, displayName);
  parts.push(styledDisplayName);

  if (suffixMarker) {
    const styledSuffix = applyColorCore(suffixColor, suffixMarker);
    parts.push(styledSuffix);
  }

  return parts.join('');
};

/**
 * Detect diff line type from content
 * @param {string} line - Code line
 * @returns {string} - Diff type: 'added', 'removed', 'modified', 'unchanged'
 */
const detectDiffType = (line) => {
  const trimmed = line.trim();
  if (trimmed.startsWith('+ ') || trimmed.startsWith('+')) {
    return 'added';
  }
  if (trimmed.startsWith('- ') || trimmed.startsWith('-')) {
    return 'removed';
  }
  if (trimmed.startsWith('~ ') || trimmed.startsWith('~')) {
    return 'modified';
  }
  return 'unchanged';
};

/**
 * Apply diff styling to a line
 * @param {string} line - Code line
 * @param {string} diffType - Diff type
 * @param {object} diffConfig - Diff configuration from theme
 * @returns {object} - {styledLine, indicator}
 */
const applyDiffStyling = (line, diffType, diffConfig) => {
  if (!diffConfig || !diffConfig.enabled) {
    return { styledLine: line, indicator: '' };
  }

  const typeConfig = diffConfig[diffType];
  if (!typeConfig) {
    return { styledLine: line, indicator: '' };
  }

  // Apply color to line
  let styledLine = line;
  if (typeConfig.color) {
    styledLine = applyColorCore(typeConfig.color, line);
  }

  // Get indicator
  let indicator = '';
  if (typeConfig.indicator && typeConfig.indicator.marker) {
    const markerText = typeConfig.indicator.marker;
    indicator = typeConfig.indicator.color
      ? applyColorCore(typeConfig.indicator.color, markerText)
      : markerText;
  }

  return { styledLine, indicator };
};

/**
 * Wrap a line of code, keeping its indentation. Inside table columns
 * (context.hardWrap) words that don't fit are broken instead of cut off.
 * @param {string} line - Styled code line
 * @param {number} width - Available width
 * @param {object} context - Rendering context
 * @returns {string} - Wrapped line
 */
const wrapCodeLine = (line, width, context) => (context.hardWrap
  ? wrapAnsi(line, Math.max(1, width), { hard: true, trim: false })
  : wrapAnsi(`|${line}|`, width, { trim: true }).slice(1, -1));

export const code = (tag, context) => inlineTag((value, tag) => {
  const classAttributes = getAttribute(tag, 'class', '').split(' ');

  const content = trimTrailingNewline(value);

  let langName = null;

  // eslint-disable-next-line unicorn/no-array-for-each
  classAttributes.forEach((classAttribute) => {
    if (classAttribute.startsWith('language-')) {
      langName = classAttribute.slice(9);
    }
    if (classAttribute.startsWith('lang-')) {
      langName = classAttribute.slice(5);
    }
  });

  // Handle inline code separately (before syntax highlighting)
  if (tag.parentNode.nodeName !== 'pre') {
    const styledValue = applyColorCore(getAttr(tag, 'color') ?? context.theme.code.color, content);
    return styledValue;
  }

  // Apply custom code color if provided (for block code)
  // Use block.color if enabled and specified, otherwise fallback to default code.color
  const blockColor = context.theme.code.block?.enabled && context.theme.code.block?.color
    ? context.theme.code.block.color
    : context.theme.code.color;

  const customColor = getAttr(tag, 'color');
  const codeColorFunction = (text) => applyColorCore(customColor ?? blockColor, text);

  // Unknown languages fall back to plain block coloring instead of throwing
  const codeValue = langName && supportsLanguage(langName)
    ? highlight(content, {
      language: langName,
      theme: {
        comment: chalk.blackBright,
      },
    })
    : codeColorFunction(content);

  const codeValueLines = codeValue.split('\n');

  // Diff mode detection
  const diffEnabledRaw = blockAttr(tag, 'diff.enabled');
  const diffEnabled = diffEnabledRaw !== null
    ? diffEnabledRaw === 'true'
    : (context.theme.code.block?.diff?.enabled === true || langName === 'diff');

  // Get diff config and force enable if language is 'diff'
  const baseDiffConfig = context.theme.code.block?.diff;
  const diffConfig = (diffEnabled && langName === 'diff')
    ? { ...baseDiffConfig, enabled: true }
    : baseDiffConfig;

  // Check custom attribute first, then theme
  const numbersEnabledRaw = blockAttr(tag, 'numbers.enabled');
  const showLineNumbers = numbersEnabledRaw !== null
    ? (numbersEnabledRaw === 'true' || numbersEnabledRaw === '1')
    : context.theme.code.block?.numbers?.enabled;

  // Highlight lines support (parse "1,3,5-7" format)
  const highlightLines = new Set();
  const highlightLinesRaw = getAttr(tag, 'highlight.lines');
  if (highlightLinesRaw) {
    const parts = highlightLinesRaw.split(',');
    for (const part of parts) {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(n => Number.parseInt(n.trim()));
        for (let index = start; index <= end; index++) {
          highlightLines.add(index);
        }
      } else {
        highlightLines.add(Number.parseInt(part.trim()));
      }
    }
  }

  // Gutter separator - use custom or theme
  const gutterEnabledRaw = blockAttr(tag, 'gutter.enabled');
  const showGutter = gutterEnabledRaw !== null
    ? (gutterEnabledRaw === 'true' || gutterEnabledRaw === '1')
    : (context.theme.code.block.gutter?.enabled !== false);
  const customGutterMarker = blockAttr(tag, 'gutter.marker');
  const gutterSeparatorMarker = showGutter
    ? (customGutterMarker || context.theme.code.block.gutter?.marker)
    : '';
  const customGutterColor = blockAttr(tag, 'gutter.color');
  const gutterSeparatorColorFunction = showGutter
    ? (text) => applyColorCore(customGutterColor ?? context.theme.code.block.gutter?.color, text)
    : (text) => text;

  const highlightLine = (text, lineNumber) => (highlightLines.has(lineNumber)
    ? applyColorCore(getAttr(tag, 'highlight.color') ?? context.theme.code.highlight?.color, text)
    : text);

  const codeLinesLength = `${codeValueLines.length}`.length;
  // "<number> <separator>" — continuation lines are indented by the same width
  const gutterWidth = codeLinesLength + 1 + stringWidth(gutterSeparatorMarker);
  const pad = ' '.repeat(gutterWidth);

  // Apply custom numbers color if provided
  const customNumbersColor = blockAttr(tag, 'numbers.color');
  const numbersColorSpec = customNumbersColor ?? context.theme.code.block.numbers?.color;
  const numbersColorFunction = (text) => applyColorCore(numbersColorSpec, text);

  // Overflow indicator settings
  const overflowEnabledRaw = blockAttr(tag, 'overflow-indicator.enabled', 'overflow.enabled');
  const overflowIndicatorEnabled = overflowEnabledRaw !== null
    ? overflowEnabledRaw === 'true'
    : (context.theme.code.block.overflowIndicator?.enabled === true);
  const customOverflowMarker = blockAttr(tag, 'overflow-indicator.marker', 'overflow.marker');
  const overflowIndicatorMarker = customOverflowMarker || context.theme.code.block.overflowIndicator?.marker || '↳';
  const customOverflowColor = blockAttr(tag, 'overflow-indicator.color', 'overflow.color');
  const overflowColorSpec = customOverflowColor ?? context.theme.code.block.overflowIndicator?.color ?? numbersColorSpec;
  const overflowIndicatorColorFunction = (text) => applyColorCore(overflowColorSpec, text);

  const renderPlainLines = () => codeValueLines.map(
    (codeLine, index) => highlightLine(wrapCodeLine(codeLine, context.lineWidth, context), index + 1),
  );

  const renderNumberedLines = () => codeValueLines.flatMap(
    (codeLine, index) => {
      const lineNumber = index + 1;

      // Diff styling detection and application
      const diffType = diffEnabled ? detectDiffType(codeLine) : null;
      const diffResult = diffEnabled ? applyDiffStyling(codeLine, diffType, diffConfig) : { styledLine: codeLine, indicator: '' };

      // Use diff-styled line if diff is enabled
      let processedLine = diffEnabled ? diffResult.styledLine : codeLine;

      // Build line number with diff indicator or regular line number
      let lineNumberText;
      if (diffEnabled && diffResult.indicator) {
        // Use diff indicator instead of line number
        lineNumberText = diffResult.indicator.padStart(codeLinesLength, ' ');
      } else {
        lineNumberText = `${lineNumber}`.padStart(codeLinesLength, ' ');
      }
      const gutter = (diffEnabled && diffResult.indicator ? lineNumberText : numbersColorFunction(lineNumberText)) + ' ' + gutterSeparatorColorFunction(gutterSeparatorMarker);

      // Wrap and process the code line
      const wrappedLine = wrapCodeLine(processedLine, context.lineWidth - pad.length, context);

      // Check if line was wrapped into multiple lines
      const wrappedLines = wrappedLine.split('\n');
      const hasOverflow = overflowIndicatorEnabled && wrappedLines.length > 1;

      return wrappedLines.map((wrappedPart, partIndex) => {
        let currentGutter = gutter;

        // For continuation lines, use overflow indicator instead of line number
        if (hasOverflow && partIndex > 0) {
          const overflowMarkerPadded = overflowIndicatorMarker.padStart(codeLinesLength, ' ');
          currentGutter = overflowIndicatorColorFunction(overflowMarkerPadded) + ' ' + gutterSeparatorColorFunction(gutterSeparatorMarker);
        }

        let styledLine = indentify(pad, true)(wrappedPart);

        // Apply highlight to entire line (if not using diff styling)
        if (!diffEnabled) {
          styledLine = highlightLine(styledLine, lineNumber);
        }

        return `${currentGutter}${styledLine}`;
      });
    },
  );

  // Language label support
  const codeBlock = (showLineNumbers ? renderNumberedLines() : renderPlainLines()).join('\n');

  const labelEnabledRaw = blockAttr(tag, 'label.enabled');
  const showLangLabel = labelEnabledRaw !== null
    ? (labelEnabledRaw === 'true' || labelEnabledRaw === '1')
    : context.theme.code.block.label?.enabled;

  if (showLangLabel && langName) {
    const label = createLanguageLabel(langName, {
      color: blockAttr(tag, 'label.color') || context.theme.code.block.label?.color,
      prefixMarker: blockAttr(tag, 'label.prefix.marker') || context.theme.code.block.label?.prefix?.marker,
      prefixColor: blockAttr(tag, 'label.prefix.color') || context.theme.code.block.label?.prefix?.color,
      suffixMarker: blockAttr(tag, 'label.suffix.marker') || context.theme.code.block.label?.suffix?.marker,
      suffixColor: blockAttr(tag, 'label.suffix.color') || context.theme.code.block.label?.suffix?.color,
    });

    const labelPosition = blockAttr(tag, 'label.position') || context.theme.code.block.label?.position || 'top';

    if (labelPosition === 'bottom') {
      return codeBlock + '\n' + label;
    } else { // top
      return label + '\n' + codeBlock;
    }
  }

  return codeBlock;
})(tag, context);

export const pre = (tag, context) => {
  // Get padding configuration from theme
  const padding = context.theme.pre?.padding ?? { left: 0, right: 0, top: 0, bottom: 0 };

  const newContext = {
    ...context,
    pre: true,
    // Leave room for the horizontal padding added below
    lineWidth: Math.max(1, context.lineWidth - (padding.left || 0) - (padding.right || 0)),
  };

  return blockTag((value) => {
    // Apply padding to the content
    const lines = value.split('\n');

    // Add left and right padding to each line
    const leftPad = ' '.repeat(padding.left || 0);
    const rightPad = ' '.repeat(padding.right || 0);
    const paddedLines = lines.map(line => leftPad + line + rightPad);

    // Add top padding
    const topLines = Array.from({ length: padding.top || 0 }, () => leftPad);
    // Add bottom padding
    const bottomLines = Array.from({ length: padding.bottom || 0 }, () => leftPad);

    return [...topLines, ...paddedLines, ...bottomLines].join('\n');
  }, { marginTop: 2, marginBottom: 2 })(
    tag,
    newContext,
  );
};

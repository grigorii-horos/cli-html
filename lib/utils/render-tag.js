import tags from '../tags.js';
import { textNode } from '../tag-helpers/text-node.js';
import { voidTag } from '../tag-helpers/void-tag.js';

// Limits recursion; content below this level is rendered as plain text
const MAX_DEPTH = 256;

const BLOCK_ELEMENTS = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'div', 'dl', 'dt', 'figure', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section',
  'table', 'td', 'th', 'tr', 'ul',
]);

/**
 * Collect the visible text of a subtree without recursion. Block elements are
 * separated by a space, elements that are never rendered (script, style...) are skipped.
 * @param {object} root - HTML node
 * @returns {string} - Text content
 */
const collectText = (root) => {
  const parts = [];
  const stack = [root];

  while (stack.length > 0) {
    const node = stack.pop();
    if (typeof node === 'string') {
      parts.push(node);
    } else if (node.nodeName === '#text') {
      parts.push(node.value);
    } else if (node.childNodes && tags[node.nodeName] !== voidTag) {
      const separator = BLOCK_ELEMENTS.has(node.nodeName) ? [' '] : [];
      stack.push(...separator, ...node.childNodes.toReversed(), ...separator);
    }
  }

  return parts.join('');
};

/**
 * Render an HTML node with the handler of its tag
 * @param {object} node - HTML node
 * @param {object} context - Rendering context
 * @param {(node: object, context: object) => object | null} defaultTag - Handler for unknown tags
 * @returns {object | null} - Render result
 */
export const renderTag = (node, context, defaultTag = tags.div) => {
  if (!node) {
    return null;
  }

  const depth = context.depth ?? 0;

  if (depth >= MAX_DEPTH) {
    // Warn once per document (renderState is shared by every context of one render)
    if (context.renderState && !context.renderState.depthWarned) {
      context.renderState.depthWarned = true;
      process.emitWarning(`Content nested deeper than ${MAX_DEPTH} levels was rendered as plain text`, 'CliHtmlRenderWarning');
    }
    return textNode({ value: collectText(node) }, context);
  }

  try {
    const tagFunction = tags[node.nodeName || '#text'] || defaultTag;
    return tagFunction(node, { ...context, depth: depth + 1 });
  } catch (error) {
    // Don't abort the whole document, but never lose content silently
    process.emitWarning(`Failed to render <${node.nodeName}>: ${error.message}`, 'CliHtmlRenderWarning');
    if (process.env.DEBUG) {
      console.error(error);
    }

    // Return null on error to skip this tag
    return null;
  }
};

// Terminal control sequences: OSC/DCS/PM/APC/SOS strings with their payload,
// CSI sequences and two-character escapes (7-bit and 8-bit forms)
const CONTROL_STRING = /(?:\u{1B}[\]PX^_]|[\u{90}\u{98}\u{9D}-\u{9F}])[^\u{07}\u{1B}\u{9C}]*(?:\u{07}|\u{1B}\\|\u{9C})/gu;
const ESCAPE_SEQUENCE = /(?:\u{1B}\[|\u{9B})[0-?]*[ -/]*[@-~]|\u{1B}[ -/]*[0-~]/gu;
// Everything else in C0/C1 except tab and newline (this includes any leftover ESC)
const CONTROL_CHARACTER = /[\u{00}-\u{08}\u{0B}-\u{1F}\u{7F}-\u{9F}]/gu;

/**
 * Remove terminal control sequences from document text, so an untrusted page
 * cannot change the window title, write to the clipboard or repaint the screen.
 * @param {string} text - Text from the document
 * @returns {string} - Text that is safe to print
 */
export const stripControlCharacters = (text) => text
  .replaceAll(/\r\n?/g, '\n')
  .replaceAll(CONTROL_STRING, '')
  .replaceAll(ESCAPE_SEQUENCE, '')
  .replaceAll(CONTROL_CHARACTER, '');

/**
 * Clean every text node and attribute of a parsed document in place. Colors
 * come from the theme and data-cli-* attributes, never from the document text.
 * @param {object} document - parse5 document
 * @returns {object} - The same document
 */
export const sanitizeDocument = (document) => {
  const stack = [document];

  while (stack.length > 0) {
    const node = stack.pop();
    if (typeof node.value === 'string') {
      node.value = stripControlCharacters(node.value);
    }
    for (const attribute of node.attrs ?? []) {
      attribute.value = stripControlCharacters(attribute.value);
    }
    for (const child of node.childNodes ?? []) {
      stack.push(child);
    }
  }

  return document;
};

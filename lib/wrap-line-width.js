import wrapAnsi from 'wrap-ansi';
import balanceLines from './ansi/balance-lines.js';

// context.hardWrap is set inside table columns: text wider than its column
// would be cut off there, so words that don't fit are broken instead
const wrapLineWidth = (text, context) =>
  balanceLines(wrapAnsi(text, Math.max(1, context.lineWidth), { trim: !context.pre, hard: context.hardWrap === true }));

export default wrapLineWidth;

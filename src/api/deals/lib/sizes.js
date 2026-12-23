const { cleanLine } = require('./text');

const DEPARTMENTS = ['mens', 'womens', 'kids'];

// "Medium", "X-Large" and "2XL" become M, XL and XXL.
function letterSize(size) {
  const short = size.replace(/EXTRA/g, 'X').replace(/SMALL$/, 'S').replace(/MED(IUM)?$/, 'M').replace(/LARGE$/, 'L')
    .replace(/[ -]/g, '');
  if (short === 'M') return short;
  const [, count, xs, letter] = /^(\d?)(X*)([SL]?)$/.exec(short) ?? [];
  if (count ? xs !== 'X' : !letter) return size;
  return 'X'.repeat(count || xs.length) + (letter || 'L');
}

// Sizes are written one way, so a listing's can be compared with an interest's.
// A size that covers two, such as "M/L", keeps the slash.
function cleanSize(value) {
  const size = cleanLine(value, 20)?.toUpperCase();
  return size && size.split('/').map((part) => letterSize(part.trim())).filter(Boolean).join('/') || undefined;
}

module.exports = { cleanSize, DEPARTMENTS };

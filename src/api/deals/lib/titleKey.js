// Two listings with the same key have the same title apart from case,
// accents, punctuation and word order. Used to recognize reposts.
function titleKey(title) {
  return title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\p{M}'’]/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(' ');
}

module.exports = { titleKey };

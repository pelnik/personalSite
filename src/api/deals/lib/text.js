// Drops control characters (Postgres refuses NUL) and cuts to `max` characters
// without splitting one in half. Returns undefined if nothing is left.
function cleanText(value, max) {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/[^\P{Cc}\n\t]/gu, '').trim();
  return [...text].slice(0, max).join('').trim() || undefined;
}

const cleanLine = (value, max) => (typeof value === 'string' ? cleanText(value.replace(/\s+/g, ' '), max) : undefined);

module.exports = { cleanText, cleanLine };

const { invalid } = require('./fail');

const MAX_ID = 2147483647;
const MAX_CENTS = 1_000_000_000;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function isTime(value) {
  return typeof value === 'string' && ISO_DATE_TIME.test(value) && !Number.isNaN(Date.parse(value));
}

const isWhole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const isId = (value) => isWhole(value, 1, MAX_ID);

// Names like "America/Chicago" only: Postgres reads an offset such as "+05:00"
// the other way around.
function isTimeZone(value) {
  if (typeof value !== 'string' || !/^[A-Za-z]/.test(value)) return false;
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone: value }));
  } catch {
    return false;
  }
}

const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

// Reads a whole number from the query string, where every value is text.
function queryInteger(query, name, { min, max, fallback }) {
  const value = query[name];
  if (value === undefined) return fallback;
  const number = typeof value === 'string' && /^\d{1,10}$/.test(value) ? Number(value) : NaN;
  if (!isWhole(number, min, max)) throw invalid(`${name} must be a whole number from ${min} to ${max}`);
  return number;
}

module.exports = { MAX_ID, MAX_CENTS, isPlainObject, isTime, isWhole, isId, isTimeZone, isDay, queryInteger };

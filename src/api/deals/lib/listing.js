const { MAX_ID, isPlainObject, isTime, isWhole } = require('./validate');
const { cleanUrl } = require('./sources');

const PRICE_TYPES = ['fixed', 'bid'];
const CONDITIONS = ['new', 'like_new', 'good', 'fair', 'poor'];
const MAX_CENTS = 1_000_000_000;

// Drops control characters (Postgres refuses NUL) and cuts to `max` characters
// without splitting one in half.
function cleanText(value, max) {
  if (typeof value !== 'string') return undefined;
  const text = value.replace(/[^\P{Cc}\n\t]/gu, '').trim();
  return [...text].slice(0, max).join('').trim() || undefined;
}

const text = (max) => (value) => cleanText(value, max);
const oneLine = (max) => (value) => (typeof value === 'string' ? cleanText(value.replace(/\s+/g, ' '), max) : undefined);
const whole = (min, max) => (value) => (isWhole(value, min, max) ? value : undefined);
const oneOf = (values) => (value) => (values.includes(value) ? value : undefined);
const time = (value) => (isTime(value) ? new Date(value) : undefined);

// What an upload may set. `clean` returns undefined for a value it refuses.
// `required` fields can't be cleared, and a new listing must have them.
const FIELDS = {
  url: { column: 'url', required: true, clean: (value, host) => cleanUrl(value, host) ?? undefined },
  title: { column: 'title', required: true, clean: oneLine(300) },
  priceType: { column: 'price_type', required: true, clean: oneOf(PRICE_TYPES) },
  description: { column: 'description', clean: text(4000) },
  category: { column: 'category', clean: oneLine(80) },
  priceCents: { column: 'price_cents', clean: whole(0, MAX_CENTS) },
  shippingCents: { column: 'shipping_cents', clean: whole(0, MAX_CENTS) },
  condition: { column: 'condition', clean: oneOf(CONDITIONS) },
  valueCents: { column: 'value_cents', clean: whole(0, MAX_CENTS) },
  claudeRating: { column: 'claude_rating', clean: whole(1, 5) },
  claudeNote: { column: 'claude_note', clean: oneLine(500) },
  location: { column: 'location', clean: oneLine(200) },
  distanceMiles: { column: 'distance_miles', clean: whole(0, MAX_ID) },
  auctionEndsAt: { column: 'auction_ends_at', clean: time },
  openedAt: { column: 'opened_at', clean: time },
};

// Checks one uploaded listing. Returns { sourceId, reason } if it's refused,
// or { source, sourceId, values } with only the columns the upload included,
// so a quick pass doesn't erase details from an earlier one.
function cleanListing(raw, sources) {
  if (!isPlainObject(raw)) return { sourceId: null, reason: 'not an object' };

  const { source, sourceId, ...fields } = raw;
  if (typeof sourceId !== 'string' || !/^\S{1,200}$/.test(sourceId) || /\p{Cc}/u.test(sourceId)) {
    return { sourceId: null, reason: 'invalid sourceId' };
  }
  const host = sources.get(source);
  if (!host) return { sourceId, reason: 'unknown source' };

  const values = {};
  for (const [name, value] of Object.entries(fields)) {
    if (!Object.hasOwn(FIELDS, name)) return { sourceId, reason: `unknown field ${name.slice(0, 50)}` };
    const { column, required, clean } = FIELDS[name];
    // An empty string is the same as no value.
    const cleaned = value === null || value === '' ? null : clean(value, host);
    if (cleaned === undefined || (cleaned === null && required)) return { sourceId, reason: `invalid ${name}` };
    values[column] = cleaned;
  }
  return { source, sourceId, values };
}

// The required fields a listing would still be missing, given its columns.
function missingFields(values, names = Object.keys(FIELDS)) {
  return names.filter((name) => FIELDS[name].required && !values[FIELDS[name].column]);
}

module.exports = { cleanListing, missingFields, cleanText, CONDITIONS };

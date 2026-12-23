const { CATEGORIES } = require('./categories');
const { cleanSize, DEPARTMENTS } = require('./sizes');
const { cleanUrl } = require('./sources');
const { cleanLine, cleanText } = require('./text');
const { MAX_CENTS, MAX_ID, isId, isPlainObject, isTime, isWhole } = require('./validate');

const PRICE_TYPES = ['fixed', 'bid'];
const CONDITIONS = ['new', 'like_new', 'good', 'fair', 'poor'];
const MAX_INTERESTS = 100;

const text = (max) => (value) => cleanText(value, max);
const oneLine = (max) => (value) => cleanLine(value, max);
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
  category: { column: 'category', clean: oneOf(CATEGORIES) },
  priceCents: { column: 'price_cents', clean: whole(0, MAX_CENTS) },
  shippingCents: { column: 'shipping_cents', clean: whole(0, MAX_CENTS) },
  condition: { column: 'condition', clean: oneOf(CONDITIONS) },
  valueCents: { column: 'value_cents', clean: whole(0, MAX_CENTS) },
  claudeRating: { column: 'claude_rating', clean: whole(1, 5) },
  claudeNote: { column: 'claude_note', clean: oneLine(500) },
  location: { column: 'location', clean: oneLine(200) },
  distanceMiles: { column: 'distance_miles', clean: whole(0, MAX_ID) },
  size: { column: 'size', clean: cleanSize },
  department: { column: 'department', clean: oneOf(DEPARTMENTS) },
  auctionEndsAt: { column: 'auction_ends_at', clean: time },
  openedAt: { column: 'opened_at', clean: time },
};

// Checks one uploaded listing. Returns { sourceId, reason } if it's refused,
// or { source, sourceId, values, interestIds } with only the columns the upload
// included, so a quick pass doesn't erase details from an earlier one.
function cleanListing(raw, sources) {
  if (!isPlainObject(raw)) return { sourceId: null, reason: 'not an object' };

  const { source, sourceId, interestIds = [], foundByBrowsing = false, ...fields } = raw;
  if (typeof sourceId !== 'string' || !/^\S{1,200}$/.test(sourceId) || /\p{Cc}/u.test(sourceId)) {
    return { sourceId: null, reason: 'invalid sourceId' };
  }
  const host = sources.get(source);
  if (!host) return { sourceId, reason: 'unknown source' };

  if (!Array.isArray(interestIds) || interestIds.length > MAX_INTERESTS || !interestIds.every(isId)) {
    return { sourceId, reason: 'invalid interestIds' };
  }
  if (typeof foundByBrowsing !== 'boolean') return { sourceId, reason: 'invalid foundByBrowsing' };

  const values = {};
  for (const [name, value] of Object.entries(fields)) {
    if (!Object.hasOwn(FIELDS, name)) return { sourceId, reason: `unknown field ${name.slice(0, 50)}` };
    const { column, required, clean } = FIELDS[name];
    // An empty string is the same as no value.
    const cleaned = value === null || value === '' ? null : clean(value, host);
    if (cleaned === undefined || (cleaned === null && required)) return { sourceId, reason: `invalid ${name}` };
    values[column] = cleaned;
  }
  // Only ever set, so finding the listing by searching later doesn't undo it.
  if (foundByBrowsing) values.found_by_browsing = true;
  return { source, sourceId, values, interestIds };
}

// The required fields a listing would still be missing, given its columns.
function missingFields(values, names = Object.keys(FIELDS)) {
  return names.filter((name) => FIELDS[name].required && !values[FIELDS[name].column]);
}

module.exports = { cleanListing, missingFields, CONDITIONS };

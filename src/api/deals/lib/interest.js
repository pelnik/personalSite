const { CATEGORIES } = require('./categories');
const { invalid } = require('./fail');
const { cleanSize, DEPARTMENTS } = require('./sizes');
const { cleanLine } = require('./text');
const { MAX_CENTS, isPlainObject, isWhole } = require('./validate');

const PRIORITIES = ['high', 'normal', 'paused'];
const MAX_SEARCHES = 10;

// One cleaned line, or a refusal if it's too long: a person typed it, so
// cutting it short would lose something.
function readLine(value, max, name) {
  const line = cleanLine(value, max + 1);
  if (line && [...line].length > max) throw invalid(`${name} can have up to ${max} characters`);
  return line;
}

function readList(value, name, read) {
  if (!Array.isArray(value)) throw invalid(`${name} must be a list`);
  return [...new Set(value.map(read).filter(Boolean))];
}

function readLimit(value, max, name) {
  if (value === null || value === undefined) return null;
  if (!isWhole(value, 0, max)) throw invalid(`${name} must be a whole number`);
  return value;
}

function readSourceCategories(value, sources) {
  if (!isPlainObject(value)) throw invalid('Site categories must be listed by site');
  const entries = Object.entries(value).map(([source, category]) => {
    if (!sources.includes(source)) throw invalid('A category is set for a site that is not chosen');
    return [source, readLine(category, 100, 'A site category')];
  });
  return Object.fromEntries(entries.filter(([, category]) => category));
}

// Checks what the form sent and returns the columns to save. Throws the first
// problem found, worded for the page.
function cleanInterest(body, knownSources) {
  const { category, department = null, priority = 'normal' } = body;

  const name = readLine(body.name, 80, 'Name');
  if (!name) throw invalid('Name is required');
  if (!CATEGORIES.includes(category)) throw invalid('Choose a category');
  const terms = readList(body.searchTerms, 'Search words', (term) => readLine(term, 100, 'A search'));
  if (!terms.length) throw invalid('Add at least one search');
  if (terms.length > MAX_SEARCHES) throw invalid(`Add up to ${MAX_SEARCHES} searches`);
  const sources = readList(body.sources ?? [], 'Sites', (source) => {
    if (!knownSources.has(source)) throw invalid('Unknown site');
    return source;
  });
  // One size each, so "M/L" counts as both.
  const sizes = [...new Set(readList(body.sizes ?? [], 'Sizes', cleanSize).flatMap((size) => size.split('/')))];
  if (sizes.length > 20) throw invalid('Add up to 20 sizes');
  if (department !== null && !DEPARTMENTS.includes(department)) throw invalid('Unknown department');
  if (!PRIORITIES.includes(priority)) throw invalid('Unknown priority');

  return {
    name,
    category,
    search_terms: terms,
    sources,
    source_categories: readSourceCategories(body.sourceCategories ?? {}, sources),
    max_price_cents: readLimit(body.maxPriceCents, MAX_CENTS, 'Highest price'),
    max_distance_miles: readLimit(body.maxDistanceMiles, 25000, 'Farthest distance'),
    sizes,
    department,
    priority,
  };
}

module.exports = { cleanInterest };

const client = require('./client');
const { LATEST_VOTES } = require('./listings');
const { invalid } = require('../lib/fail');

const INTEREST_COLUMNS = `
  i.id, i.name, i.category, i.search_terms AS "searchTerms", i.sources, i.source_categories AS "sourceCategories",
  i.max_price_cents AS "maxPriceCents", i.max_distance_miles AS "maxDistanceMiles", i.sizes, i.department,
  i.priority, i.last_searched AS "lastSearched"`;
const IN_ORDER = "ORDER BY array_position(ARRAY['high', 'normal', 'paused'], i.priority), lower(i.name)";

// `found` counts linked listings, `shown` those that were in a report and
// `liked` those whose latest vote is up.
async function getInterests() {
  const { rows } = await client.query(`
    SELECT ${INTEREST_COLUMNS}, count(link.listing_id)::int AS found, count(shown.listing_id)::int AS shown,
      count(*) FILTER (WHERE vote.value = 'up')::int AS liked
    FROM interests i
    LEFT JOIN listing_interests link ON link.interest_id = i.id
    LEFT JOIN (SELECT DISTINCT listing_id FROM impressions) shown ON shown.listing_id = link.listing_id
    LEFT JOIN ${LATEST_VOTES} vote ON vote.listing_id = link.listing_id
    GROUP BY i.id ${IN_ORDER}
  `);
  return rows;
}

async function getActiveInterests() {
  const { rows } = await client.query(`SELECT ${INTEREST_COLUMNS} FROM interests i WHERE i.priority <> 'paused' ${IN_ORDER}`);
  return rows;
}

// Adds an interest, or replaces the one with that id. Returns its id, or
// undefined if there's no such interest.
async function saveInterest(interest, id) {
  const columns = Object.keys(interest);
  const values = Object.values(interest);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  try {
    const { rows: [saved] } = id
      ? await client.query(
        `UPDATE interests SET (${columns.join(', ')}) = ROW(${placeholders.join(', ')})
         WHERE id = $${columns.length + 1} RETURNING id`,
        [...values, id]
      )
      : await client.query(
        `INSERT INTO interests (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING id`, values
      );
    return saved?.id;
  } catch (error) {
    if (error.constraint === 'interests_name') throw invalid('There is already an interest with that name');
    throw error;
  }
}

// Its listings and their votes stay.
async function deleteInterest(id) {
  const { rowCount } = await client.query('DELETE FROM interests WHERE id = $1', [id]);
  return rowCount > 0;
}

// Runs can be uploaded late, so an older time never replaces a newer one.
async function saveSearches(source, searchedAt, interestIds) {
  // $2 is text first, so the time is stored as sent and not the way Postgres writes one.
  const { rowCount } = await client.query(
    `UPDATE interests SET last_searched = last_searched || jsonb_build_object($1::text, $2::text)
     WHERE id = ANY($3::int[]) AND COALESCE((last_searched ->> $1)::timestamptz < $2::text::timestamptz, true)`,
    [source, searchedAt.toISOString(), interestIds]
  );
  return rowCount;
}

module.exports = { getInterests, getActiveInterests, saveInterest, deleteInterest, saveSearches };

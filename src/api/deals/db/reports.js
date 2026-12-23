const { transaction } = require('../../migrations');
const client = require('./client');
const { LISTING_COLUMNS, IS_OPEN, LATEST_VOTES, VOTE_COLUMN } = require('./listings');

const REPORT_SIZE = 20;
const TOP_PICKS = 14;
const UNCERTAIN_PICKS = 3;

// Something already shown or rated comes back only if it's for sale at a fixed
// price that has since dropped by 15% or more. Shipping doesn't count, because
// only the price is saved with a showing or a vote.
const droppedFrom = (price) => `(c.price_type = 'fixed' AND c.price_cents::bigint * 100 <= ${price}::bigint * 85)`;

// A listing is left out if its size or department is known and doesn't fit any
// interest that found it. One found by browsing, or by no interest, always fits.
const FITS_AN_INTEREST = `
  (l.found_by_browsing OR NOT EXISTS (SELECT 1 FROM listing_interests link WHERE link.listing_id = l.id) OR EXISTS (
    SELECT 1 FROM listing_interests link JOIN interests i ON i.id = link.interest_id
    WHERE link.listing_id = l.id
      AND (l.size IS NULL OR i.sizes = '{}' OR string_to_array(l.size, '/') && i.sizes)
      AND (l.department IS NULL OR i.department IS NULL OR l.department = i.department)
  ))`;

const PICK_LISTINGS = `
  WITH candidates AS MATERIALIZED (
    -- One per repost group: the cheapest that fits.
    SELECT DISTINCT ON (l.repost_group_id)
      l.id, l.repost_group_id, l.source, l.price_type, l.price_cents, l.score, l.interest_score,
      CASE WHEN l.price_type = 'fixed'
        THEN (l.price_cents + COALESCE(l.shipping_cents, 0))::float8 / NULLIF(l.value_cents, 0)
      END AS price_ratio
    FROM listings l
    WHERE ${IS_OPEN} AND ${FITS_AN_INTEREST}
    ORDER BY l.repost_group_id, l.price_cents + COALESCE(l.shipping_cents, 0) NULLS LAST, l.id
  ),
  eligible AS MATERIALIZED (
    SELECT c.*
    FROM candidates c
    LEFT JOIN (
      SELECT DISTINCT ON (repost_group_id) repost_group_id, report_id, price_cents
      FROM impressions ORDER BY repost_group_id, report_id DESC
    ) shown ON shown.repost_group_id = c.repost_group_id
    LEFT JOIN (
      SELECT DISTINCT ON (g.repost_group_id) g.repost_group_id, v.value, v.reason, v.price_cents
      FROM votes v JOIN listings g ON g.id = v.listing_id
      ORDER BY g.repost_group_id, v.id DESC
    ) vote ON vote.repost_group_id = c.repost_group_id
    WHERE (shown.report_id IS NULL OR ${droppedFrom('shown.price_cents')})
      AND (
        COALESCE(vote.value, 'cleared') = 'cleared'
        OR (vote.reason IN ('too_expensive', 'bad_condition', 'too_far') AND ${droppedFrom('vote.price_cents')})
      )
  ),
  top AS (
    SELECT id, row_number() OVER (ORDER BY score DESC, price_ratio, id) AS place
    FROM eligible WHERE score IS NOT NULL
    ORDER BY place LIMIT $1
  ),
  uncertain AS (
    SELECT id, row_number() OVER (ORDER BY abs(interest_score - 0.5), id) AS place
    FROM eligible WHERE interest_score IS NOT NULL AND id NOT IN (SELECT id FROM top)
    ORDER BY place LIMIT $2
  ),
  shuffled AS MATERIALIZED (
    SELECT id, row_number() OVER (PARTITION BY source ORDER BY random()) AS turn, random() AS tiebreak
    FROM eligible WHERE id NOT IN (SELECT id FROM top UNION ALL SELECT id FROM uncertain)
  ),
  chance AS (
    -- Sources take turns, so a big one can't crowd out a small one.
    SELECT id, row_number() OVER (ORDER BY turn, tiebreak) AS place
    FROM shuffled
    ORDER BY place LIMIT $3 - (SELECT count(*) FROM top) - (SELECT count(*) FROM uncertain)
  )
  SELECT id, 'top' AS picked_as, 1 AS part, place FROM top
  UNION ALL SELECT id, 'uncertain', 2, place FROM uncertain
  UNION ALL SELECT id, 'random', 3, place FROM chance
  ORDER BY part, place`;

function dayIn(timeZone, date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(date);
}

async function getReport(id) {
  const { rows: [report] } = await client.query('SELECT id, created_at AS "createdAt" FROM reports WHERE id = $1', [id]);
  const { rows: listings } = await client.query(
    `SELECT ${LISTING_COLUMNS}, ${VOTE_COLUMN}, i.picked_as AS "pickedAs"
     FROM impressions i JOIN listings l ON l.id = i.listing_id LEFT JOIN ${LATEST_VOTES} vote ON vote.listing_id = l.id
     WHERE i.report_id = $1 ORDER BY i.position`,
    [id]
  );
  return { ...report, listings };
}

// Builds a report and returns it. With `today` (a time zone), returns the
// latest one instead if it was built today there. The lock makes a second
// request wait, so two open tabs get the same report. If there's nothing new
// to show, no report is saved and the latest one, or null, is returned.
async function buildReport(today) {
  const id = await transaction(client, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('deals-report'))");
    const { rows: [latest] } = await db.query('SELECT id, created_at FROM reports ORDER BY id DESC LIMIT 1');
    if (latest && today && dayIn(today, latest.created_at) === dayIn(today, new Date())) return latest.id;

    const { rows: picks } = await db.query(PICK_LISTINGS, [TOP_PICKS, UNCERTAIN_PICKS, REPORT_SIZE]);
    if (!picks.length) return latest?.id;

    const { rows: [report] } = await db.query('INSERT INTO reports DEFAULT VALUES RETURNING id');
    await db.query(
      `INSERT INTO impressions
         (report_id, listing_id, repost_group_id, position, picked_as, score, model_run_id, price_cents)
       SELECT $1, l.id, l.repost_group_id, pick.position, pick.picked_as, l.score, l.model_run_id, l.price_cents
       FROM unnest($2::int[], $3::text[]) WITH ORDINALITY AS pick(listing_id, picked_as, position)
       JOIN listings l ON l.id = pick.listing_id`,
      [report.id, picks.map((pick) => pick.id), picks.map((pick) => pick.picked_as)]
    );
    return report.id;
  });
  return id ? getReport(id) : null;
}

module.exports = { buildReport };

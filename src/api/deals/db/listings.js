const { transaction } = require('../../migrations');
const client = require('./client');
const { missingFields } = require('../lib/listing');
const { titleKey } = require('../lib/titleKey');

// For queries that name the table `l`.
const LISTING_COLUMNS = `
  l.id, l.source, l.source_id AS "sourceId", l.url, l.title, l.description, l.category,
  l.price_cents AS "priceCents", l.shipping_cents AS "shippingCents", l.price_type AS "priceType",
  l.condition, l.value_cents AS "valueCents", l.claude_rating AS "claudeRating",
  l.claude_note AS "claudeNote", l.location, l.distance_miles AS "distanceMiles",
  l.size, l.department, l.found_by_browsing AS "foundByBrowsing",
  l.auction_ends_at AS "auctionEndsAt", l.first_seen_at AS "firstSeenAt",
  l.last_seen_at AS "lastSeenAt", l.opened_at AS "openedAt",
  l.repost_group_id AS "repostGroupId", l.ignored_at AS "ignoredAt", l.public,
  l.score, l.interest_score AS "interestScore", l.offer_score AS "offerScore"`;

// An auction is open until it ends. Anything else has no end date, so it
// counts as gone a week after it was last seen.
const IS_OPEN = `
  l.ignored_at IS NULL AND l.trimmed_at IS NULL AND
  CASE WHEN l.price_type = 'bid' AND l.auction_ends_at IS NOT NULL
    THEN l.auction_ends_at > now()
    ELSE l.last_seen_at > now() - interval '7 days'
  END`;

// Joined as `vote`. A listing has one row here once it has ever been rated,
// with the value 'cleared' if the rating was taken back. This is the listing's
// own vote; reports go by the latest vote on any of its reposts.
const LATEST_VOTES = `(
  SELECT DISTINCT ON (listing_id) listing_id, value, reason FROM votes ORDER BY listing_id, id DESC
)`;
const VOTE_COLUMN = `
  CASE WHEN vote.value <> 'cleared'
    THEN json_build_object('value', vote.value, 'reason', vote.reason)
  END AS vote`;

const PAGE_SIZE = 50;

// Trimmed listings are never listed: they have no title or link left.
const STATUS_FILTERS = {
  open: IS_OPEN,
  unrated: `l.ignored_at IS NULL AND l.trimmed_at IS NULL AND COALESCE(vote.value, 'cleared') = 'cleared'
    AND EXISTS (SELECT 1 FROM impressions i WHERE i.repost_group_id = l.repost_group_id AND i.listing_id = l.id)`,
  all: 'l.trimmed_at IS NULL',
  up: "l.trimmed_at IS NULL AND vote.value = 'up'",
  down: "l.trimmed_at IS NULL AND vote.value = 'down'",
  ignored: 'l.trimmed_at IS NULL AND l.ignored_at IS NOT NULL',
};

const SORT_ORDERS = {
  score: 'l.score DESC NULLS LAST',
  newest: 'l.first_seen_at DESC',
  price: 'l.price_cents + COALESCE(l.shipping_cents, 0) NULLS LAST',
  // Running auctions by how soon they end, then the ones that ended last.
  ending: 'l.auction_ends_at > now() DESC NULLS LAST, abs(extract(epoch FROM l.auction_ends_at - now()))',
};

async function findRepostGroup(db, source, values) {
  // Auction sites sell many different lots under the same title in one city.
  if (values.price_type === 'bid' || !values.title_key || !values.location) return undefined;
  const { rows: [match] } = await db.query(
    `SELECT repost_group_id, ignored_at FROM listings
     WHERE source = $1 AND title_key = $2 AND location = $3 AND price_type <> 'bid'
     ORDER BY id LIMIT 1`,
    [source, values.title_key, values.location]
  );
  return match;
}

async function insertListing(db, { source, sourceId, values }, seenAt) {
  const { rows: [{ id }] } = await db.query("SELECT nextval(pg_get_serial_sequence('listings', 'id'))::int AS id");
  const group = await findRepostGroup(db, source, values);
  const row = {
    ...values,
    id,
    source,
    source_id: sourceId,
    first_seen_at: seenAt,
    last_seen_at: seenAt,
    repost_group_id: group?.repost_group_id ?? id,
    ignored_at: group?.ignored_at ?? null,
  };
  const columns = Object.keys(row);
  await db.query(
    `INSERT INTO listings (${columns.join(', ')}) VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})`,
    Object.values(row)
  );
  return id;
}

async function updateListing(db, id, values, seenAt) {
  const row = { ...values, last_seen_at: seenAt, trimmed_at: null };
  const columns = Object.keys(row);
  await db.query(
    `UPDATE listings SET ${columns.map((column, index) => `${column} = $${index + 2}`).join(', ')} WHERE id = $1`,
    [id, ...Object.values(row)]
  );
}

// Returns why the listing was refused, 'skipped', or 'saved'.
async function saveListing(db, listing, seenAt) {
  const { source, sourceId } = listing;
  const { rows: [existing] } = await db.query(
    `SELECT id, url, title, price_type, price_cents, last_seen_at FROM listings
     WHERE source = $1 AND source_id = $2`,
    [source, sourceId]
  );
  if (existing && seenAt < existing.last_seen_at) return { skipped: true };

  // Covers a new listing and one whose title and link were trimmed.
  const [missing] = missingFields({ ...existing, ...listing.values });
  if (missing) return { reason: `${missing} is required` };

  const values = { ...listing.values };
  if (values.title) values.title_key = titleKey(values.title);
  const id = existing?.id ?? await insertListing(db, { source, sourceId, values }, seenAt);
  if (existing) await updateListing(db, id, values, seenAt);

  // Added to the links it already has. Interests deleted since the script last
  // asked for the list are left out.
  if (listing.interestIds.length) {
    await db.query(
      `INSERT INTO listing_interests (listing_id, interest_id)
       SELECT $1, id FROM interests WHERE id = ANY($2::int[]) FOR KEY SHARE
       ON CONFLICT DO NOTHING`,
      [id, listing.interestIds]
    );
  }

  const price = values.price_cents ?? null;
  if (price !== null && price !== (existing?.price_cents ?? null)) {
    await db.query(
      `INSERT INTO price_changes (listing_id, price_cents, seen_at) VALUES ($1, $2, $3)
       ON CONFLICT (listing_id, seen_at) DO UPDATE SET price_cents = EXCLUDED.price_cents`,
      [id, price, seenAt]
    );
  }
  return { saved: true };
}

// Saves a batch checked by lib/listing.js. One upload runs at a time, so two
// reposts arriving together still join the same group.
async function saveListings(listings, seenAt) {
  return transaction(client, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(hashtext('deals-upload'))");
    const result = { saved: 0, skipped: 0, rejected: [] };
    for (const listing of listings) {
      const { saved, skipped, reason } = await saveListing(db, listing, seenAt);
      if (saved) result.saved += 1;
      if (skipped) result.skipped += 1;
      if (reason) result.rejected.push({ sourceId: listing.sourceId, reason });
    }
    return result;
  });
}

// What the model needs: everything it can still rank, and everything it can
// learn from.
async function getSyncListings(after, limit) {
  const { rows } = await client.query(
    `SELECT ${LISTING_COLUMNS}, ARRAY(
       SELECT interest_id FROM listing_interests WHERE listing_id = l.id ORDER BY interest_id
     ) AS "interestIds"
     FROM listings l
     WHERE l.id > $1 AND ((${IS_OPEN}) OR EXISTS (SELECT 1 FROM votes v WHERE v.listing_id = l.id))
     ORDER BY l.id LIMIT $2`,
    [after, limit]
  );
  return rows;
}

async function searchListings({ search, source, status, sort, page }) {
  const values = [];
  const filters = [STATUS_FILTERS[status]];
  if (source) filters.push(`l.source = $${values.push(source)}`);
  if (search) filters.push(`l.title ILIKE $${values.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`)}`);
  const from = `FROM listings l LEFT JOIN ${LATEST_VOTES} vote ON vote.listing_id = l.id
    WHERE ${filters.map((filter) => `(${filter})`).join(' AND ')}`;

  const [{ rows: [{ total }] }, { rows: listings }] = await Promise.all([
    client.query(`SELECT count(*)::int AS total ${from}`, values),
    client.query(
      `SELECT ${LISTING_COLUMNS}, ${VOTE_COLUMN} ${from}
       ORDER BY ${SORT_ORDERS[sort]}, l.id DESC
       LIMIT ${PAGE_SIZE} OFFSET $${values.length + 1}`,
      [...values, (page - 1) * PAGE_SIZE]
    ),
  ]);
  return { listings, total, page, pageSize: PAGE_SIZE };
}

// Keeps the database small. The rest of the row stays, so reposts are still
// recognized and totals don't shrink.
async function trimListings() {
  await client.query(`
    UPDATE listings l SET title = NULL, description = NULL, url = NULL, claude_note = NULL, trimmed_at = now()
    WHERE l.trimmed_at IS NULL AND l.last_seen_at < now() - interval '90 days'
      AND NOT EXISTS (SELECT 1 FROM votes v WHERE v.listing_id = l.id)
  `);
}

module.exports = {
  LISTING_COLUMNS, IS_OPEN, LATEST_VOTES, VOTE_COLUMN, STATUS_FILTERS, SORT_ORDERS,
  saveListings, getSyncListings, searchListings, trimListings,
};

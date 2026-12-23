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
  l.auction_ends_at AS "auctionEndsAt", l.first_seen_at AS "firstSeenAt",
  l.last_seen_at AS "lastSeenAt", l.opened_at AS "openedAt",
  l.repost_group_id AS "repostGroupId", l.ignored_at AS "ignoredAt",
  l.score, l.interest_score AS "interestScore", l.offer_score AS "offerScore"`;

// An auction is open until it ends. Anything else has no end date, so it
// counts as gone a week after it was last seen.
const IS_OPEN = `
  l.ignored_at IS NULL AND l.trimmed_at IS NULL AND
  CASE WHEN l.price_type = 'bid' AND l.auction_ends_at IS NOT NULL
    THEN l.auction_ends_at > now()
    ELSE l.last_seen_at > now() - interval '7 days'
  END`;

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
    `SELECT ${LISTING_COLUMNS} FROM listings l
     WHERE l.id > $1 AND ((${IS_OPEN}) OR EXISTS (SELECT 1 FROM votes v WHERE v.listing_id = l.id))
     ORDER BY l.id LIMIT $2`,
    [after, limit]
  );
  return rows;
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

module.exports = { LISTING_COLUMNS, IS_OPEN, saveListings, getSyncListings, trimListings };

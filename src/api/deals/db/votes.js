const client = require('./client');

// Rows are only added; the latest one counts. The price is saved with it,
// because a vote on an old price says little about today's.
async function addVote(listingId, value, reason = null) {
  const { rows: [vote] } = await client.query(
    `INSERT INTO votes (listing_id, value, reason, price_cents)
     SELECT id, $2, $3, price_cents FROM listings WHERE id = $1
     RETURNING id, listing_id AS "listingId", value, reason, price_cents AS "priceCents", created_at AS "createdAt"`,
    [listingId, value, reason]
  );
  return vote;
}

// Ignores or restores every repost of the listing. Returns false if there's
// no such listing.
async function setIgnored(listingId, ignored) {
  const { rowCount } = await client.query(
    `UPDATE listings SET ignored_at = CASE WHEN $2 THEN COALESCE(ignored_at, now()) END
     WHERE repost_group_id = (SELECT repost_group_id FROM listings WHERE id = $1)`,
    [listingId, ignored]
  );
  return rowCount > 0;
}

module.exports = { addVote, setIgnored };

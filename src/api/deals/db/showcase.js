const client = require('./client');
const { countVotes, countVotesByPick, getAccuracy, getRange } = require('./stats');

// Everything here is shown to anyone, so each query names the fields it sends.
// Never add a link, location, distance, description, note, reason, interest,
// size, problem or another site's name.

const RECENT_LISTINGS = 6;
// A chart with less than this isn't shown: it would say more about chance.
const MIN_CATEGORY_VOTES = 5;
const MIN_CATEGORIES = 2;
const MIN_WEEKS = 3;
const MIN_COMPARISONS = 3;

// GSA Auctions lots are public government records. Other sites' titles are
// written by strangers, so those listings wait for "Show publicly". No auction
// is shown before it ends, because that could bring in other bidders.
const IS_PUBLIC = `
  l.ignored_at IS NULL AND l.title IS NOT NULL
  AND COALESCE(l.public, l.source = 'gsa' AND l.price_type = 'bid')
  AND (l.price_type = 'fixed' OR COALESCE(l.auction_ends_at, l.last_seen_at + interval '7 days') <= now())`;

const LATEST_VOTE = '(SELECT DISTINCT ON (listing_id) * FROM votes ORDER BY listing_id, id DESC)';

// The score is the one the listing had when it was last shown before the vote.
// Later ones may have learned from that vote.
async function getRecentlyRated() {
  const { rows } = await client.query(`
    SELECT l.title, l.category, l.price_type AS "priceType", l.price_cents AS "priceCents", l.value_cents AS "valueCents",
      shown.score, vote.value AS vote
    FROM ${LATEST_VOTE} vote JOIN listings l ON l.id = vote.listing_id
    LEFT JOIN LATERAL (
      SELECT i.score FROM impressions i JOIN reports r ON r.id = i.report_id
      WHERE i.repost_group_id = l.repost_group_id AND i.listing_id = l.id AND r.created_at <= vote.created_at
      ORDER BY i.report_id DESC LIMIT 1
    ) shown ON true
    WHERE vote.value <> 'cleared' AND ${IS_PUBLIC}
    ORDER BY vote.id DESC LIMIT ${RECENT_LISTINGS}`);
  return rows;
}

async function getVoteCount() {
  const { rows: [{ count }] } = await client.query(`SELECT count(*)::int FROM ${LATEST_VOTE} vote WHERE value <> 'cleared'`);
  return count;
}

// When the model started ranking, or null while Claude's ratings still do.
async function getTakeover() {
  const { rows: [{ date }] } = await client.query(`
    SELECT min(created_at) AS date FROM model_runs
    WHERE kind = 'model' AND id > COALESCE((SELECT max(id) FROM model_runs WHERE kind = 'claude'), 0)`);
  return date;
}

// What became of the listings first seen in the last 30 days.
async function getFunnel() {
  const { rows: [funnel] } = await client.query(`
    SELECT count(*)::int AS collected, count(opened_at)::int AS opened,
      (SELECT count(DISTINCT l.id)::int FROM impressions i JOIN listings l ON l.id = i.listing_id
       WHERE l.first_seen_at >= now() - interval '30 days') AS shown,
      (SELECT count(*)::int FROM ${LATEST_VOTE} vote JOIN listings l ON l.id = vote.listing_id
       WHERE vote.value = 'up' AND l.first_seen_at >= now() - interval '30 days') AS liked
    FROM listings WHERE first_seen_at >= now() - interval '30 days'`);
  return funnel.liked ? funnel : null;
}

async function getLearning(weeks, start) {
  const votes = (await countVotesByPick('UTC', start)).filter(({ pickedAs }) => pickedAs !== 'uncertain');
  // Only a week with both kinds compares them.
  const topWeeks = new Set(votes.filter(({ pickedAs }) => pickedAs === 'top').map(({ week }) => week));
  const compared = votes.filter(({ pickedAs, week }) => pickedAs === 'random' && topWeeks.has(week));
  if (compared.length < MIN_WEEKS) return null;
  return { weeks: weeks.slice(weeks.indexOf(votes[0].week)), votes };
}

async function getLikes(start) {
  const likes = [];
  const other = { name: 'Other', up: 0, down: 0 };
  for (const { name, up, down } of await countVotes('category', 'UTC', start)) {
    if (name !== 'Unsorted' && up + down >= MIN_CATEGORY_VOTES) likes.push({ name, up, down });
    else {
      other.up += up;
      other.down += down;
    }
  }
  if (likes.length < MIN_CATEGORIES) return null;
  return other.up + other.down ? [...likes, other] : likes;
}

async function getComparison(start) {
  const accuracy = (await getAccuracy('UTC', start)).filter(({ claude, model }) => claude !== null && model !== null);
  return accuracy.length < MIN_COMPARISONS ? null : accuracy;
}

// One query at a time, like getStats.
async function getShowcase() {
  const { start, weeks } = await getRange(365, 'UTC');
  return {
    votes: await getVoteCount(),
    takeover: await getTakeover(),
    recent: await getRecentlyRated(),
    funnel: await getFunnel(),
    learning: await getLearning(weeks, start),
    likes: await getLikes(start),
    accuracy: await getComparison(start),
  };
}

// true, false, or null for the default rule. Returns false if there's no such listing.
async function setPublic(listingId, value) {
  const { rowCount } = await client.query('UPDATE listings SET public = $2 WHERE id = $1', [listingId, value]);
  return rowCount > 0;
}

module.exports = { getShowcase, setPublic };

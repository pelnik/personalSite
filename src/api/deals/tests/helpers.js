const request = require('supertest');
const app = require('../../../../tests/support/apiApp');
const { client } = require('../db');

const SYNC_TOKEN = 'test-deals-sync-token';
const DAY_MS = 24 * 60 * 60 * 1000;

const api = () => request(app);
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const daysAgo = (days) => new Date(Date.now() - days * DAY_MS).toISOString();
const daysAhead = (days) => daysAgo(-days);

// Tests use one real source and one made-up one, whatever is in .env.
function useDealsEnv() {
  const original = { ...process.env };
  beforeEach(() => {
    process.env.DEALS_SYNC_TOKEN = SYNC_TOKEN;
    process.env.DEALS_SOURCES = 'gsa=www.gsaauctions.gov,shop=shop.example.com';
  });
  afterAll(() => {
    for (const name of ['DEALS_SYNC_TOKEN', 'DEALS_SOURCES']) {
      // Assigning undefined would store the string "undefined".
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  });
}

async function clearDeals() {
  await client.query('TRUNCATE collector_runs, votes, impressions, reports, price_changes, listings, model_runs RESTART IDENTITY');
}

const HOSTS = { gsa: 'www.gsaauctions.gov', shop: 'shop.example.com' };
let nextSourceId = 1;

// A valid listing for sale at a fixed price, with a title of its own.
function listing(fields = {}) {
  const { source = 'shop', sourceId = String(nextSourceId++) } = fields;
  return {
    source,
    sourceId,
    url: `https://${HOSTS[source]}/item/${sourceId}`,
    title: `Item ${sourceId}`,
    priceType: 'fixed',
    priceCents: 10000,
    ...fields,
  };
}

const auction = (fields = {}) => listing({
  source: 'gsa', priceType: 'bid', auctionEndsAt: daysAhead(3), ...fields,
});

const sync = (method, path) => api()[method](`/api/deals/sync${path}`).set(auth(SYNC_TOKEN));

async function upload(listings, seenAt = new Date().toISOString()) {
  const { body } = await sync('post', '/listings').send({ seenAt, listings }).expect(200);
  return body;
}

async function getRow(sourceId) {
  const { rows: [row] } = await client.query('SELECT * FROM listings WHERE source_id = $1', [sourceId]);
  return row;
}

async function addVote(sourceId, value = 'up', reason = null) {
  const { id, price_cents: price } = await getRow(sourceId);
  await client.query(
    'INSERT INTO votes (listing_id, value, reason, price_cents) VALUES ($1, $2, $3, $4)',
    [id, value, reason, price]
  );
}

module.exports = {
  app, api, auth, sync, upload, listing, auction, getRow, addVote, clearDeals, useDealsEnv, daysAgo, daysAhead, client, SYNC_TOKEN,
};

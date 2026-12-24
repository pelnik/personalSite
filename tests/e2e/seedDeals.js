const HOUR_MS = 60 * 60 * 1000;
const fromNow = (hours) => new Date(Date.now() + hours * HOUR_MS);

// Made-up auction lots: [title, location, distance, bid, estimated value, condition, note].
const LOTS = [
  ['Office chairs, lot of 6', 'Denver, CO', 12, 4500, 30000, 'good', 'Light wear on two of the armrests.'],
  ['Steel shelving units, lot of 4', 'Denver, CO', 12, 6000, 24000, 'fair', null],
  ['Riding mower', 'Boise, ID', 640, 32500, 90000, 'fair', 'Starts, but the deck belt is missing.'],
  ['Standing desk', 'Reno, NV', 790, 5500, 25000, 'like_new', null],
  ['Portable generator, 5 kW', 'Tulsa, OK', 610, 18000, 45000, 'good', 'Few hours on the meter.'],
  ['Air compressor, 60 gallon', 'Tulsa, OK', 610, 21000, 50000, null, null],
  ['Pallet jack', 'Omaha, NE', 485, 7500, 28000, 'good', null],
  ['Workbench with vise', 'Omaha, NE', 485, 6500, 20000, 'good', 'Solid maple top.'],
  ['Conference table, seats 12', 'Fargo, ND', 750, 9000, 60000, 'good', null],
  ['File cabinets, lot of 10', 'Fargo, ND', 750, 2000, 15000, 'fair', null],
  ['Drill press', 'Salem, OR', 1040, 11000, 32000, 'good', null],
  ['Table saw, 10 inch', 'Salem, OR', 1040, 24000, 55000, 'fair', 'Fence needs adjusting.'],
  ['Snow blower, two-stage', 'Duluth, MN', 860, 16000, 48000, 'good', null],
  ['Utility trailer, 5 by 8 feet', 'Duluth, MN', 860, 41000, 85000, 'fair', 'Title included.'],
  ['Whiteboards, lot of 8', 'Macon, GA', 1290, 1500, 12000, 'good', null],
  ['Hand trucks, lot of 5', 'Macon, GA', 1290, 3500, 14000, 'fair', null],
  ['Tool chest on casters', 'Akron, OH', 1230, 13000, 40000, 'good', 'All drawers slide, one key missing.'],
  ['Shop vacuum', 'Akron, OH', 1230, 2500, 9000, 'good', null],
  ['Ladder, 24 foot extension', 'Provo, UT', 390, 8500, 26000, 'good', null],
  ['Folding tables, lot of 12', 'Provo, UT', 390, 7000, 36000, 'fair', null],
  // Listing text comes from strangers, so it must never be treated as HTML.
  ['<img src="/missing.png" onerror="alert(1)"> Desk lamp', 'Reno, NV', 790, 1000, 4000, 'poor', '<b>Not bold</b>'],
];
// For sale at a fixed price: [title, location, distance, price, shipping, estimated value, condition, note].
const FOR_SALE = [
  ['Oak bookcase', 'Denver, CO', 8, 8000, null, 20000, 'good', 'Adjustable shelves.'],
  ['Cast iron planter', 'Boulder, CO', 27, 3999, 1250, 7500, 'like_new', null],
  ['Garden bench', 'Denver, CO', 5, 5000, 0, 11000, 'fair', 'Needs a new coat of paint.'],
  ['Copper watering can', null, null, 2800, 699, null, 'new', null],
];

const INTERESTS = [
  {
    name: 'Garden things', category: 'Home', search_terms: ['garden bench', 'planter', 'watering can'], sources: ['shop'],
    source_categories: { shop: 'Yard' }, max_price_cents: 6000, max_distance_miles: 40, sizes: [], department: null, priority: 'high',
  },
  {
    name: 'Bookcases', category: 'Furniture', search_terms: ['oak bookcase'], sources: ['shop'],
    source_categories: {}, max_price_cents: null, max_distance_miles: 15, sizes: [], department: null, priority: 'paused',
  },
];

async function seedDeals(deals) {
  await deals.dropDealsTables();
  await deals.createDealsTables();
  const { stampMigrations } = require('../../src/api/migrations');
  await stampMigrations('deals');
  const { titleKey } = require('../../src/api/deals/lib/titleKey');

  const listings = [
    ...LOTS.map(([title, location, miles, price, value, condition, note], index) => ({
      source: 'gsa', host: 'www.gsaauctions.gov', title, location, miles, price, shipping: null, value, condition, note,
      type: 'bid', endsAt: fromNow(30 + index * 7),
    })),
    ...FOR_SALE.map(([title, location, miles, price, shipping, value, condition, note]) => ({
      source: 'shop', host: 'shop.example.com', title, location, miles, price, shipping, value, condition, note,
      type: 'fixed', endsAt: null,
    })),
  ];
  for (const [index, item] of listings.entries()) {
    // Scores fall steadily, so every report starts with the same listings.
    const score = index < 20 ? 0.9 - index * 0.04 : null;
    await deals.client.query(
      `INSERT INTO listings
         (source, source_id, url, title, title_key, location, distance_miles, price_type, price_cents, shipping_cents,
          value_cents, condition, claude_note, auction_ends_at, first_seen_at, last_seen_at, score, interest_score, repost_group_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, now(), $16, $16,
         currval(pg_get_serial_sequence('listings', 'id')))`,
      [item.source, String(1000 + index), `https://${item.host}/item/${1000 + index}`, item.title, titleKey(item.title),
        item.location, item.miles, item.type, item.price, item.shipping, item.value, item.condition, item.note,
        item.endsAt, fromNow(-index), score]
    );
  }
  // The only auction that has ended, so the only one the public page may show once it's rated.
  await deals.client.query(
    `INSERT INTO listings
       (source, source_id, url, title, title_key, location, category, price_type, price_cents, value_cents, claude_note,
        auction_ends_at, first_seen_at, last_seen_at, repost_group_id)
     VALUES ('gsa', '900', 'https://www.gsaauctions.gov/item/900', 'Map cabinet', 'map cabinet', 'Provo, UT', 'Furniture', 'bid', 7500,
       30000, 'Drawers slide well.', $1, $2, $1, currval(pg_get_serial_sequence('listings', 'id')))`,
    [fromNow(-24), fromNow(-96)]
  );
  const [garden, bookcases] = [await deals.saveInterest(INTERESTS[0]), await deals.saveInterest(INTERESTS[1])];
  await deals.saveSearches('shop', fromNow(-5), [garden]);
  await deals.client.query(
    `INSERT INTO listing_interests (listing_id, interest_id)
     SELECT id, CASE WHEN title = 'Oak bookcase' THEN $1::int ELSE $2::int END FROM listings WHERE source = 'shop'`,
    [bookcases, garden]
  );
  await deals.saveRun('e2e-1', { task: 'gsa', source: 'gsa', started_at: fromNow(-3), finished_at: fromNow(-2), pages: 2, listings: 21 });
  // Yesterday a run failed and a later one worked; two days ago one never finished.
  await deals.saveRun('e2e-3', { task: 'gsa', source: 'gsa', started_at: fromNow(-27), finished_at: fromNow(-26.9), pages: 1, listings: 3, problem: 'Too few lots' });
  await deals.saveRun('e2e-4', { task: 'gsa', source: 'gsa', started_at: fromNow(-26.5), finished_at: fromNow(-26.4), pages: 2, listings: 24 });
  await deals.saveRun('e2e-5', { task: 'gsa', source: 'gsa', started_at: fromNow(-51) });
  await deals.saveRun('e2e-6', { task: 'gsa', source: 'gsa', started_at: fromNow(-99), finished_at: fromNow(-98.9), pages: 2, listings: 30 });
  await deals.saveRun('e2e-2', {
    task: 'shop', source: 'shop', started_at: fromNow(-73), finished_at: fromNow(-72), pages: 1, listings: 0, problem: 'Page layout changed',
  });
}

module.exports = { seedDeals };

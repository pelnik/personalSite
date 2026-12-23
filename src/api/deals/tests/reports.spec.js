const {
  app, admin, upload, listing, auction, addVote, setScores, clearDeals, useDealsEnv, daysAgo, daysAhead, client,
} = require('./helpers');

useDealsEnv();
beforeEach(clearDeals);
afterEach(() => { expect(app.lateErrors).toEqual([]); });
afterAll(async () => { await client.end(); });

const ids = (count, prefix) => Array.from({ length: count }, (_, index) => `${prefix}${index}`);

async function build(body = {}) {
  const res = await admin('post', '/reports', body);
  expect(res.status).toBe(200);
  return res.body.report;
}
const shown = (report) => report.listings.map(({ sourceId }) => sourceId);
const setPrice = (sourceId, priceCents) => upload([{ source: 'shop', sourceId, priceCents }]);

test('returns null when there has never been anything to show', async () => {
  expect(await build()).toBeNull();
  expect((await client.query('SELECT 1 FROM reports')).rowCount).toBe(0);
});

test('uploaded listings appear in a report', async () => {
  await upload([listing({ sourceId: 'a' }), auction({ sourceId: 'b' })]);
  const report = await build();
  expect(report).toMatchObject({ id: expect.any(Number), createdAt: expect.any(String) });
  expect(shown(report).sort()).toEqual(['a', 'b']);
  expect(report.listings[0]).toMatchObject({ pickedAs: 'random', vote: null, title: expect.any(String), priceCents: 10000 });
});

test('mixes 14 top, 3 uncertain and 3 random picks, in that order', async () => {
  const names = ids(30, 'n');
  await upload(names.map((sourceId) => listing({ sourceId })));
  // n0 scores highest. Interest is nearest 0.5 for n20, n21 and n19.
  await setScores(Object.fromEntries(names.map((name, index) => [name, [1 - index / 100, 0.9 - index / 50]])));

  const { listings } = await build();

  expect(listings.map(({ pickedAs }) => pickedAs)).toEqual([
    ...Array(14).fill('top'), ...Array(3).fill('uncertain'), ...Array(3).fill('random'),
  ]);
  const names20 = listings.map(({ sourceId }) => sourceId);
  expect(names20.slice(0, 14)).toEqual(names.slice(0, 14));
  expect(names20[14]).toBe('n20');
  expect(names20.slice(15, 17).sort()).toEqual(['n19', 'n21']);
  expect(new Set(names20).size).toBe(20);
});

test('random picks fill the places left without scores', async () => {
  await upload(ids(25, 'n').map((sourceId) => listing({ sourceId })));
  await setScores({ n3: 0.2, n7: 0.9 });

  const { listings } = await build();

  expect(listings).toHaveLength(20);
  expect(listings.slice(0, 2).map(({ sourceId }) => sourceId)).toEqual(['n7', 'n3']);
  expect(listings.slice(2).every(({ pickedAs }) => pickedAs === 'random')).toBe(true);
});

test('random picks take turns between sources', async () => {
  await upload([...ids(60, 's').map((sourceId) => listing({ sourceId })), ...ids(5, 'g').map((sourceId) => auction({ sourceId }))]);
  const { listings } = await build();
  expect(listings.slice(0, 10).filter(({ source }) => source === 'gsa')).toHaveLength(5);
});

test('equal scores go by price against the estimated value', async () => {
  await upload([
    auction({ sourceId: 'bid', priceCents: 100, valueCents: 100000 }),
    listing({ sourceId: 'no-value', priceCents: 100 }),
    listing({ sourceId: 'fair', priceCents: 9000, shippingCents: 1000, valueCents: 10000 }),
    listing({ sourceId: 'bargain', priceCents: 5000, valueCents: 10000 }),
  ]);
  await setScores({ bid: 0.75, 'no-value': 0.75, fair: 0.75, bargain: 0.75 });
  expect(shown(await build())).toEqual(['bargain', 'fair', 'bid', 'no-value']);
});

test('shows one listing per repost group, the cheapest', async () => {
  const same = { title: 'Oak table', location: 'Austin, TX' };
  await upload([
    listing({ sourceId: 'dear', ...same, priceCents: 9000 }),
    listing({ sourceId: 'cheap', ...same, priceCents: 5000, shippingCents: 1000 }),
    listing({ sourceId: 'shipping', ...same, priceCents: 4000, shippingCents: 4000 }),
  ]);
  expect(shown(await build())).toEqual(['cheap']);
});

test('leaves out ignored, ended, unseen and trimmed listings', async () => {
  await upload([listing({ sourceId: 'unseen' })], daysAgo(8));
  await upload([
    listing({ sourceId: 'ignored' }), listing({ sourceId: 'trimmed' }), listing({ sourceId: 'good' }),
    auction({ sourceId: 'ended', auctionEndsAt: daysAgo(1) }), auction({ sourceId: 'running', auctionEndsAt: daysAhead(1) }),
  ]);
  await client.query("UPDATE listings SET ignored_at = now() WHERE source_id = 'ignored'");
  await client.query("UPDATE listings SET trimmed_at = now() WHERE source_id = 'trimmed'");
  expect(shown(await build()).sort()).toEqual(['good', 'running']);
});

describe('what comes back', () => {
  test('nothing is shown twice, and no empty report is saved', async () => {
    const same = { title: 'Oak table', location: 'Austin, TX' };
    await upload([listing({ sourceId: 'a', ...same })]);
    const first = await build();
    await upload([listing({ sourceId: 'repost', ...same })]);

    expect((await build()).id).toBe(first.id);
    await upload([listing({ sourceId: 'b' })]);
    expect(shown(await build())).toEqual(['b']);
    expect((await client.query('SELECT 1 FROM reports')).rowCount).toBe(2);
  });

  test.each([
    ['15% cheaper', 8500, true],
    ['14% cheaper', 8600, false],
  ])('an unrated listing %s: %i', async (_name, price, returns) => {
    await upload([listing({ sourceId: 'a', priceCents: 10000 })]);
    const first = await build();
    await setPrice('a', price);
    const next = await build();
    expect(next.id !== first.id).toBe(returns);
  });

  test('compares with the price at the last showing, not the first', async () => {
    await upload([listing({ sourceId: 'a', priceCents: 10000 })]);
    await build();
    await setPrice('a', 8000);
    const second = await build();
    await setPrice('a', 7500);
    expect((await build()).id).toBe(second.id);
  });

  test('an auction never comes back, whatever its bid', async () => {
    await upload([auction({ sourceId: 'a', priceCents: 10000 })]);
    const first = await build();
    await upload([{ source: 'gsa', sourceId: 'a', priceCents: 100 }]);
    expect((await build()).id).toBe(first.id);
  });

  test.each([
    ['up', null, false],
    ['down', null, false],
    ['down', 'not_interested', false],
    ['down', 'have_one', false],
    ['down', 'too_expensive', true],
    ['down', 'bad_condition', true],
    ['down', 'too_far', true],
    ['cleared', null, true],
  ])('after a price drop, a listing voted %s (%s) returns: %s', async (value, reason, returns) => {
    await upload([listing({ sourceId: 'a', priceCents: 10000 })]);
    const first = await build();
    await addVote('a', value, reason);
    await setPrice('a', 5000);
    expect((await build()).id !== first.id).toBe(returns);
  });

  test('something rated in the full list first counts as seen', async () => {
    await upload([listing({ sourceId: 'a', priceCents: 10000 })]);
    await addVote('a', 'down', 'too_expensive');
    expect(await build()).toBeNull();
    await setPrice('a', 8000);
    expect(shown(await build())).toEqual(['a']);
  });
});

describe('onlyIfNewDay', () => {
  const today = { onlyIfNewDay: true, timeZone: 'UTC' };

  test("reuses today's report, with votes made since", async () => {
    await upload([listing({ sourceId: 'a' })]);
    const first = await build(today);
    await upload([listing({ sourceId: 'b' })]);
    await addVote('a', 'down', 'too_far');

    const again = await build(today);
    expect(again.id).toBe(first.id);
    expect(again.listings[0].vote).toEqual({ value: 'down', reason: 'too_far' });
    expect(shown(await build({ onlyIfNewDay: false }))).toEqual(['b']);
  });

  test('two requests at once make one report', async () => {
    await upload(ids(30, 'n').map((sourceId) => listing({ sourceId })));
    const [one, two] = await Promise.all([build(today), build(today)]);
    expect(one).toEqual(two);
    expect((await client.query('SELECT 1 FROM reports')).rowCount).toBe(1);
  });

  test("the day changes at the browser's midnight", async () => {
    await upload([listing({ sourceId: 'a' })]);
    const first = await build(today);
    await upload([listing({ sourceId: 'b' })]);
    // Kiritimati is always 25 hours ahead of Niue, so 20 hours ago was
    // yesterday in at least one of them, and today in at most one.
    await client.query("UPDATE reports SET created_at = now() - interval '20 hours'");
    const day = (timeZone, time) => new Date(time).toLocaleDateString('en-CA', { timeZone });
    const zones = ['Pacific/Niue', 'UTC', 'Pacific/Kiritimati', 'America/Chicago', 'Asia/Tokyo'];
    const created = Date.now() - 20 * 60 * 60 * 1000;
    const same = zones.find((zone) => day(zone, created) === day(zone, Date.now()));
    const next = zones.find((zone) => day(zone, created) !== day(zone, Date.now()));

    if (same) expect((await build({ onlyIfNewDay: true, timeZone: same })).id).toBe(first.id);
    expect(next).toBeDefined();
    expect(shown(await build({ onlyIfNewDay: true, timeZone: next }))).toEqual(['b']);
  });

  test.each([
    { onlyIfNewDay: true },
    { onlyIfNewDay: true, timeZone: 'Mars/Olympus' },
    { onlyIfNewDay: true, timeZone: 5 },
    { timeZone: 'nope' },
    { onlyIfNewDay: 'yes' },
  ])('refuses %j', async (body) => {
    const res = await admin('post', '/reports', body);
    expect(res.status).toBe(400);
    expect(res.body.name).toBe('InvalidDealsInputError');
  });
});

const {
  app, api, auth, login, admin, sync, upload, listing, auction, getRow, addVote, setScores, clearDeals, useDealsEnv,
  daysAgo, daysAhead, client, SYNC_TOKEN,
} = require('./helpers');

useDealsEnv();
beforeEach(clearDeals);
afterEach(() => { expect(app.lateErrors).toEqual([]); });
afterAll(async () => { await client.end(); });

describe('access', () => {
  const routes = [
    ['post', '/reports'], ['get', '/listings'], ['post', '/listings/1/votes'], ['put', '/listings/1/ignored'], ['get', '/status'],
  ];

  test.each(routes)('%s %s is only for admins', async (method, path) => {
    const loggedOut = await api()[method](`/api/deals${path}`).expect(400).expect('Cache-Control', 'no-store');
    expect(loggedOut.body.name).toBe('MissingUserError');
    const visitor = await api()[method](`/api/deals${path}`).set(auth(await login('albert', 'bertie99'))).expect(400);
    expect(visitor.body.name).toBe('MissingAdminUserError');
    await api()[method](`/api/deals${path}`).set(auth(SYNC_TOKEN)).expect(400);
  });
});

describe('votes', () => {
  const vote = async (id, body) => admin('post', `/listings/${id}/votes`, body);
  let id;
  beforeEach(async () => {
    await upload([listing({ sourceId: 'a', priceCents: 7000 })]);
    ({ id } = await getRow('a'));
  });
  const current = async () => (await admin('get', '/listings?status=all')).body.listings[0].vote;

  test('the latest counts, with the price at the time, and cleared undoes it', async () => {
    const { body } = await vote(id, { value: 'up' });
    expect(body.vote).toEqual({ id: expect.any(Number), listingId: id, value: 'up', reason: null, priceCents: 7000, createdAt: expect.any(String) });
    expect(await current()).toEqual({ value: 'up', reason: null });
    await vote(id, { value: 'down' });
    await vote(id, { value: 'down', reason: 'too_expensive' });
    expect(await current()).toEqual({ value: 'down', reason: 'too_expensive' });
    await vote(id, { value: 'cleared' });
    expect(await current()).toBeNull();
    expect((await client.query('SELECT 1 FROM votes')).rowCount).toBe(4);
  });

  test.each([
    { value: 'up', reason: 'too_far' },
    { value: 'cleared', reason: 'too_far' },
    { value: 'down', reason: 'ugly' },
    { value: 'sideways' },
    {},
  ])('refuses %j', async (body) => {
    expect((await vote(id, body)).body.name).toBe('InvalidDealsInputError');
  });

  test('refuses an unknown or invalid listing', async () => {
    expect((await vote(999999, { value: 'up' })).body.name).toBe('DealNotFoundError');
    expect((await vote('abc', { value: 'up' })).body.name).toBe('InvalidDealsInputError');
    expect((await vote(99999999999, { value: 'up' })).body.name).toBe('InvalidDealsInputError');
  });
});

test('ignoring and restoring covers every repost', async () => {
  const same = { title: 'Oak table', location: 'Austin, TX' };
  await upload([listing({ sourceId: 'a', ...same }), listing({ sourceId: 'b', ...same }), listing({ sourceId: 'c' })]);
  const { id } = await getRow('b');
  const ignored = async () => (await admin('get', '/listings?status=ignored')).body.listings.map(({ sourceId }) => sourceId).sort();

  expect((await admin('put', `/listings/${id}/ignored`, { ignored: true })).body).toEqual({ ignored: true });
  expect(await ignored()).toEqual(['a', 'b']);
  await admin('put', `/listings/${id}/ignored`, { ignored: false });
  expect(await ignored()).toEqual([]);

  expect((await admin('put', `/listings/${id}/ignored`, { ignored: 'yes' })).status).toBe(400);
  expect((await admin('put', '/listings/999999/ignored', { ignored: true })).body.name).toBe('DealNotFoundError');
});

describe('GET /listings', () => {
  const find = async (query = '') => {
    const { status, body } = await admin('get', `/listings${query}`);
    expect(status).toBe(200);
    return body;
  };
  const names = async (query) => (await find(query)).listings.map(({ sourceId }) => sourceId);

  test('filters by status', async () => {
    await upload([listing({ sourceId: 'gone' }), listing({ sourceId: 'gone-shown' })], daysAgo(10));
    await client.query("UPDATE listings SET last_seen_at = now() WHERE source_id = 'gone-shown'");
    await upload(['shown', 'liked', 'disliked', 'cleared'].map((sourceId) => listing({ sourceId })));
    await admin('post', '/reports', {});
    await client.query("UPDATE listings SET last_seen_at = now() - interval '10 days' WHERE source_id = 'gone-shown'");
    await upload([listing({ sourceId: 'fresh' }), listing({ sourceId: 'ignored' }), listing({ sourceId: 'trimmed' })]);
    await addVote('liked', 'up');
    await addVote('disliked', 'down');
    await addVote('cleared', 'up');
    await addVote('cleared', 'cleared');
    await client.query("UPDATE listings SET ignored_at = now() WHERE source_id = 'ignored'");
    await client.query("UPDATE listings SET trimmed_at = now() WHERE source_id = 'trimmed'");

    const sorted = async (query) => (await names(query)).sort();
    expect(await sorted('')).toEqual(['cleared', 'disliked', 'fresh', 'liked', 'shown']);
    expect(await sorted('?status=unrated')).toEqual(['cleared', 'gone-shown', 'shown']);
    expect(await sorted('?status=up')).toEqual(['liked']);
    expect(await sorted('?status=down')).toEqual(['disliked']);
    expect(await sorted('?status=ignored')).toEqual(['ignored']);
    expect(await sorted('?status=all')).toEqual(['cleared', 'disliked', 'fresh', 'gone', 'gone-shown', 'ignored', 'liked', 'shown']);
  });

  test('sorts', async () => {
    await upload([listing({ sourceId: 'old', priceCents: 300 })], daysAgo(2));
    await upload([
      listing({ sourceId: 'cheap', priceCents: 100 }),
      listing({ sourceId: 'shipped', priceCents: 50, shippingCents: 500 }),
      auction({ sourceId: 'later', priceCents: null, auctionEndsAt: daysAhead(5) }),
      auction({ sourceId: 'soon', priceCents: 200, auctionEndsAt: daysAhead(1) }),
      auction({ sourceId: 'long-ended', priceCents: 950, auctionEndsAt: daysAgo(6) }),
      auction({ sourceId: 'ended', priceCents: 900, auctionEndsAt: daysAgo(1) }),
    ], daysAgo(1));
    await setScores({ old: 0.5, soon: 0.9 });

    expect((await names('?status=all')).slice(0, 2)).toEqual(['soon', 'old']);
    expect((await names('?status=all&sort=newest')).at(-1)).toBe('old');
    expect(await names('?status=all&sort=price')).toEqual(['cheap', 'soon', 'old', 'shipped', 'ended', 'long-ended', 'later']);
    expect((await names('?status=all&sort=ending')).slice(0, 4)).toEqual(['soon', 'later', 'ended', 'long-ended']);
  });

  test('searches titles literally and filters by source', async () => {
    await upload([
      listing({ sourceId: 'a', title: '100% Wool Coat' }), listing({ sourceId: 'b', title: '1000 wool socks' }),
      auction({ sourceId: 'c', title: 'Wool_blanket \\ lot' }),
    ]);
    expect((await names('?search=WOOL')).sort()).toEqual(['a', 'b', 'c']);
    expect(await names('?search=100%25')).toEqual(['a']);
    expect(await names('?search=_')).toEqual(['c']);
    expect(await names('?search=%5C')).toEqual(['c']);
    expect(await names('?search=wool&source=gsa')).toEqual(['c']);
  });

  test('pages by 50 with the total', async () => {
    await upload(Array.from({ length: 53 }, () => listing()));
    const first = await find();
    expect(first).toMatchObject({ total: 53, page: 1, pageSize: 50 });
    expect(first.listings).toHaveLength(50);
    const second = await find('?page=2');
    expect(second.listings).toHaveLength(3);
    expect(new Set([...first.listings, ...second.listings].map(({ id }) => id)).size).toBe(53);
    expect(await find('?page=9')).toMatchObject({ total: 53, listings: [] });
  });

  test.each(['status=closed', 'sort=random', 'source=elsewhere', 'page=0', 'page=x', 'search=a&search=b', `search=${'x'.repeat(101)}`])(
    'refuses ?%s', async (query) => {
      expect((await admin('get', `/listings?${query}`)).body.name).toBe('InvalidDealsInputError');
    }
  );
});

describe('GET /status', () => {
  const saveRun = (id, run) => sync('put', `/runs/${id}`).send({ source: 'gsa', ...run }).expect(200);

  test('lists the sources, with no tasks before the first run', async () => {
    expect((await admin('get', '/status')).body).toEqual({ sources: ['gsa', 'shop'], tasks: [] });
  });

  test("returns each task's last finished run and last problem", async () => {
    await saveRun('1', { task: 'gsa', startedAt: daysAgo(3), finishedAt: daysAgo(3), problem: 'too few lots' });
    await saveRun('2', { task: 'gsa', startedAt: daysAgo(1), finishedAt: daysAgo(1), pages: 1, listings: 40 });
    await saveRun('3', { task: 'gsa', startedAt: daysAgo(0) });
    await saveRun('4', { task: 'gsa-ratings', startedAt: daysAgo(5), finishedAt: daysAgo(4) });
    await saveRun('5', { task: 'gsa-ratings', startedAt: daysAgo(1) });
    await saveRun('6', { task: 'new', startedAt: daysAgo(0) });
    await saveRun('7', { task: 'retired', startedAt: daysAgo(100), finishedAt: daysAgo(100) });

    const { body: { tasks } } = await admin('get', '/status');
    expect(tasks).toEqual([
      {
        task: 'gsa', source: 'gsa', quiet: false,
        lastRun: { finishedAt: expect.any(String), pages: 1, listings: 40, problem: null },
        lastProblem: { problem: 'too few lots', startedAt: expect.any(String) },
      },
      { task: 'gsa-ratings', source: 'gsa', quiet: true, lastRun: expect.objectContaining({ problem: null }), lastProblem: null },
      { task: 'new', source: 'gsa', quiet: false, lastRun: null, lastProblem: null },
    ]);
  });
});

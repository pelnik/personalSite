const {
  app, api, auth, login, admin, sync, upload, listing, auction, getRow, addVote, addReport, clearDeals, useDealsEnv, daysAgo, client,
} = require('./helpers');
const { clearShowcase } = require('../api/showcase');

useDealsEnv();
beforeEach(async () => {
  await clearDeals();
  clearShowcase();
});
afterEach(() => {
  jest.restoreAllMocks();
  expect(app.lateErrors).toEqual([]);
});
afterAll(async () => { await client.end(); });

// As a visitor sees it, with no login. Fresh unless `cached` is asked for.
async function showcase({ cached = false } = {}) {
  if (!cached) clearShowcase();
  const response = await api().get('/api/deals/showcase').expect(200);
  return response.body.showcase;
}
const titles = async (options) => (await showcase(options)).recent.map(({ title }) => title);
const ended = (fields) => auction({ auctionEndsAt: daysAgo(1), ...fields });
const setPublic = async (sourceId, value) => admin('put', `/listings/${(await getRow(sourceId)).id}/public`, { public: value });

describe('GET /showcase', () => {
  test.each([[undefined], ['false'], ['1']])('returns null and runs no queries with DEALS_SHOWCASE=%s', async (value) => {
    if (value === undefined) delete process.env.DEALS_SHOWCASE;
    else process.env.DEALS_SHOWCASE = value;
    const query = jest.spyOn(client, 'query');
    expect(await showcase()).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });

  test('with no data, leaves out every chart', async () => {
    expect(await showcase()).toEqual({
      votes: 0, takeover: null, recent: [], funnel: null, learning: null, likes: null, accuracy: null,
    });
  });

  test('sends exactly the allowed fields of a listing with every column filled in', async () => {
    const { id: interest } = (await admin('post', '/interests', { name: 'Secret interest', category: 'Home', searchTerms: ['secret term'] })).body;
    await upload([listing({
      sourceId: 'full', title: 'Oak table', description: 'Secret description', category: 'Furniture', priceCents: 5000,
      shippingCents: 1234, condition: 'good', valueCents: 20000, claudeRating: 4, claudeNote: 'Secret note', location: 'Secret City',
      distanceMiles: 87, openedAt: daysAgo(0), size: 'M', department: 'mens', foundByBrowsing: true, interestIds: [interest],
    })]);
    await addReport(1, { full: 'top' }, 0.7);
    await addVote('full', 'down', 'too_far');
    await setPublic('full', true);
    await sync('put', '/runs/secret-run').send({ task: 'shop', source: 'shop', startedAt: daysAgo(0), problem: 'Secret problem' }).expect(200);
    // A column nobody thought about must not show up by itself.
    const { rows: columns } = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'listings' AND table_schema = 'public'");
    const row = await getRow('full');
    const unset = columns.map(({ column_name: name }) => name).filter((name) => row[name] === null);
    expect(unset.sort()).toEqual(['auction_ends_at', 'ignored_at', 'interest_score', 'model_run_id', 'offer_score', 'score', 'trimmed_at']);

    const { body, text } = await api().get('/api/deals/showcase').expect(200);
    expect(body.showcase.recent).toEqual([{
      title: 'Oak table', category: 'Furniture', priceType: 'fixed', priceCents: 5000, valueCents: 20000, score: 0.7, vote: 'down',
    }]);
    expect(text).not.toMatch(/secret|shop|too_far|1234|mens/i);
  });

  test('a GSA lot appears once it is rated and the auction has ended', async () => {
    await upload([
      ended({ sourceId: 'rated', title: 'Rated lot' }), ended({ sourceId: 'unrated' }), auction({ sourceId: 'running' }),
      ended({ sourceId: 'cleared' }),
    ]);
    await addVote('rated', 'up');
    await addVote('running', 'up');
    await addVote('cleared', 'up');
    await addVote('cleared', 'cleared');
    expect(await titles()).toEqual(['Rated lot']);
    // Not even on request, because that could bring in other bidders.
    await setPublic('running', true);
    expect(await titles()).toEqual(['Rated lot']);
  });

  test('another site needs Show publicly', async () => {
    await upload([listing({ sourceId: 'sale', title: 'Desk' })]);
    await addVote('sale', 'up');
    expect(await titles()).toEqual([]);
    await setPublic('sale', true);
    expect(await titles()).toEqual(['Desk']);
    await setPublic('sale', null);
    expect(await titles()).toEqual([]);
  });

  test('shows the last 6 rated, with the score from when each was shown', async () => {
    const ids = Array.from({ length: 8 }, (_, index) => `lot-${index}`);
    await upload(ids.map((sourceId) => ended({ sourceId, title: sourceId })));
    await addReport(2, { 'lot-7': 'top' }, 0.8);
    for (const id of ids) await addVote(id, 'up');
    await addVote('lot-0', 'down');
    // Scores from after the vote don't count.
    await client.query('UPDATE listings SET score = 0.1');
    const { recent, votes } = await showcase();
    expect(recent.map(({ title }) => title)).toEqual(['lot-0', 'lot-7', 'lot-6', 'lot-5', 'lot-4', 'lot-3']);
    expect(recent.map(({ score }) => score)).toEqual([null, 0.8, null, null, null, null]);
    expect(votes).toBe(8);
  });
});

describe('the cache', () => {
  beforeEach(async () => {
    await upload([ended({ sourceId: 'a', title: 'First' }), ended({ sourceId: 'b', title: 'Second' })]);
    await addVote('a', 'up');
  });

  test('20 requests at once run the queries once, and later ones run none', async () => {
    const query = jest.spyOn(client, 'query');
    await showcase();
    const once = query.mock.calls.length;
    query.mockClear();
    clearShowcase();
    const results = await Promise.all(Array.from({ length: 20 }, () => showcase({ cached: true })));
    expect(query).toHaveBeenCalledTimes(once);
    expect(new Set(results.map(({ recent }) => recent[0].title))).toEqual(new Set(['First']));
    await showcase({ cached: true });
    expect(query).toHaveBeenCalledTimes(once);
  });

  test('lasts 10 minutes', async () => {
    expect(await titles()).toEqual(['First']);
    await addVote('b', 'up');
    expect(await titles({ cached: true })).toEqual(['First']);
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now + 10 * 60 * 1000 + 1000);
    expect(await titles({ cached: true })).toEqual(['Second', 'First']);
  });

  test('a vote, an ignore and Keep private each show at once', async () => {
    expect(await titles({ cached: true })).toEqual(['First']);
    const { id: first } = await getRow('a');
    const { id: second } = await getRow('b');
    await admin('post', `/listings/${second}/votes`, { value: 'down' });
    expect(await titles({ cached: true })).toEqual(['Second', 'First']);
    await admin('put', `/listings/${first}/ignored`, { ignored: true });
    expect(await titles({ cached: true })).toEqual(['Second']);
    await setPublic('b', false);
    expect(await titles({ cached: true })).toEqual([]);
  });

  test('a failure is not kept', async () => {
    jest.spyOn(client, 'query').mockRejectedValueOnce({ name: 'TestError', message: 'down' });
    expect((await api().get('/api/deals/showcase')).status).not.toBe(200);
    expect(await titles({ cached: true })).toEqual(['First']);
  });
});

describe('PUT /listings/:id/public', () => {
  test('is only for admins', async () => {
    await upload([listing({ sourceId: 'a' })]);
    const { id } = await getRow('a');
    const send = (headers = {}) => api().put(`/api/deals/listings/${id}/public`).set(headers).send({ public: true });
    expect((await send()).body.name).toBe('MissingUserError');
    expect((await send(auth(await login('sandra', 'sandra123')))).body.name).toBe('MissingAdminUserError');
    expect((await getRow('a')).public).toBeNull();
  });

  test('refuses anything but true, false and null', async () => {
    await upload([listing({ sourceId: 'a' })]);
    for (const value of [undefined, 'true', 1]) expect((await setPublic('a', value)).body.name).toBe('InvalidDealsInputError');
    expect((await admin('put', '/listings/999999/public', { public: true })).body.name).toBe('DealNotFoundError');
  });

  test('uploading the listing again keeps the choice', async () => {
    const item = listing({ sourceId: 'a' });
    await upload([item], daysAgo(1));
    await setPublic('a', true);
    await upload([item]);
    expect((await getRow('a')).public).toBe(true);
  });
});

describe('charts', () => {
  test('counts what became of the listings from the last 30 days', async () => {
    await upload([
      listing({ sourceId: 'liked', openedAt: daysAgo(1) }), listing({ sourceId: 'shown', openedAt: daysAgo(1) }), listing(),
    ], daysAgo(1));
    await upload([listing({ sourceId: 'old', openedAt: daysAgo(40) })], daysAgo(40));
    await addReport(3, { liked: 'top', shown: 'random', old: 'top' });
    await addReport(2, { liked: 'top' });
    expect((await showcase()).funnel).toBeNull();
    await addVote('liked', 'up');
    await addVote('old', 'up');
    await addVote('shown', 'down');
    expect((await showcase()).funnel).toEqual({ collected: 3, opened: 2, shown: 2, liked: 1 });
  });

  test('groups small categories, and needs two others', async () => {
    const add = async (category, up, down) => {
      const items = Array.from({ length: up + down }, () => listing(category ? { category } : {}));
      await upload(items);
      for (const [index, { sourceId }] of items.entries()) await addVote(sourceId, index < up ? 'up' : 'down');
    };
    await add('Tools', 4, 1);
    await add('Home', 1, 3);
    await add(null, 6, 0);
    expect((await showcase()).likes).toBeNull();
    await add('Furniture', 2, 5);
    expect((await showcase()).likes).toEqual([
      { name: 'Furniture', up: 2, down: 5 }, { name: 'Tools', up: 4, down: 1 }, { name: 'Other', up: 7, down: 3 },
    ]);
  });

  test('needs three weeks with both top and random picks', async () => {
    const addWeek = async (daysBack, picks = ['top', 'uncertain', 'random']) => {
      const names = picks.map((pick) => `${pick}-${daysBack}`);
      await upload(names.map((sourceId) => listing({ sourceId })), daysAgo(daysBack));
      await addReport(daysBack * 24 + 1, Object.fromEntries(names.map((name) => [name, name.split('-')[0]])));
      for (const name of names) await addVote(name, name.startsWith('top') ? 'up' : 'down');
      await client.query(
        `UPDATE votes SET created_at = now() - $1 * interval '1 day'
         WHERE listing_id IN (SELECT id FROM listings WHERE source_id = ANY($2))`, [daysBack, names]
      );
    };
    await addWeek(0);
    await addWeek(35);
    await addWeek(21, ['top']);
    await addWeek(7, ['random']);
    expect((await showcase()).learning).toBeNull();
    await addWeek(14);
    const { weeks, votes } = (await showcase()).learning;
    // Starts at the first vote and keeps the week with none.
    expect(weeks).toHaveLength(6);
    expect(votes[0]).toEqual({ week: weeks[0], pickedAs: 'random', up: 0, votes: 1 });
    expect(votes.map(({ pickedAs }) => pickedAs)).toEqual(['random', 'top', 'top', 'random', 'top', 'random', 'random', 'top']);
  });

  test('compares the rankings once there are three days of it, and says when the model took over', async () => {
    const save = async (daysBack, kind, metrics) => {
      const { body: { id } } = await sync('post', '/model-runs').send({ kind, voteCount: 90, metrics }).expect(200);
      await client.query("UPDATE model_runs SET created_at = now() - $2 * interval '1 day' WHERE id = $1", [id, daysBack]);
    };
    await save(9, 'claude', { claudeAuc: 0.6 });
    await save(8, 'model', { claudeAuc: 0.6, modelAuc: 0.7 });
    await save(7, 'claude', { claudeAuc: 0.62, modelAuc: 0.6 });
    expect(await showcase()).toMatchObject({ takeover: null, accuracy: null });
    await save(6, 'model', { claudeAuc: 0.6, modelAuc: 0.66, secret: 1 });
    await save(5, 'model', { claudeAuc: 0.6, modelAuc: 0.68 });
    const { takeover, accuracy } = await showcase();
    expect(takeover.slice(0, 10)).toBe(daysAgo(6).slice(0, 10));
    expect(accuracy).toHaveLength(4);
    expect(accuracy.at(-1)).toEqual({ day: daysAgo(5).slice(0, 10), claude: 0.6, model: 0.68 });
  });
});

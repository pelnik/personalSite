const {
  app, api, auth, sync, upload, listing, auction, getRow, addVote, clearDeals, useDealsEnv, daysAgo, daysAhead, client,
} = require('./helpers');

useDealsEnv();
beforeEach(clearDeals);
afterEach(() => { expect(app.lateErrors).toEqual([]); });
afterAll(async () => { await client.end(); });

async function priceHistory(sourceId) {
  const { rows } = await client.query(
    `SELECT p.price_cents FROM price_changes p JOIN listings l ON l.id = p.listing_id
     WHERE l.source_id = $1 ORDER BY p.seen_at`,
    [sourceId]
  );
  return rows.map(({ price_cents: price }) => price);
}

describe('access', () => {
  test('is off (404) without a token on the server', async () => {
    delete process.env.DEALS_SYNC_TOKEN;
    await api().get('/api/deals/sync/votes').set(auth('undefined')).expect(404);
  });

  test('refuses a missing, wrong or site-login token', async () => {
    const { body: { token } } = await api().post('/api/auth/login').send({ username: 'albert', password: 'bertie99' }).expect(200);
    await api().get('/api/deals/sync/votes').expect(401);
    await api().get('/api/deals/sync/votes').set(auth('nope')).expect(401);
    const { body } = await api().get('/api/deals/sync/votes').set(auth(token)).expect(401).expect('Cache-Control', 'no-store');
    expect(body.name).toBe('Unauthorized');
  });

  test('answers 404 for an unknown sync path', async () => {
    await sync('get', '/nothing').expect(404);
  });
});

describe('POST /sync/listings', () => {
  test('saves a new listing with its first price', async () => {
    const seenAt = daysAgo(1);
    const result = await upload([auction({ sourceId: 'a1', title: 'Desk', location: 'Austin, TX', priceCents: 2500 })], seenAt);

    expect(result).toEqual({ saved: 1, skipped: 0, rejected: [] });
    const row = await getRow('a1');
    expect(row).toMatchObject({
      source: 'gsa', title: 'Desk', title_key: 'desk', price_cents: 2500, price_type: 'bid', repost_group_id: row.id,
      ignored_at: null, score: null, trimmed_at: null,
    });
    expect(row.first_seen_at.toISOString()).toBe(seenAt);
    expect(row.last_seen_at.toISOString()).toBe(seenAt);
    expect(await priceHistory('a1')).toEqual([2500]);
  });

  test('uploading the same batch twice changes nothing', async () => {
    const batch = [listing(), listing(), auction()];
    const seenAt = daysAgo(1);
    await upload(batch, seenAt);
    const before = (await client.query('SELECT * FROM listings ORDER BY id')).rows;

    await upload(batch, seenAt);

    expect((await client.query('SELECT * FROM listings ORDER BY id')).rows).toEqual(before);
    expect((await client.query('SELECT 1 FROM price_changes')).rowCount).toBe(3);
  });

  test('records each price change once and moves the last-seen date', async () => {
    const item = listing({ sourceId: 'a1', priceCents: 5000 });
    await upload([item], daysAgo(3));
    await upload([item], daysAgo(2));
    await upload([{ ...item, priceCents: 4000 }], daysAgo(1));
    await upload([{ ...item, priceCents: 4000 }], daysAgo(1));

    expect(await priceHistory('a1')).toEqual([5000, 4000]);
    const row = await getRow('a1');
    expect(row.price_cents).toBe(4000);
    expect(row.first_seen_at < row.last_seen_at).toBe(true);
  });

  test('skips an upload older than the last one', async () => {
    const item = listing({ sourceId: 'a1', title: 'New title' });
    await upload([item], daysAgo(1));

    const result = await upload([{ ...item, title: 'Old title', priceCents: 1 }], daysAgo(2));

    expect(result).toEqual({ saved: 0, skipped: 1, rejected: [] });
    expect(await getRow('a1')).toMatchObject({ title: 'New title', price_cents: 10000 });
  });

  test('fills in fields from a second upload with the same time', async () => {
    const seenAt = daysAgo(1);
    await upload([listing({ sourceId: 'a1', title: 'Lamp' })], seenAt);

    await upload([{ source: 'shop', sourceId: 'a1', description: 'Brass', valueCents: 20000, claudeRating: 4, openedAt: seenAt }], seenAt);

    expect(await getRow('a1')).toMatchObject({ title: 'Lamp', description: 'Brass', value_cents: 20000, claude_rating: 4 });
    expect(await priceHistory('a1')).toEqual([10000]);
  });

  test('keeps a missing field and clears a null one', async () => {
    await upload([listing({ sourceId: 'a1', description: 'Brass', condition: 'good' })], daysAgo(2));
    await upload([{ source: 'shop', sourceId: 'a1', condition: null }], daysAgo(1));

    expect(await getRow('a1')).toMatchObject({ description: 'Brass', condition: null, price_cents: 10000 });
  });

  test('saves the good listings and reports the bad ones', async () => {
    const lookAlike = 'https://www.gsaauctions.gov.example.com/1';
    const result = await upload([
      listing({ sourceId: 'good' }),
      listing({ sourceId: 'http', url: 'http://shop.example.com/1' }),
      listing({ sourceId: 'script', url: 'javascript:alert(1)' }),
      auction({ sourceId: 'look-alike', url: lookAlike }),
      listing({ sourceId: 'other-host', url: 'https://www.gsaauctions.gov/1' }),
      listing({ sourceId: 'stranger', source: 'elsewhere', url: 'https://elsewhere.example.com/1' }),
      { source: 'shop', sourceId: 'no-title', valueCents: 5 },
    ]);

    expect(result.saved).toBe(1);
    expect(result.rejected).toEqual([
      { sourceId: 'http', reason: 'invalid url' },
      { sourceId: 'script', reason: 'invalid url' },
      { sourceId: 'look-alike', reason: 'invalid url' },
      { sourceId: 'other-host', reason: 'invalid url' },
      { sourceId: 'stranger', reason: 'unknown source' },
      { sourceId: 'no-title', reason: 'url is required' },
    ]);
    expect((await client.query('SELECT source_id FROM listings')).rows).toEqual([{ source_id: 'good' }]);
  });

  test.each([
    ['no seenAt', { listings: [] }],
    ['a date without a time', { seenAt: '2026-12-07', listings: [] }],
    ['a time far in the future', { seenAt: daysAhead(1), listings: [] }],
    ['no listings', { seenAt: daysAgo(1) }],
    ['too many listings', { seenAt: daysAgo(1), listings: Array.from({ length: 101 }, () => ({})) }],
  ])('refuses %s', async (_name, body) => {
    const { body: error } = await sync('post', '/listings').send(body).expect(400);
    expect(error.name).toBe('InvalidDealsInputError');
  });
});

test('accepts a full batch with every text field at its longest', async () => {
  const text = (length) => '漢'.repeat(length);
  const longUrl = `https://shop.example.com/${'a'.repeat(1970)}`;
  const listings = Array.from({ length: 100 }, () => listing({
    title: text(300), description: text(4000), claudeNote: text(500), url: longUrl,
  }));
  expect(Buffer.byteLength(JSON.stringify(listings))).toBeGreaterThan(1024 * 1024);
  expect(await upload(listings)).toMatchObject({ rejected: [] });
  expect((await client.query('SELECT 1 FROM listings')).rowCount).toBe(100);
});

test("doesn't read the body before checking the token", async () => {
  const res = await api().post('/api/deals/sync/listings').set('Content-Type', 'application/json').send('{not json').expect(401);
  expect(res.headers['cache-control']).toBe('no-store');
  expect(res.body.name).not.toBe('SyntaxError');
});

describe('reposts', () => {
  test('join the first listing with the same source, title words and location', async () => {
    await upload([
      listing({ sourceId: 'first', title: 'Oak table, large', location: 'Austin, TX' }),
      listing({ sourceId: 'repost', title: 'LARGE oak table', location: 'Austin, TX' }),
      listing({ sourceId: 'elsewhere', title: 'Oak table, large', location: 'Dallas, TX' }),
      listing({ sourceId: 'nowhere', title: 'Oak table, large' }),
      auction({ sourceId: 'lot', title: 'Oak table, large', location: 'Austin, TX' }),
    ]);

    const first = await getRow('first');
    expect((await getRow('repost')).repost_group_id).toBe(first.id);
    for (const sourceId of ['first', 'elsewhere', 'nowhere', 'lot']) {
      const row = await getRow(sourceId);
      expect(row.repost_group_id).toBe(row.id);
    }
  });

  test('never group auction lots', async () => {
    await upload([1, 2].map((n) => auction({ sourceId: `lot${n}`, title: 'Office chairs', location: 'Austin, TX' })));
    const [one, two] = [await getRow('lot1'), await getRow('lot2')];
    expect(one.repost_group_id).not.toBe(two.repost_group_id);
  });

  test('of an ignored listing are ignored too', async () => {
    const fields = { title: 'Oak table', location: 'Austin, TX' };
    await upload([listing({ sourceId: 'first', ...fields })]);
    await client.query('UPDATE listings SET ignored_at = now()');
    await upload([listing({ sourceId: 'repost', ...fields })]);
    expect((await getRow('repost')).ignored_at).not.toBeNull();
  });
});

describe('GET /sync/listings', () => {
  const sourceIds = async (query = '') => {
    const { body } = await sync('get', `/listings${query}`).expect(200);
    return body.listings.map(({ sourceId }) => sourceId);
  };

  test('returns open listings and everything with a vote', async () => {
    await upload([
      auction({ sourceId: 'ended', auctionEndsAt: daysAgo(1) }),
      auction({ sourceId: 'ended-voted', auctionEndsAt: daysAgo(1) }),
      auction({ sourceId: 'running' }),
      auction({ sourceId: 'no-end', auctionEndsAt: null }),
      listing({ sourceId: 'ignored' }),
      listing({ sourceId: 'fixed' }),
    ]);
    await client.query("UPDATE listings SET ignored_at = now() WHERE source_id = 'ignored'");
    await upload([listing({ sourceId: 'gone' })], daysAgo(8));
    await upload([auction({ sourceId: 'unseen-running' })], daysAgo(8));
    await addVote('ended-voted');

    expect(await sourceIds()).toEqual(['ended-voted', 'running', 'no-end', 'fixed', 'unseen-running']);
  });

  test('pages by id', async () => {
    await upload(['a', 'b', 'c'].map((sourceId) => listing({ sourceId })));
    expect(await sourceIds('?limit=2')).toEqual(['a', 'b']);
    expect(await sourceIds(`?after=${(await getRow('b')).id}&limit=2`)).toEqual(['c']);
    await sync('get', '/listings?limit=501').expect(400);
    await sync('get', '/listings?after=-1').expect(400);
    await sync('get', '/listings?after=1&after=2').expect(400);
  });
});

test('GET /sync/votes returns every vote in order', async () => {
  await upload([listing({ sourceId: 'a' })]);
  await addVote('a', 'up');
  await addVote('a', 'down', 'too_far');

  const { body: { votes } } = await sync('get', '/votes').expect(200);
  expect(votes).toMatchObject([
    { value: 'up', reason: null, priceCents: 10000, createdAt: expect.any(String) },
    { value: 'down', reason: 'too_far' },
  ]);
  const { body } = await sync('get', `/votes?after=${votes[0].id}`).expect(200);
  expect(body.votes).toEqual([votes[1]]);
});

describe('scores', () => {
  const modelRun = async () => {
    const { body } = await sync('post', '/model-runs').send({ kind: 'claude', voteCount: 3, metrics: { auc: 0.5 } }).expect(200);
    return body.id;
  };

  test('replaces the scores of the listings sent', async () => {
    await upload([listing({ sourceId: 'a' }), listing({ sourceId: 'b' })]);
    const { id } = await getRow('a');
    const first = await modelRun();
    await sync('post', '/scores').send({ modelRunId: first, scores: [{ id, score: 0.4, interestScore: 0.5, offerScore: 0.8 }] }).expect(200);
    const second = await modelRun();
    const { body } = await sync('post', '/scores').send({ modelRunId: second, scores: [{ id, score: 0.25 }, { id: 999999, score: 1 }] }).expect(200);

    expect(body).toEqual({ saved: 1 });
    expect(await getRow('a')).toMatchObject({ score: 0.25, interest_score: null, offer_score: null, model_run_id: second });
    expect(await getRow('b')).toMatchObject({ score: null, model_run_id: null });
  });

  test('refuses an unknown run, bad scores and bad runs', async () => {
    const modelRunId = await modelRun();
    await sync('post', '/scores').send({ modelRunId: 999999, scores: [] }).expect(400);
    await sync('post', '/scores').send({ modelRunId, scores: [{ id: 1, score: 1.5 }] }).expect(400);
    await sync('post', '/scores').send({ modelRunId, scores: [{ score: 1 }] }).expect(400);
    await sync('post', '/scores').send({ modelRunId, scores: Array.from({ length: 501 }, () => ({ id: 1, score: 1 })) }).expect(400);
    await sync('post', '/model-runs').send({ kind: 'other', voteCount: 1, metrics: {} }).expect(400);
    await sync('post', '/model-runs').send({ kind: 'model', voteCount: 1, metrics: [] }).expect(400);
  });
});

describe('PUT /sync/runs/:id', () => {
  const run = { task: 'gsa', source: 'gsa', startedAt: daysAgo(1) };

  test('records the start, then the finish, without losing details', async () => {
    const { body: started } = await sync('put', '/runs/gsa-1').send({ ...run, pages: 1 }).expect(200);
    expect(started.run).toMatchObject({ id: 'gsa-1', task: 'gsa', finishedAt: null, pages: 1, problem: null });

    const finishedAt = new Date().toISOString();
    const { body: finished } = await sync('put', '/runs/gsa-1').send({ ...run, finishedAt, listings: 40, problem: 'slow' }).expect(200);
    expect(finished.run).toEqual({ id: 'gsa-1', ...run, finishedAt, pages: 1, listings: 40, problem: 'slow' });
    expect((await client.query('SELECT 1 FROM collector_runs')).rowCount).toBe(1);
  });

  test.each([
    ['task', { task: 'GSA run' }],
    ['source', { source: 'elsewhere' }],
    ['startedAt', { startedAt: undefined }],
    ['finishedAt before the start', { finishedAt: daysAgo(2) }],
    ['pages', { pages: -1 }],
    ['problem', { problem: 5 }],
  ])('refuses a bad %s', async (_name, fields) => {
    await sync('put', '/runs/gsa-1').send({ ...run, ...fields }).expect(400);
  });

  test('trims old listings without votes when a run finishes', async () => {
    const details = { description: 'Long text', claudeNote: 'Nice' };
    await upload([listing({ sourceId: 'old', location: 'Austin, TX', ...details }), listing({ sourceId: 'old-voted', ...details })], daysAgo(91));
    await upload([listing({ sourceId: 'recent', ...details })], daysAgo(89));
    await addVote('old-voted');

    await sync('put', '/runs/gsa-1').send(run).expect(200);
    expect((await getRow('old')).trimmed_at).toBeNull();
    await sync('put', '/runs/gsa-1').send({ ...run, finishedAt: new Date().toISOString() }).expect(200);

    expect(await getRow('old')).toMatchObject({
      title: null, url: null, description: null, claude_note: null, title_key: expect.stringContaining('item'), price_cents: 10000,
    });
    expect((await getRow('old')).trimmed_at).not.toBeNull();
    expect(await getRow('old-voted')).toMatchObject({ trimmed_at: null, description: 'Long text' });
    expect(await getRow('recent')).toMatchObject({ trimmed_at: null, description: 'Long text' });

    // Without a title and link there's nothing to show, so both are needed again.
    const partial = await upload([{ source: 'shop', sourceId: 'old', priceCents: 5000 }]);
    expect(partial.rejected).toEqual([{ sourceId: 'old', reason: 'url is required' }]);
    await upload([listing({ sourceId: 'old' })]);
    expect(await getRow('old')).toMatchObject({ trimmed_at: null, title: 'Item old' });
  });
});

const {
  app, api, admin, sync, upload, listing, auction, addVote, clearDeals, useDealsEnv, daysAgo, client,
} = require('./helpers');

useDealsEnv();
beforeEach(clearDeals);
afterEach(() => { expect(app.lateErrors).toEqual([]); });
afterAll(async () => { await client.end(); });

async function stats(query = 'days=30&timeZone=UTC') {
  const { status, body } = await admin('get', `/stats?${query}`);
  expect({ status, message: body.message }).toEqual({ status: 200, message: undefined });
  return body;
}
const run = (id, fields) => sync('put', `/runs/${id}`).send({ task: 'gsa', source: 'gsa', ...fields }).expect(200);
const total = (rows) => rows.reduce((sum, { count }) => sum + count, 0);
const totals = (rows) => rows.reduce((sums, { name, count }) => ({ ...sums, [name]: (sums[name] ?? 0) + count }), {});
// The day `days` ago in UTC, at the given time.
const at = (days, time) => `${daysAgo(days).slice(0, 10)}T${time}Z`;

test.each([['/stats?timeZone=UTC'], ['/runs']])('GET %s is only for admins', async (path) => {
  expect((await api().get(`/api/deals${path}`)).body.name).toBe('MissingUserError');
});

test.each(['days=30', 'days=7&timeZone=UTC', 'timeZone=Mars/Olympus', 'timeZone=%2B05:00'])('GET /stats refuses ?%s', async (query) => {
  expect((await admin('get', `/stats?${query}`)).body.name).toBe('InvalidDealsInputError');
});

test('with no data, every list is empty', async () => {
  for (const days of [30, 90, 365]) {
    const body = await stats(`days=${days}&timeZone=America/Chicago`);
    expect(body).toMatchObject({
      unit: days === 30 ? 'day' : 'week',
      tasks: [], runDays: [], newByCategory: [], newBySource: [], newByInterest: [], votesByWeek: [], ignoredByWeek: [],
      votesByCategory: [], votesBySource: [], votesByReason: [], votesByPick: [], accuracy: [],
    });
    // Whole weeks, starting on a Monday and ending today.
    expect(new Date(body.firstDay).getUTCDay()).toBe(1);
    expect(body.days.length).toBeGreaterThanOrEqual(days);
    expect(body.days.length).toBeLessThan(days + 7);
    expect([body.days[0], body.weeks[0]]).toEqual([body.firstDay, body.firstDay]);
    expect(body.days.at(-1)).toBe(body.today);
    expect(body.weeks).toHaveLength(Math.ceil(body.days.length / 7));
  }
});

describe('runs', () => {
  test('each day has one result', async () => {
    await run('worked', { startedAt: at(1, '10:00:00'), finishedAt: at(1, '10:05:00') });
    await run('failed', { startedAt: at(2, '10:00:00'), finishedAt: at(2, '10:05:00'), problem: 'captcha' });
    await run('failed-then-worked', { startedAt: at(2, '11:00:00'), finishedAt: at(2, '11:05:00') });
    await run('unfinished', { startedAt: at(3, '10:00:00') });
    await run('unfinished-first', { startedAt: at(4, '10:00:00') });
    await run('worked-later', { startedAt: at(4, '11:00:00'), finishedAt: at(4, '11:05:00') });
    await run('running', { task: 'gsa-ratings', startedAt: daysAgo(0) });

    const { runDays } = await stats();
    expect(runDays.map(({ task, result }) => [task, result])).toEqual([
      ['gsa', 'worked'], ['gsa', 'unfinished'], ['gsa', 'problem'], ['gsa', 'worked'], ['gsa-ratings', 'running'],
    ]);
    expect(runDays[2].day).toBe(daysAgo(2).slice(0, 10));
  });

  test('a task that stopped running is still listed', async () => {
    await run('recent', { task: 'ratings', startedAt: daysAgo(1), finishedAt: daysAgo(1) });
    await run('stopped', { startedAt: daysAgo(80), finishedAt: daysAgo(80) });
    await run('retired', { task: 'old-site', startedAt: daysAgo(200), finishedAt: daysAgo(200) });
    const month = await stats();
    expect(month.tasks).toEqual(['gsa', 'ratings']);
    expect(month.runDays.map(({ task }) => task)).toEqual(['ratings']);
    expect((await stats('days=365&timeZone=UTC')).tasks).toEqual(['gsa', 'old-site', 'ratings']);
  });

  test("a run just before midnight belongs to that time zone's day", async () => {
    // 05:30 UTC is 23:30 the day before in Chicago in winter, and 00:30 in summer. Bogota is always UTC-5.
    await run('late', { startedAt: at(2, '04:30:00'), finishedAt: at(2, '04:40:00') });
    const [utcDay, bogotaDay] = [daysAgo(2).slice(0, 10), daysAgo(3).slice(0, 10)];
    expect((await stats()).runDays).toEqual([{ task: 'gsa', day: utcDay, result: 'worked' }]);
    expect((await stats('days=30&timeZone=America/Bogota')).runDays).toEqual([{ task: 'gsa', day: bogotaDay, result: 'worked' }]);

    const find = async (query) => (await admin('get', `/runs?${query}`)).body.runs.map(({ id }) => id);
    expect(await find(`day=${bogotaDay}&timeZone=America/Bogota`)).toEqual(['late']);
    expect(await find(`day=${utcDay}&timeZone=America/Bogota`)).toEqual([]);
    expect(await find(`day=${utcDay}&timeZone=UTC&task=gsa`)).toEqual(['late']);
    expect(await find(`day=${utcDay}&timeZone=UTC&task=other`)).toEqual([]);
  });

  test('GET /runs returns the last 50 with their details', async () => {
    await client.query(`
      INSERT INTO collector_runs (id, task, source, started_at, finished_at)
      SELECT 'run-' || n, 'gsa', 'gsa', now() - n * interval '1 day', now() - n * interval '1 day' FROM generate_series(1, 55) n`);
    await run('newest', { startedAt: daysAgo(0), finishedAt: daysAgo(0), pages: 2, listings: 40, problem: 'too few lots' });
    const { runs } = (await admin('get', '/runs')).body;
    expect(runs).toHaveLength(50);
    expect(runs[0]).toEqual({
      id: 'newest', task: 'gsa', source: 'gsa', startedAt: expect.any(String), finishedAt: expect.any(String),
      pages: 2, listings: 40, problem: 'too few lots', result: 'problem',
    });
  });

  test.each(['day=2026-02-30&timeZone=UTC', 'day=today&timeZone=UTC', 'day=2026-12-01', 'task=a&task=b'])('GET /runs refuses ?%s', async (query) => {
    expect((await admin('get', `/runs?${query}`)).body.name).toBe('InvalidDealsInputError');
  });
});

describe('new listings', () => {
  const addInterest = async (name, category) => (await admin('post', '/interests', { name, category, searchTerms: [name] })).body.id;

  test("a listing's own category comes first, then its interest's, then Unsorted", async () => {
    const [tools, home] = [await addInterest('Spades', 'Tools'), await addInterest('Lamps', 'Home')];
    await upload([
      listing({ category: 'Clothing', interestIds: [tools] }),
      listing({ interestIds: [home, tools] }), listing({ interestIds: [home] }),
      listing(), auction({ foundByBrowsing: true }),
    ]);
    const body = await stats();
    expect(totals(body.newByCategory)).toEqual({ Clothing: 1, Tools: 1, Home: 1, Unsorted: 2 });
    expect(totals(body.newBySource)).toEqual({ shop: 4, gsa: 1 });
    // One found by two interests counts for both.
    expect(body.newByInterest).toEqual([{ name: 'Lamps', count: 2 }, { name: 'Spades', count: 2 }, { name: null, count: 1 }]);
    expect(body.newByCategory.every(({ bucket }) => bucket === body.today)).toBe(true);
  });

  test('count once, on the day first seen, even after trimming', async () => {
    await upload([listing({ sourceId: 'a' })], daysAgo(20));
    await upload([{ source: 'shop', sourceId: 'a', priceCents: 1 }], daysAgo(1));
    await upload([listing({ sourceId: 'old' })], daysAgo(200));
    await client.query("UPDATE listings SET trimmed_at = now(), title = NULL, url = NULL");
    expect((await stats()).newBySource).toEqual([{ bucket: daysAgo(20).slice(0, 10), name: 'shop', count: 1 }]);
    const year = await stats('days=365&timeZone=UTC');
    expect(total(year.newBySource)).toBe(2);
    expect(year.newBySource.every(({ bucket }) => year.weeks.includes(bucket))).toBe(true);
  });
});

describe('votes', () => {
  test('the latest one counts, and cleared ones and old ones do not', async () => {
    await upload([
      listing({ sourceId: 'changed', category: 'Tools' }), listing({ sourceId: 'cleared' }), auction({ sourceId: 'liked', category: 'Tools' }),
      listing({ sourceId: 'no-reason' }), listing({ sourceId: 'old' }),
    ]);
    await addVote('changed', 'up');
    await addVote('changed', 'down', 'too_far');
    await addVote('cleared', 'up');
    await addVote('cleared', 'cleared');
    await addVote('liked', 'up');
    await addVote('no-reason', 'down');
    await addVote('old', 'up');
    await client.query("UPDATE votes SET created_at = now() - interval '60 days' WHERE listing_id = (SELECT id FROM listings WHERE source_id = 'old')");

    const body = await stats();
    expect(body.votesByWeek).toEqual([{ name: body.weeks.at(-1), up: 1, down: 2 }]);
    expect(body.votesByCategory).toEqual([{ name: 'Tools', up: 1, down: 1 }, { name: 'Unsorted', up: 0, down: 1 }]);
    expect(body.votesBySource).toEqual([{ name: 'shop', up: 0, down: 2 }, { name: 'gsa', up: 1, down: 0 }]);
    expect(body.votesByReason).toEqual(expect.arrayContaining([
      { name: 'too_far', up: 0, down: 1 }, { name: null, up: 1, down: 1 },
    ]));
  });

  test('ignoring reposts counts once', async () => {
    const same = { title: 'Oak table', location: 'Austin, TX' };
    await upload([listing(same), listing(same), listing()]);
    const { rows: [{ id }] } = await client.query("SELECT id FROM listings WHERE title = 'Oak table' LIMIT 1");
    await admin('put', `/listings/${id}/ignored`, { ignored: true });
    const body = await stats();
    expect(body.ignoredByWeek).toEqual([{ week: body.weeks.at(-1), count: 1 }]);
  });

  test('count for the way the listing was picked when last shown', async () => {
    await upload([listing({ sourceId: 'a' }), listing({ sourceId: 'b' }), listing({ sourceId: 'unshown' })]);
    const { rows: [{ first, second }] } = await client.query(`
      WITH made AS (INSERT INTO reports (created_at) VALUES (now() - interval '2 hours'), (now() - interval '1 hour') RETURNING id)
      SELECT min(id) AS first, max(id) AS second FROM made`);
    const show = (report, sourceId, pickedAs) => client.query(
      `INSERT INTO impressions (report_id, listing_id, repost_group_id, position, picked_as)
       SELECT $1, id, repost_group_id, 1, $3 FROM listings WHERE source_id = $2`, [report, sourceId, pickedAs]
    );
    await show(first, 'a', 'random');
    await show(second, 'a', 'top');
    await show(first, 'b', 'top');
    await addVote('a', 'up');
    await addVote('b', 'down');
    await addVote('unshown', 'up');
    const body = await stats();
    expect(body.votesByPick).toEqual([{ week: body.weeks.at(-1), pickedAs: 'top', up: 1, votes: 2 }]);
  });
});

test("accuracy uses the day's last comparison", async () => {
  const save = (metrics) => sync('post', '/model-runs').send({ kind: 'claude', voteCount: 80, metrics }).expect(200);
  await save({ claudeAuc: 0.6, modelAuc: 0.5 });
  await save({ claudeAuc: 0.61, modelAuc: 0.66 });
  await save({ claudeAuc: 'n/a' });
  const body = await stats();
  expect(body.accuracy).toEqual([{ day: body.today, claude: 0.61, model: 0.66 }]);
});

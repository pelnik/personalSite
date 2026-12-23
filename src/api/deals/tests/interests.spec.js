const {
  app, api, auth, login, admin, sync, upload, listing, auction, getRow, addVote, clearDeals, useDealsEnv,
  daysAgo, daysAhead, client, SYNC_TOKEN,
} = require('./helpers');
const { cleanSize } = require('../lib/sizes');

useDealsEnv();
beforeEach(clearDeals);
afterEach(() => { expect(app.lateErrors).toEqual([]); });
afterAll(async () => { await client.end(); });

const interest = (fields = {}) => ({
  name: 'Garden tools', category: 'Tools', searchTerms: ['garden spade', 'pruning shears'], sources: ['shop'], ...fields,
});

async function add(fields) {
  const { status, body } = await admin('post', '/interests', interest(fields));
  expect({ status, body }).toEqual({ status: 200, body: { id: expect.any(Number) } });
  return body.id;
}
const list = async () => (await admin('get', '/interests')).body.interests;

test.each([
  ['Medium', 'M'], ['med', 'M'], ['l', 'L'], [' Large ', 'L'], ['Small', 'S'],
  ['X-Large', 'XL'], ['Extra Large', 'XL'], ['XL', 'XL'], ['2XL', 'XXL'], ['2x', 'XXL'], ['XX-Large', 'XXL'], ['3 XL', 'XXXL'],
  ['Extra Small', 'XS'], ['2XS', 'XXS'],
  ['m/l', 'M/L'], ['Medium / Large', 'M/L'],
  ['32x30', '32X30'], ['10.5', '10.5'], ['2', '2'], ['One size', 'ONE SIZE'],
  ['  ', undefined], ['/', undefined], [12, undefined],
])('the size %j is stored as %j', (size, expected) => {
  expect(cleanSize(size)).toBe(expected);
});

describe('access', () => {
  test.each([['get', '/interests'], ['post', '/interests'], ['put', '/interests/1'], ['delete', '/interests/1']])(
    '%s %s is only for admins', async (method, path) => {
      const visitor = auth(await login('albert', 'bertie99'));
      expect((await api()[method](`/api/deals${path}`)).body.name).toBe('MissingUserError');
      expect((await api()[method](`/api/deals${path}`).set(visitor)).body.name).toBe('MissingAdminUserError');
      expect((await api()[method](`/api/deals${path}`).set(auth(SYNC_TOKEN))).status).toBe(400);
    }
  );

  test.each([['get', '/interests'], ['post', '/searches']])('%s /sync%s refuses a site login', async (method, path) => {
    const visitor = auth(await login('deals-admin', 'dealspass1'));
    await api()[method](`/api/deals/sync${path}`).set(visitor).expect(401);
  });
});

describe('adding and editing', () => {
  test('saves every field, tidied up', async () => {
    const id = await add({
      name: '  Garden   tools ', searchTerms: [' garden spade ', '', 'garden spade', 'pruning shears'],
      sourceCategories: { shop: ' Yard ' }, maxPriceCents: 5000, maxDistanceMiles: 30,
      sizes: ['Medium', 'M/L', '2XL'], department: 'mens', priority: 'high',
    });
    expect((await admin('get', '/interests')).body).toEqual({
      categories: expect.arrayContaining(['Tools', 'Other']),
      interests: [{
        id, name: 'Garden tools', category: 'Tools', searchTerms: ['garden spade', 'pruning shears'], sources: ['shop'],
        sourceCategories: { shop: 'Yard' }, maxPriceCents: 5000, maxDistanceMiles: 30, sizes: ['M', 'L', 'XXL'],
        department: 'mens', priority: 'high', lastSearched: {}, found: 0, shown: 0, liked: 0,
      }],
    });
  });

  test('editing replaces every field but keeps when it was last searched', async () => {
    const id = await add({ sizes: ['M'], maxPriceCents: 5000, priority: 'high' });
    const searchedAt = daysAgo(1);
    await sync('post', '/searches').send({ source: 'shop', searchedAt, interestIds: [id] }).expect(200);
    await admin('put', `/interests/${id}`, interest({ name: 'Hand tools', priority: 'paused' }));
    expect(await list()).toEqual([expect.objectContaining({
      id, name: 'Hand tools', sizes: [], maxPriceCents: null, priority: 'paused', lastSearched: { shop: searchedAt },
    })]);
  });

  test('lists high priority first and paused last', async () => {
    await add({ name: 'b' });
    await add({ name: 'c', priority: 'paused' });
    await add({ name: 'd', priority: 'high' });
    await add({ name: 'A' });
    expect((await list()).map(({ name }) => name)).toEqual(['d', 'A', 'b', 'c']);
  });

  test.each([
    ['no name', { name: ' ' }],
    ['a long name', { name: 'x'.repeat(81) }],
    ['a name already used, whatever its case', { name: 'TAKEN' }],
    ['no category', { category: undefined }],
    ['an unknown category', { category: 'Spades' }],
    ['no searches', { searchTerms: [] }],
    ['blank searches', { searchTerms: ['', '  '] }],
    ['11 searches', { searchTerms: Array.from({ length: 11 }, (_, index) => `search ${index}`) }],
    ['searches as text', { searchTerms: 'garden spade' }],
    ['an unknown site', { sources: ['elsewhere'] }],
    ['a category for a site not chosen', { sources: [], sourceCategories: { shop: 'Yard' } }],
    ['a negative price', { maxPriceCents: -1 }],
    ['a price as text', { maxPriceCents: '50' }],
    ['part of a mile', { maxDistanceMiles: 1.5 }],
    ['an unknown department', { department: 'pets' }],
    ['an unknown priority', { priority: 'urgent' }],
  ])('refuses %s', async (_name, fields) => {
    await add({ name: 'Taken' });
    const res = await admin('post', '/interests', interest(fields));
    expect(res.status).toBe(400);
    expect(res.body.name).toBe('InvalidDealsInputError');
    expect(await list()).toHaveLength(1);
  });

  test('answers for an interest that no longer exists', async () => {
    expect((await admin('put', '/interests/999', interest())).body.name).toBe('InterestNotFoundError');
    expect((await admin('delete', '/interests/999')).body.name).toBe('InterestNotFoundError');
  });
});

test('deleting an interest keeps its listings and votes', async () => {
  const id = await add();
  await upload([listing({ sourceId: 'a', interestIds: [id] })]);
  await addVote('a', 'up');
  await admin('delete', `/interests/${id}`);
  expect(await list()).toEqual([]);
  expect((await admin('get', '/listings?status=up')).body.listings.map(({ sourceId }) => sourceId)).toEqual(['a']);
  expect((await client.query('SELECT 1 FROM listing_interests')).rowCount).toBe(0);
});

test('counts listings found by two interests, shown and liked', async () => {
  const one = await add({ name: 'One' });
  const two = await add({ name: 'Two' });
  await upload([listing({ sourceId: 'both', interestIds: [one, two] }), listing({ sourceId: 'one', interestIds: [one] })]);
  await admin('post', '/reports', {});
  await upload([{ source: 'shop', sourceId: 'one', priceCents: 1000 }]);
  await admin('post', '/reports', {});
  await upload([listing({ sourceId: 'unseen', interestIds: [two] })]);
  await addVote('both', 'down');
  await addVote('both', 'up');
  await addVote('one', 'up');
  await addVote('one', 'cleared');
  const counts = (await list()).map(({ name, found, shown, liked }) => [name, found, shown, liked]);
  expect(counts).toEqual([['One', 2, 2, 1], ['Two', 2, 1, 1]]);
});

describe('syncing', () => {
  test('GET /sync/interests leaves out paused ones', async () => {
    const id = await add({ name: 'On' });
    await add({ name: 'Off', priority: 'paused' });
    const { body } = await sync('get', '/interests').expect(200);
    expect(body.interests).toEqual([expect.objectContaining({ id, name: 'On', searchTerms: ['garden spade', 'pruning shears'] })]);
  });

  test('POST /sync/searches keeps the latest time for each source', async () => {
    const id = await add();
    const send = async (source, searchedAt) => (await sync('post', '/searches').send({ source, searchedAt, interestIds: [id, 999] }).expect(200)).body;
    const [older, newer] = [daysAgo(2), daysAgo(1)];
    expect(await send('shop', newer)).toEqual({ updated: 1 });
    expect(await send('shop', older)).toEqual({ updated: 0 });
    await send('gsa', older);
    expect((await list())[0].lastSearched).toEqual({ shop: newer, gsa: older });
  });

  test.each([
    { source: 'elsewhere' }, { searchedAt: 'yesterday' }, { searchedAt: daysAhead(1) }, { interestIds: 'all' }, { interestIds: [0] },
  ])('POST /sync/searches refuses %j', async (fields) => {
    const body = { source: 'shop', searchedAt: daysAgo(0), interestIds: [1], ...fields };
    expect((await sync('post', '/searches').send(body).expect(400)).body.name).toBe('InvalidDealsInputError');
  });

  test('uploads add links, skip deleted interests and never unset browsing', async () => {
    const one = await add({ name: 'One' });
    const two = await add({ name: 'Two' });
    await upload([listing({ sourceId: 'a', size: 'medium', department: 'mens', interestIds: [one, 999], foundByBrowsing: true })], daysAgo(2));
    await upload([{ source: 'shop', sourceId: 'a', interestIds: [one, two], foundByBrowsing: false }], daysAgo(1));
    await upload([{ source: 'shop', sourceId: 'a' }]);
    const row = await getRow('a');
    expect(row).toMatchObject({ size: 'M', department: 'mens', found_by_browsing: true });
    const { rows } = await client.query('SELECT interest_id FROM listing_interests ORDER BY interest_id');
    expect(rows.map(({ interest_id }) => interest_id)).toEqual([one, two]);
    expect((await sync('get', '/listings')).body.listings[0].interestIds).toEqual([one, two]);
  });

  test.each([
    ['category', { category: 'Spades' }],
    ['department', { department: 'pets' }],
    ['interestIds', { interestIds: [1.5] }],
    ['foundByBrowsing', { foundByBrowsing: 'yes' }],
  ])('uploads with a bad %s are rejected', async (name, fields) => {
    expect((await upload([listing(fields)])).rejected).toEqual([expect.objectContaining({ reason: `invalid ${name}` })]);
  });
});

describe('the size rule', () => {
  const shown = async () => {
    const { body } = await admin('post', '/reports', {});
    return (body.report?.listings ?? []).map(({ sourceId }) => sourceId).sort();
  };

  test('leaves out a size or department known not to fit', async () => {
    const mens = await add({ name: 'Coats', sizes: ['Large'], department: 'mens' });
    const any = await add({ name: 'Any size' });
    const found = (sourceId, fields) => listing({ sourceId, interestIds: [mens], ...fields });
    await upload([
      found('right', { size: 'L', department: 'mens' }),
      found('wrong-size', { size: 'M', department: 'mens' }),
      found('wrong-department', { size: 'L', department: 'womens' }),
      found('unknown', {}),
      found('unknown-size', { department: 'mens' }),
      found('covers-two', { size: 'M/L' }),
      found('browsed', { size: 'S', foundByBrowsing: true }),
      found('other-interest', { size: 'S', interestIds: [mens, any] }),
      found('no-interest', { size: 'S', interestIds: [] }),
      auction({ sourceId: 'auction' }),
    ]);
    expect(await shown()).toEqual([
      'auction', 'browsed', 'covers-two', 'no-interest', 'other-interest', 'right', 'unknown', 'unknown-size',
    ]);
  });

  test("a cheaper repost in the wrong size doesn't hide the right one", async () => {
    const id = await add({ sizes: ['L'] });
    const same = { title: 'Wool coat', location: 'Austin, TX', interestIds: [id] };
    await upload([
      listing({ sourceId: 'medium', ...same, size: 'M', priceCents: 1000 }),
      listing({ sourceId: 'large', ...same, size: 'L', priceCents: 2000 }),
    ]);
    expect(await shown()).toEqual(['large']);
  });
});

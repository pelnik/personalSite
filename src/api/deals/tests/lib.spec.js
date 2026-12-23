const { cleanListing } = require('../lib/listing');
const { cleanUrl, getSources } = require('../lib/sources');
const { titleKey } = require('../lib/titleKey');
const { listing, useDealsEnv, client } = require('./helpers');

useDealsEnv();
afterAll(async () => { await client.end(); });

describe('titleKey', () => {
  test.each([
    ['ignores case, punctuation and word order', 'Blue Chair, large!', 'LARGE blue chair'],
    ['ignores accents and apostrophes', 'Café Men’s Coat', "cafe men's coat"],
  ])('%s', (_name, a, b) => {
    expect(titleKey(a)).toBe(titleKey(b));
  });

  test('keeps different words and numbers apart', () => {
    expect(titleKey('Chair 1')).not.toBe(titleKey('Chair 2'));
    expect(titleKey('!!!')).toBe('');
  });
});

describe('links', () => {
  const host = 'www.gsaauctions.gov';

  test('accepts https on the exact host', () => {
    expect(cleanUrl('https://www.gsaauctions.gov/auctions/preview/1', host)).toBe('https://www.gsaauctions.gov/auctions/preview/1');
  });

  test.each([
    'http://www.gsaauctions.gov/1',
    'javascript:alert(1)',
    'https://example.com/1',
    'https://gsaauctions.gov/1',
    'https://www.gsaauctions.gov.example.com/1',
    'https://www.gsaauctions.gov@example.com/1',
    'https://user:pass@www.gsaauctions.gov/1',
    'https://www.gsaauctions.gov:8443/1',
    `https://www.gsaauctions.gov/${'x'.repeat(2000)}`,
    '/auctions/preview/1',
    '',
    42,
  ])('refuses %s', (url) => {
    expect(cleanUrl(url, host)).toBeNull();
  });
});

describe('DEALS_SOURCES', () => {
  test('lists each source and its host', () => {
    process.env.DEALS_SOURCES = ' gsa=www.gsaauctions.gov , shop=shop.example.com,';
    expect([...getSources()]).toEqual([['gsa', 'www.gsaauctions.gov'], ['shop', 'shop.example.com']]);
  });

  test('has no sources when unset', () => {
    delete process.env.DEALS_SOURCES;
    expect(getSources().size).toBe(0);
  });

  test('says so when malformed', () => {
    process.env.DEALS_SOURCES = 'https://www.gsaauctions.gov';
    expect(() => getSources()).toThrow(expect.objectContaining({ name: 'DealsConfigError' }));
  });
});

describe('cleanListing', () => {
  const check = (fields) => cleanListing(listing({ sourceId: 'a1', ...fields }), getSources());

  test('tidies and cuts text', () => {
    const { values } = check({ title: `  Two\n words\u0000 ${'😀'.repeat(400)}`, description: 'd'.repeat(5000), claudeNote: '' });
    expect(values.title.startsWith('Two words 😀')).toBe(true);
    expect([...values.title]).toHaveLength(300);
    expect(values.title.isWellFormed()).toBe(true);
    expect(values.description).toHaveLength(4000);
    expect(values.claude_note).toBeNull();
  });

  test('returns only the columns that were sent', () => {
    expect(cleanListing({ source: 'shop', sourceId: 'a1', valueCents: 500, condition: null }, getSources())).toEqual({
      source: 'shop', sourceId: 'a1', values: { value_cents: 500, condition: null }, interestIds: [],
    });
  });

  test.each([
    ['invalid sourceId', { sourceId: 7 }],
    ['invalid sourceId', { sourceId: 'a b' }],
    ['unknown source', { source: 'gsa ' }],
    ['invalid title', { title: null }],
    ['invalid title', { title: ' \n ' }],
    ['invalid priceType', { priceType: 'free' }],
    ['invalid priceCents', { priceCents: -1 }],
    ['invalid priceCents', { priceCents: 10.5 }],
    ['invalid priceCents', { priceCents: '100' }],
    ['invalid claudeRating', { claudeRating: 6 }],
    ['invalid condition', { condition: 'mint' }],
    ['invalid auctionEndsAt', { auctionEndsAt: '2026-12-15' }],
    ['unknown field __proto__x', { __proto__x: 1 }],
    ['unknown field constructor', { constructor: 'x' }],
  ])('refuses %s', (reason, fields) => {
    expect(check(fields)).toMatchObject({ reason });
  });

  test.each([null, 'text', [], 3])('refuses %j', (value) => {
    expect(cleanListing(value, getSources())).toEqual({ sourceId: null, reason: 'not an object' });
  });
});

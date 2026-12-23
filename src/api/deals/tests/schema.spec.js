const { createPool } = require('../../createPool');
const { client, createDealsTables } = require('../db');
const migrations = require('../db/migrations');

const schemas = ['deals_fresh', 'deals_migrated'];

function poolFor(schema) {
  const url = new URL(process.env.DEALS_DATABASE_URL);
  url.searchParams.set('options', `-c search_path=${schema}`);
  return createPool(schema, url.toString());
}

async function describeSchema(schema) {
  const { rows: columns } = await client.query(
    `SELECT table_name, column_name, data_type, is_nullable, replace(column_default, $1 || '.', '') AS column_default
     FROM information_schema.columns WHERE table_schema = $1 ORDER BY table_name, column_name`,
    [schema]
  );
  const { rows: indexes } = await client.query(
    "SELECT replace(indexdef, $1 || '.', '') AS definition FROM pg_indexes WHERE schemaname = $1 ORDER BY 1",
    [schema]
  );
  const { rows: constraints } = await client.query(
    `SELECT conrelid::regclass::text AS table_name, conname, pg_get_constraintdef(oid) AS definition
     FROM pg_constraint WHERE connamespace = $1::regnamespace ORDER BY conname`,
    [schema]
  );
  return JSON.parse(JSON.stringify({ columns, indexes, constraints }).replaceAll(`${schema}.`, ''));
}

afterAll(async () => {
  await client.query(`DROP SCHEMA IF EXISTS ${schemas.join(', ')} CASCADE`);
  await client.end();
});

test('the migrations build the same tables as schema.js', async () => {
  const pools = schemas.map(poolFor);
  try {
    for (const schema of schemas) {
      await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await client.query(`CREATE SCHEMA ${schema}`);
    }
    const [fresh, migrated] = pools;
    await createDealsTables(fresh);
    for (const { up } of migrations) await up(migrated);

    const expected = await describeSchema('deals_fresh');
    expect(expected.columns.length).toBeGreaterThan(50);
    expect(await describeSchema('deals_migrated')).toEqual(expected);
  } finally {
    await Promise.all(pools.map((pool) => pool.end()));
  }
});

test('002-interests keeps existing listings', async () => {
  const [, migrated] = schemas;
  await client.query(`DROP SCHEMA IF EXISTS ${migrated} CASCADE`);
  await client.query(`CREATE SCHEMA ${migrated}`);
  const pool = poolFor(migrated);
  try {
    await migrations[0].up(pool);
    await pool.query(`
      INSERT INTO listings (source, source_id, title, title_key, price_type, first_seen_at, last_seen_at, repost_group_id)
      VALUES ('gsa', '1', 'Desk', 'desk', 'bid', now(), now(), 1)`);
    await pool.query("INSERT INTO votes (listing_id, value) VALUES (1, 'up')");
    await migrations[1].up(pool);
    const { rows } = await pool.query(`
      SELECT title, size, department, found_by_browsing, value FROM listings JOIN votes ON listing_id = listings.id`);
    expect(rows).toEqual([{ title: 'Desk', size: null, department: null, found_by_browsing: false, value: 'up' }]);
  } finally {
    await pool.end();
  }
});

test('creating the tables again keeps the votes', async () => {
  const { rows: [{ id }] } = await client.query(`
    INSERT INTO listings (id, source, source_id, title_key, price_type, first_seen_at, last_seen_at, repost_group_id)
    VALUES (999999, 'gsa', 'schema-test', '', 'bid', now(), now(), 999999) RETURNING id`);
  try {
    await client.query("INSERT INTO votes (listing_id, value) VALUES ($1, 'up')", [id]);
    await createDealsTables();
    const { rows } = await client.query('SELECT value FROM votes WHERE listing_id = $1', [id]);
    expect(rows).toEqual([{ value: 'up' }]);
  } finally {
    await client.query('DELETE FROM listings WHERE id = $1', [id]);
  }
});

const { client, createCwTables } = require('../db');

afterAll(async () => { await client.end(); });

test('createCwTables adds the default start delay to an existing profile', async () => {
  const id = -1;
  try {
    await client.query('ALTER TABLE cw_profiles DROP COLUMN start_delay');
    await client.query('INSERT INTO cw_profiles (id) VALUES ($1)', [id]);

    await createCwTables();

    const { rows: [profile] } = await client.query('SELECT start_delay FROM cw_profiles WHERE id = $1', [id]);
    expect(profile.start_delay).toBe(2);
  } finally {
    await createCwTables();
    await client.query('DELETE FROM cw_profiles WHERE id = $1', [id]);
  }
});

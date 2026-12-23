const { authenticateAccount } = require('../../../auth');
const client = require('../../db/client');
const [baseline, sharedAccounts] = require('../../db/migrations');

it('replaces legacy users and routines with demo data linked to shared accounts', async () => {
  // The migration rebuilds the demo data with the seed's functions, which log.
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const db = await client.connect();
  try {
    await db.query('BEGIN');
    // In its own schema: dropping the shared tables would lock them, which
    // can deadlock with other files' queries when files run in parallel.
    await db.query('CREATE SCHEMA legacy_fitness; SET LOCAL search_path TO legacy_fitness');
    await baseline.up(db);
    const { rows: [legacyUser] } = await db.query(
      'INSERT INTO users (username, password) VALUES ($1, $2) RETURNING id',
      ['legacy', 'legacy-password'],
    );
    await db.query('INSERT INTO routines ("creatorId", name, goal) VALUES ($1, $2, $3)', [
      legacyUser.id, 'Legacy routine', 'Legacy goal',
    ]);

    await sharedAccounts.up(db);

    const { rows: profiles, fields: profileColumns } = await db.query('SELECT * FROM users ORDER BY username');
    expect(profiles.map(({ username }) => username)).toEqual(['albert', 'glamgal', 'sandra']);
    expect(profileColumns.map(({ name }) => name)).toEqual(['id', 'username']);
    const { rows: routines } = await db.query(
      'SELECT name, username FROM routines JOIN users ON "creatorId" = users.id ORDER BY routines.id',
    );
    expect(routines).toEqual([
      { name: 'Bicep Day', username: 'sandra' },
      { name: 'Chest Day', username: 'albert' },
      { name: 'Leg Day', username: 'albert' },
      { name: 'Cardio Day', username: 'sandra' },
    ]);
    const { rows: entries } = await db.query('SELECT id FROM routine_activities');
    expect(entries).toHaveLength(9);
    const account = await authenticateAccount({ username: 'albert', password: 'bertie99' });
    expect(account.id).toBe(profiles[0].id);
  } finally {
    await db.query('ROLLBACK');
    db.release();
    log.mockRestore();
  }
});

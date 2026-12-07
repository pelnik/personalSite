const { randomUUID } = require('node:crypto');
const {
  client, SEED_ACCOUNTS, seedAccounts, findOrCreateDemoAccounts, authenticateAccount,
} = require('../db');

describe('findOrCreateDemoAccounts', () => {
  it('preserves the existing account IDs and passwords', async () => {
    const accounts = await seedAccounts();

    expect(await findOrCreateDemoAccounts()).toEqual(accounts);
    for (const credentials of SEED_ACCOUNTS) {
      expect(await authenticateAccount(credentials)).toEqual({ ...accounts[credentials.username], tokenVersion: 0 });
    }
  });

  it('creates a missing account without giving it the fixture password', async () => {
    // The API test runner uses --runInBand because other projects share this account.
    const { username, password } = SEED_ACCOUNTS.find((account) => account.username === 'glamgal');
    const temporaryUsername = `test-${randomUUID()}`;
    const { rows: [original] } = await client.query(
      'UPDATE accounts SET username = $1 WHERE username = $2 RETURNING id',
      [temporaryUsername, username],
    );
    try {
      const accounts = await findOrCreateDemoAccounts();
      expect(accounts[username]).toMatchObject({ username, isAdmin: false });
      expect(accounts[username].id).not.toBe(original.id);
      expect(await authenticateAccount({ username, password })).toBeUndefined();
    } finally {
      await client.query('DELETE FROM accounts WHERE username = $1', [username]);
      await client.query('UPDATE accounts SET username = $1 WHERE id = $2', [username, original.id]);
    }
  });
});

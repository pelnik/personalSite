const { getAccountByUsername } = require('../../../auth');
const { getUserById } = require('../../db');

describe('getUserById(userId)', () => {
  it('returns the profile for the shared account ID', async () => {
    const account = await getAccountByUsername('sandra');

    expect(await getUserById(account.id)).toEqual({ id: account.id, username: account.username });
  });
});

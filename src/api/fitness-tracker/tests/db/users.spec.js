// A fitness user is a profile keyed by the shared account id (#90).
const { createAccount } = require('../../../auth');
const { createUser, getUserById, ensureProfile } = require('../../db');
const { unique } = require('../helpers');

async function newAccount() {
  return createAccount({ username: unique('user'), password: 'password123' });
}

describe('createUser({ id, username })', () => {
  it('creates the profile and returns { id, username }', async () => {
    const account = await newAccount();

    expect(await createUser(account)).toEqual({ id: account.id, username: account.username });
  });

  it('returns undefined for an existing id and keeps the stored username', async () => {
    const account = await newAccount();
    await createUser(account);

    expect(await createUser({ id: account.id, username: unique('other') })).toBeUndefined();
    expect(await getUserById(account.id)).toEqual({ id: account.id, username: account.username });
  });
});

describe('getUserById(userId)', () => {
  it('returns { id, username }', async () => {
    const account = await newAccount();
    await createUser(account);

    expect(await getUserById(account.id)).toEqual({ id: account.id, username: account.username });
  });

  it('returns undefined for an unknown id', async () => {
    expect(await getUserById(999999)).toBeUndefined();
  });
});

describe('ensureProfile(account)', () => {
  it('creates the profile on the first call and returns the same one after', async () => {
    const account = await newAccount();
    const expected = { id: account.id, username: account.username };

    expect(await ensureProfile(account)).toEqual(expected);
    expect(await ensureProfile(account)).toEqual(expected);
  });
});

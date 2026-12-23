const { randomUUID } = require('node:crypto');
const { api, auth } = require('./helpers');
const { createAccount, setAdmin } = require('../db');

let admin;
let albert;
let adminToken;
let albertToken;

beforeAll(async () => {
  const username = `admin-${randomUUID()}`;
  const password = 'adminpass1';
  await createAccount({ username, password });
  admin = await setAdmin(username, true);
  const adminLogin = await api().post('/api/auth/login').send({ username, password }).expect(200);
  adminToken = adminLogin.body.token;
  const login = await api().post('/api/auth/login').send({ username: 'albert', password: 'bertie99' }).expect(200);
  albert = login.body.account;
  albertToken = login.body.token;
});

test.each([
  ['get', '/api/admin/accounts'],
  ['post', '/api/admin/accounts/1/reset-link'],
  ['post', '/api/admin/accounts/1/sign-out'],
])('%s %s requires an admin and prevents caching', async (method, path) => {
  const loggedOut = await api()[method](path).expect(400).expect('Cache-Control', 'no-store');
  expect(loggedOut.body.name).toBe('MissingUserError');
  const nonAdmin = await api()[method](path).set(auth(albertToken)).expect(400).expect('Cache-Control', 'no-store');
  expect(nonAdmin.body.name).toBe('MissingAdminUserError');
});

test('the old GitHub webhook path falls through for an authenticated admin', async () => {
  const { body } = await api().post('/api/admin/github').set(auth(adminToken)).send({}).expect(200);
  expect(body.name).toBe('InvalidAPIPath');
});

test('lists public accounts and their creation dates', async () => {
  const { body } = await api().get('/api/admin/accounts').set(auth(adminToken)).expect(200).expect('Cache-Control', 'no-store');
  expect(body.accounts).toContainEqual({ ...albert, createdAt: expect.any(String) });
  for (const account of body.accounts) {
    expect(Object.keys(account).sort()).toEqual(['createdAt', 'id', 'isAdmin', 'username']);
  }
});

test('issues a usable 24-hour reset link and logs the action without the token', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const { body } = await api().post(`/api/admin/accounts/${albert.id}/reset-link`).set(auth(adminToken))
      .expect(200).expect('Cache-Control', 'no-store');
    expect(body).toEqual({ username: albert.username, token: expect.any(String), expiresAt: expect.any(String) });
    expect(Math.abs(Date.parse(body.expiresAt) - Date.now() - 86400000)).toBeLessThan(60000);
    await api().post('/api/auth/reset/check').send({ token: body.token }).expect(200);
    expect(log).toHaveBeenCalledTimes(1);
    const [[line]] = log.mock.calls;
    expect(JSON.parse(line)).toMatchObject({ type: 'admin', action: 'reset-link', adminId: admin.id, accountId: albert.id });
    expect(line).not.toContain(body.token);
  } finally {
    log.mockRestore();
  }
});

test.each(['reset-link', 'sign-out'])('validates the account id for %s', async (action) => {
  const invalid = await api().post(`/api/admin/accounts/abc/${action}`).set(auth(adminToken)).expect(400);
  expect(invalid.body.name).toBe('InvalidAccountIdError');
  const missing = await api().post(`/api/admin/accounts/999999999/${action}`).set(auth(adminToken)).expect(400);
  expect(missing.body.name).toBe('AccountNotFoundError');
});

test('signs the target out everywhere while preserving the admin session', async () => {
  const { body: target } = await api().post('/api/auth/register')
    .send({ username: `sign-out-${randomUUID()}`, password: 'targetpass1' }).expect(200);
  const { body } = await api().post(`/api/admin/accounts/${target.account.id}/sign-out`).set(auth(adminToken))
    .expect(200).expect('Cache-Control', 'no-store');
  expect(body).toEqual({ account: target.account });
  const revoked = await api().get('/api/auth/me').set(auth(target.token)).expect(400);
  expect(revoked.body.name).toBe('TokenRevokedError');
  await api().get('/api/auth/me').set(auth(adminToken)).expect(200);
});

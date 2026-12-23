const { randomUUID } = require('node:crypto');
const { api, auth } = require('./helpers');
const app = require('../../../../tests/support/apiApp');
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

describe('GET /api/admin/diagnostics', () => {
  const path = '/api/admin/diagnostics';

  afterEach(() => {
    expect(app.lateErrors).toEqual([]);
  });

  test('requires an admin', async () => {
    const loggedOut = await api().get(path).expect(400).expect('Cache-Control', 'no-store');
    expect(loggedOut.body.name).toBe('MissingUserError');
    const nonAdmin = await api().get(path).set(auth(albertToken)).expect(400).expect('Cache-Control', 'no-store');
    expect(nonAdmin.body.name).toBe('MissingAdminUserError');
  });

  test('returns server details and only reports whether environment variables are set', async () => {
    const { body, text } = await api().get(path).set(auth(adminToken)).expect(200).expect('Cache-Control', 'no-store');
    expect(body).toEqual({
      hostname: expect.any(String),
      networkAddresses: expect.any(Array),
      pm2: null,
      nodeEnv: 'test',
      env: {
        AUTH_DATABASE_URL: expect.any(Boolean),
        CW_DATABASE_URL: expect.any(Boolean),
        DEALS_DATABASE_URL: expect.any(Boolean),
        FITNESS_DATABASE_URL: expect.any(Boolean),
        DATABASE_URL: expect.any(Boolean),
        SCENTS_DATABASE_URL: expect.any(Boolean),
        JWT_SECRET: true,
        STRIPE_KEY: expect.any(Boolean),
        ADMIN_TOKEN: expect.any(Boolean),
        DEALS_SYNC_TOKEN: expect.any(Boolean),
        DEALS_SOURCES: expect.any(Boolean),
        ACME_WEBROOT: expect.any(Boolean),
      },
      databasePools: expect.objectContaining({
        auth: { total: expect.any(Number), idle: expect.any(Number), waiting: expect.any(Number) },
      }),
      activeResources: expect.any(Number),
      postgresVersions: expect.objectContaining({ auth: expect.any(String) }),
    });
    expect(text).not.toContain(process.env.JWT_SECRET);
  });

  test('reports PM2 metadata when present', async () => {
    const original = { pm_id: process.env.pm_id, restart_time: process.env.restart_time };
    try {
      delete process.env.pm_id;
      const local = await api().get(path).set(auth(adminToken)).expect(200);
      expect(local.body.pm2).toBeNull();

      process.env.pm_id = '0';
      process.env.restart_time = '2';
      const managed = await api().get(path).set(auth(adminToken)).expect(200);
      expect(managed.body.pm2).toEqual({ id: 0, restarts: 2 });
    } finally {
      for (const [name, value] of Object.entries(original)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });
});

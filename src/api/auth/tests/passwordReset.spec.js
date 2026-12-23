const { randomUUID } = require('node:crypto');
const { api, auth } = require('./helpers');
const { client, createPasswordReset, hashResetToken } = require('../db');

describe('password reset links', () => {
  const password = 'newpassword123';
  let account;
  let previousToken;
  let token;

  beforeEach(async () => {
    const { body } = await api().post('/api/auth/register')
      .send({ username: `reset-${randomUUID()}`, password: 'password123' }).expect(200);
    account = body.account;
    previousToken = body.token;
    ({ token } = await createPasswordReset({ accountId: account.id, createdBy: account.id }));
  });

  const check = (token) => api().post('/api/auth/reset/check').send({ token });
  const reset = (token, replacement = password) => api().post('/api/auth/reset').send({ token, password: replacement });

  test('a valid link identifies the account', async () => {
    const { body } = await check(token).expect(200);
    expect(body).toEqual({ username: account.username });
  });

  test('resets the password, revokes earlier sessions and consumes the link', async () => {
    const { body } = await reset(token).expect(200);
    expect(body).toEqual({ account, token: expect.any(String) });
    await api().get('/api/auth/me').set(auth(body.token)).expect(200);
    await api().post('/api/auth/login').send({ username: account.username, password }).expect(200);
    const oldSession = await api().get('/api/auth/me').set(auth(previousToken)).expect(400);
    expect(oldSession.body.name).toBe('TokenRevokedError');
    expect((await reset(token).expect(400)).body.name).toBe('InvalidResetLinkError');
    expect((await check(token).expect(400)).body.name).toBe('InvalidResetLinkError');
  });

  test('rejects an expired link', async () => {
    await client.query("UPDATE password_resets SET expires_at = now() - interval '1 minute' WHERE account_id = $1", [account.id]);
    expect((await check(token).expect(400)).body.name).toBe('InvalidResetLinkError');
    expect((await reset(token).expect(400)).body.name).toBe('InvalidResetLinkError');
  });

  test('a new link replaces the first', async () => {
    const replacement = await createPasswordReset({ accountId: account.id, createdBy: account.id });
    expect((await check(token).expect(400)).body.name).toBe('InvalidResetLinkError');
    await check(replacement.token).expect(200);
  });

  test('concurrent issuance leaves exactly one valid link', async () => {
    const links = await Promise.all(
      Array.from({ length: 2 }, () => createPasswordReset({ accountId: account.id, createdBy: account.id }))
    );
    const responses = await Promise.all(links.map(({ token }) => check(token)));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
  });

  test('a short or missing password does not consume the link', async () => {
    expect((await reset(token, 'short').expect(400)).body.name).toBe('PasswordLengthError');
    const missing = await api().post('/api/auth/reset').send({ token }).expect(400);
    expect(missing.body.name).toBe('MissingCredentialsError');
    await check(token).expect(200);
  });

  test.each([undefined, 'unknown'])('rejects missing and unknown tokens (%s)', async (invalidToken) => {
    expect((await check(invalidToken).expect(400)).body.name).toBe('InvalidResetLinkError');
    expect((await reset(invalidToken).expect(400)).body.name).toBe('InvalidResetLinkError');
  });

  test('only stores the token hash', async () => {
    const { rows: [row] } = await client.query('SELECT token_hash FROM password_resets WHERE account_id = $1', [account.id]);
    expect(row.token_hash).toBe(hashResetToken(token));
    expect(row.token_hash).not.toContain(token);
  });

  test('concurrent submission uses the link only once', async () => {
    const responses = await Promise.all([reset(token), reset(token)]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
    expect(responses.find(({ status }) => status === 400).body.name).toBe('InvalidResetLinkError');
  });
});

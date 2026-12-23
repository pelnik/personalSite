const { randomUUID } = require('node:crypto');
const { api, auth, login, adminToken, registerUser } = require('./helpers');

describe('/api/scents/users', () => {
  it.each(['register', 'login'])('leaves POST /%s to /api/auth', async (path) => {
    const res = await api()
      .post(`/api/scents/users/${path}`)
      .send({ username: 'glamgal', password: 'glamgal123' });

    expect(res.body.name).toBe('InvalidAPIPath');
  });

  describe('GET /me', () => {
    it('returns the logged-in user', async () => {
      const token = await login('glamgal');

      const res = await api().get('/api/scents/users/me').set(auth(token));

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        success: true,
        user: { username: 'glamgal', is_admin: false },
      });
    });

    it('requires a logged-in user', async () => {
      const res = await api().get('/api/scents/users/me');

      expect(res.status).toBe(400);
      expect(res.body.name).toBe('MissingUserError');
    });

    it("creates a store profile and cart on a shared account's first request", async () => {
      const username = `shared-${randomUUID()}`;
      const registration = await api()
        .post('/api/auth/register')
        .send({ username, password: 'password123' });
      expect(registration.status).toBe(200);
      const { account, token } = registration.body;

      const me = await api().get('/api/scents/users/me').set(auth(token));

      expect(me.status).toBe(200);
      expect(me.body.user).toMatchObject({
        id: account.id, username, name: username, email: null, is_admin: false, is_active: true,
      });
      const cart = await api().get('/api/scents/cart_products').set(auth(token));
      expect(cart.status).toBe(200);
      expect(cart.body.cart).toMatchObject({ user_id: account.id });
    });

    it('rejects a deactivated user', async () => {
      const user = await registerUser();
      await api()
        .patch(`/api/scents/users/admin/${user.id}`)
        .set(auth(await adminToken()))
        .send({ is_active: false });

      const res = await api().get('/api/scents/users/me').set(auth(user.token));

      expect(res.status).toBe(400);
      expect(res.body.name).toBe('ProfileInactive');
    });
  });

  describe('GET /', () => {
    it('lists users for an admin', async () => {
      const res = await api().get('/api/scents/users').set(auth(await adminToken()));

      expect(res.status).toBe(200);
      expect(res.body.users.map((user) => user.username)).toEqual(
        expect.arrayContaining(['sandra', 'glamgal'])
      );
      res.body.users.forEach((user) => expect(user).not.toHaveProperty('password'));
    });

    it('refuses a non-admin', async () => {
      const token = await login('glamgal');

      const res = await api().get('/api/scents/users').set(auth(token));

      expect(res.status).toBe(400);
      expect(res.body.name).toBe('MissingAdminUserError');
    });
  });

  describe('PATCH /:userId', () => {
    it('rejects username changes', async () => {
      const user = await registerUser();
      const res = await api().patch(`/api/scents/users/${user.id}`).set(auth(user.token))
        .send({ username: `rename-${randomUUID()}` });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ name: 'UsernameChangeError', message: "Usernames can't be changed" });
    });

    it('updates your own email', async () => {
      const user = await registerUser();
      const email = `changed-${Date.now()}@example.com`;

      const res = await api()
        .patch(`/api/scents/users/${user.id}`)
        .set(auth(user.token))
        .send({ email });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: user.id, email });
      // The response used to include the bcrypt password hash.
      expect(res.body).not.toHaveProperty('password');
    });

    it("refuses to update someone else's account", async () => {
      const user = await registerUser();
      const other = await registerUser();

      const res = await api()
        .patch(`/api/scents/users/${other.id}`)
        .set(auth(user.token))
        .send({ email: `x-${Date.now()}@example.com` });

      expect(res.status).toBe(400);
      expect(res.body.name).toBe('UnauthorizedUserError');
    });

    it('rejects an email that is already taken', async () => {
      const user = await registerUser();

      const res = await api()
        .patch(`/api/scents/users/${user.id}`)
        .set(auth(user.token))
        .send({ email: 'joshua@email.com' });

      expect(res.status).toBe(400);
      expect(res.body.name).toBe('EmailAlreadyExist');
    });
  });

  describe('PATCH /admin/:userId', () => {
    it('lets an admin change admin and active flags', async () => {
      const user = await registerUser();

      const res = await api()
        .patch(`/api/scents/users/admin/${user.id}`)
        .set(auth(await adminToken()))
        .send({ is_admin: true });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: user.id, is_admin: true });
    });

    it('treats the user id as data, not SQL (#28)', async () => {
      const victim = await registerUser();

      const res = await api()
        .patch(`/api/scents/users/admin/${encodeURIComponent('0 OR 1=1')}`)
        .set(auth(await adminToken()))
        .send({ is_active: false });

      // Injected, this deactivated every user.
      expect(res.status).toBe(400);
      const me = await api().get('/api/scents/users/me').set(auth(victim.token));
      expect(me.body.user).toMatchObject({ id: victim.id, is_active: true });
    });

    it('refuses a non-admin', async () => {
      const user = await registerUser();

      const res = await api()
        .patch(`/api/scents/users/admin/${user.id}`)
        .set(auth(user.token))
        .send({ is_admin: true });

      expect(res.status).toBe(400);
      expect(res.body.name).toBe('MissingAdminUserError');
    });
  });
});

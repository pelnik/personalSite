const request = require('supertest');
const crypto = require('crypto');
const app = require('../../../../tests/support/apiApp');
const { getAccountByUsername, signToken } = require('../../auth');

const api = () => request(app);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function login(username) {
  return signToken(await getAccountByUsername(username));
}

const adminToken = () => login('sandra');

// Registers a brand-new user (who gets an empty active cart), so tests that
// mutate data never touch the fixtures.
async function registerUser() {
  const id = crypto.randomUUID();
  const user = {
    username: `user-${id}`,
    password: 'password123',
    name: 'Test User',
    email: `${id}@example.com`,
  };
  const res = await api().post('/api/scents/users/register').send(user);
  if (res.status !== 200) throw new Error(`Scents registration failed: ${res.body.name}`);
  const account = await getAccountByUsername(user.username);
  return { ...user, id: account.id, token: res.body.token };
}

module.exports = { api, auth, login, adminToken, registerUser };

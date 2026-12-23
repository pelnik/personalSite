const request = require('supertest');
const crypto = require('crypto');
const app = require('../../../../tests/support/apiApp');
const { createAccount, getAccountByUsername, signToken } = require('../../auth');
const { createUser } = require('../db');

const api = () => request(app);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function login(username) {
  return signToken(await getAccountByUsername(username));
}

const adminToken = () => login('sandra');

// Creates a brand-new user (who gets an empty active cart), so tests that
// mutate data never touch the fixtures.
async function registerUser() {
  const id = crypto.randomUUID();
  const user = {
    username: `user-${id}`,
    password: 'password123',
    name: 'Test User',
    email: `${id}@example.com`,
  };
  const { username, password, name, email } = user;
  const account = await createAccount({ username, password });
  await createUser({ id: account.id, username, name, email });
  return { ...user, id: account.id, token: signToken(account) };
}

module.exports = { api, auth, login, adminToken, registerUser };

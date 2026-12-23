const bcrypt = require('bcryptjs');
const client = require('./client');

const ACCOUNT_COLUMNS = 'id, username, is_admin AS "isAdmin"';
const SESSION_COLUMNS = `${ACCOUNT_COLUMNS}, token_version AS "tokenVersion"`;
// Unknown usernames take the same bcrypt path as incorrect passwords.
const UNKNOWN_USER_HASH = '$2b$10$1.0G1B4hNDXJgf83gPZ8X.K/mgIIlV3.4P9NZLhX2mthWwy4A3zaS';

async function createAccount({ username, password }) {
  const hash = await bcrypt.hash(password, 10);
  const { rows: [account] } = await client.query(
    `INSERT INTO accounts (username, password) VALUES ($1, $2)
     ON CONFLICT (username) DO NOTHING RETURNING ${SESSION_COLUMNS}`,
    [username, hash]
  );
  return account;
}

async function authenticateAccount({ username, password }) {
  const { rows: [row] } = await client.query(
    `SELECT ${SESSION_COLUMNS}, password FROM accounts WHERE username = $1`,
    [username]
  );
  if (!row) {
    await bcrypt.compare(password, UNKNOWN_USER_HASH);
    return;
  }
  if (!(await bcrypt.compare(password, row.password))) return;
  const account = { ...row };
  delete account.password;
  return account;
}

async function getAccountById(id) {
  const { rows: [account] } = await client.query(
    `SELECT ${SESSION_COLUMNS} FROM accounts WHERE id = $1`, [id]
  );
  return account;
}

async function getAccountByUsername(username) {
  const { rows: [account] } = await client.query(
    `SELECT ${SESSION_COLUMNS} FROM accounts WHERE username = $1`, [username]
  );
  return account;
}

async function setAdmin(username, isAdmin) {
  const { rows: [account] } = await client.query(
    `UPDATE accounts SET is_admin = $2 WHERE username = $1 RETURNING ${ACCOUNT_COLUMNS}`,
    [username, isAdmin]
  );
  return account;
}

function publicAccount({ id, username, isAdmin }) {
  return { id, username, isAdmin };
}

async function changePassword(id, currentPassword, newPassword) {
  const { rows: [account] } = await client.query('SELECT password, token_version FROM accounts WHERE id = $1', [id]);
  if (!account || !(await bcrypt.compare(currentPassword, account.password))) return;

  const hash = await bcrypt.hash(newPassword, 10);
  // A concurrent password change or sign-out invalidates the earlier check.
  const { rows: [updated] } = await client.query(
    `UPDATE accounts SET password = $2, token_version = token_version + 1
     WHERE id = $1 AND token_version = $3 RETURNING ${SESSION_COLUMNS}`,
    [id, hash, account.token_version]
  );
  return updated;
}

async function listAccounts() {
  const { rows } = await client.query(`SELECT ${ACCOUNT_COLUMNS}, created_at AS "createdAt" FROM accounts ORDER BY id`);
  return rows;
}

async function signOutEverywhere(id) {
  const { rows: [account] } = await client.query(
    `UPDATE accounts SET token_version = token_version + 1 WHERE id = $1 RETURNING ${ACCOUNT_COLUMNS}`,
    [id]
  );
  return account;
}

module.exports = {
  SESSION_COLUMNS, createAccount, authenticateAccount, getAccountById, getAccountByUsername,
  setAdmin, publicAccount, changePassword, listAccounts, signOutEverywhere,
};

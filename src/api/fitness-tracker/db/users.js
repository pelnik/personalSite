const client = require('./client');

async function createUser({ id, username }, db = client) {
  const { rows: [user] } = await db.query(
    `INSERT INTO users (id, username) VALUES ($1, $2)
     ON CONFLICT (id) DO NOTHING RETURNING id, username`,
    [id, username],
  );
  return user;
}

async function getUserById(userId) {
  const { rows: [user] } = await client.query('SELECT id, username FROM users WHERE id = $1', [userId]);
  return user;
}

async function ensureProfile(account) {
  await createUser(account);
  return getUserById(account.id);
}

module.exports = { createUser, getUserById, ensureProfile };

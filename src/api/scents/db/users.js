const client = require('./client');
const { createNewCart } = require('./carts');

async function createUser({ id, username, name, email, is_admin = false }) {
  const db = await client.connect();
  try {
    await db.query('BEGIN');
    const { rows: [user] } = await db.query(
      `INSERT INTO users (id, username, name, email, is_admin) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING
       RETURNING id, username, name, email, is_admin, is_active`,
      [id, username, name, email, is_admin],
    );
    if (user) {
      user.cart = await createNewCart({ user_id: user.id }, db);
    }
    await db.query('COMMIT');
    return user;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

async function ensureProfile(account) {
  const existing = await getUserById(account.id);
  if (existing) return existing;

  await createUser({ id: account.id, username: account.username, name: account.username });
  return getUserById(account.id);
}

async function getAllUsers() {
  try {
    const { rows } = await client.query(
      `SELECT id, username, name, email, is_admin, is_active 
      FROM users;
    `
    );

    return rows;
  } catch (error) {
    throw error;
  }
}

async function getUserById(userId) {
  try {
    const {
      rows: [user],
    } = await client.query(
      `
    SELECT id, username, name, email, is_admin, is_active
    FROM users
    WHERE id=$1;
    `,
      [userId]
    );

    if (!user) {
      return null;
    }

    return user;
  } catch (error) {
    throw error;
  }
}

async function getUserByEmail(email) {
  try {
    const {
      rows: [user],
    } = await client.query(
      `
        SELECT *
        FROM users
        WHERE email=$1;
        `,
      [email]
    );

    return user;
  } catch (error) {
    throw error;
  }
}

async function updateUser({ id, ...fields }) {
  const setString = Object.keys(fields)
    .map((key, index) => `"${key}"=$${index + 1}`)
    .join(', ');

  if (setString.length === 0) {
    return;
  }

  try {
    const {
      rows: [user],
    } = await client.query(
      `
        UPDATE users
        SET ${setString}
        WHERE id=$${Object.keys(fields).length + 1}
        RETURNING id, username, name, email, is_admin, is_active;
        `,
      [...Object.values(fields), id]
    );

    return user;
  } catch (error) {
    throw error;
  }
}

module.exports = {
  createUser,
  getUserById,
  getAllUsers,
  ensureProfile,
  getUserByEmail,
  updateUser,
};

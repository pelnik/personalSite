const { client } = require('../db');
const [baseline, tokenVersion, passwordResets] = require('../db/migrations');

let db;

beforeEach(async () => {
  db = await client.connect();
  await db.query('BEGIN');
  await db.query('CREATE SCHEMA auth_migration_test');
  await db.query('SET LOCAL search_path TO auth_migration_test');
  await baseline.up(db);
});

afterEach(async () => {
  try {
    await db.query('ROLLBACK');
  } finally {
    db.release();
  }
});

test('adds a default token version without changing existing credentials', async () => {
  const { rows: [account] } = await db.query(
    'INSERT INTO accounts (username, password, is_admin) VALUES ($1, $2, true) RETURNING id, username, password, is_admin',
    ['existing', 'original-password-hash']
  );

  await tokenVersion.up(db);
  await tokenVersion.up(db);

  const { rows: [updated] } = await db.query('SELECT id, username, password, is_admin, token_version FROM accounts');
  expect(updated).toEqual({ ...account, token_version: 0 });
});

test('creates a reset table that accepts links for existing accounts', async () => {
  await tokenVersion.up(db);
  const { rows: [account] } = await db.query(
    'INSERT INTO accounts (username, password) VALUES ($1, $2) RETURNING id',
    ['existing', 'original-password-hash']
  );

  await passwordResets.up(db);
  await passwordResets.up(db);

  const tokenHash = 'a'.repeat(64);
  const { rows: [reset] } = await db.query(
    `INSERT INTO password_resets (account_id, token_hash, created_by, expires_at)
     VALUES ($1, $2, $1, now() + interval '24 hours')
     RETURNING account_id, token_hash, created_by, used_at`,
    [account.id, tokenHash]
  );
  expect(reset).toEqual({ account_id: account.id, token_hash: tokenHash, created_by: account.id, used_at: null });
});

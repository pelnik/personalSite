// Applied migrations are immutable. Add schema changes as new entries.
module.exports = [{
  id: '001-baseline',
  async up(db) {
    await db.query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        is_admin BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
  },
}, {
  id: '002-token-version',
  async up(db) {
    await db.query('ALTER TABLE accounts ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0');
  },
}];

const { authenticateAccount } = require('../../auth');
const { client } = require('../db');
const [baseline, sharedAccounts] = require('../db/migrations');

it('replaces legacy users and posts with demo data linked to shared accounts', async () => {
  const db = await client.connect();
  try {
    await db.query('BEGIN');
    await db.query('DROP TABLE post_tags, tags, posts, users');
    await baseline.up(db);
    const { rows: [legacyUser] } = await db.query(
      'INSERT INTO users (username, password, name, location) VALUES ($1, $2, $3, $4) RETURNING id',
      ['legacy', 'legacy-password', 'Legacy', 'New York'],
    );
    await db.query('INSERT INTO posts ("authorId", title, content) VALUES ($1, $2, $3)', [
      legacyUser.id, 'Legacy post', 'Legacy content',
    ]);

    await sharedAccounts.up(db);

    const { rows: profiles, fields: profileColumns } = await db.query('SELECT * FROM users ORDER BY username');
    expect(profiles.map(({ username }) => username)).toEqual(['albert', 'glamgal', 'sandra']);
    expect(profileColumns.map(({ name }) => name)).toEqual(['id', 'username', 'name', 'location', 'active']);
    const { rows: posts } = await db.query(
      'SELECT title, username FROM posts JOIN users ON "authorId" = users.id ORDER BY posts.id',
    );
    expect(posts).toEqual([
      { title: 'First Post', username: 'albert' },
      { title: 'Second Post', username: 'sandra' },
      { title: 'Third Post', username: 'glamgal' },
    ]);
    const account = await authenticateAccount({ username: 'albert', password: 'bertie99' });
    expect(account.id).toBe(profiles[0].id);
  } finally {
    await db.query('ROLLBACK');
    db.release();
  }
});

const { client, createUser, createPost } = require('./index');
const { createAuthTables, seedAccounts } = require('../../auth');
const authClient = require('../../auth/db').client;
const { stampMigrations } = require('../../migrations');
const { refuseInProduction } = require('../../refuseInProduction');

async function createInitialUsers(accounts, db) {
  try {
    console.log('Starting to create users...');
    await createUser({
      id: accounts.albert.id,
      username: 'albert',
      name: 'Albert',
      location: 'New Orleans',
    }, db);
    await createUser({
      id: accounts.sandra.id,
      username: 'sandra',
      name: 'Sandra',
      location: 'NYC',
    }, db);
    await createUser({
      id: accounts.glamgal.id,
      username: 'glamgal',
      name: 'Chelsea',
      location: 'LA',
    }, db);
    console.log('Finished creating users!');
  } catch (error) {
    console.error('Error creating users!');
    throw error;
  }
}

async function dropTables(db) {
  try {
    console.log('Starting to drop tables...');

    await db.query(`
     DROP TABLE IF EXISTS post_tags;
     DROP TABLE IF EXISTS tags;
     DROP TABLE IF EXISTS posts;
      DROP TABLE IF EXISTS users;
    `);

    console.log('Finished dropping tables!');
  } catch (error) {
    console.error('Error dropping tables!');
    throw error;
  }
}

// Migration 002-shared-accounts uses this schema. Before changing it for a
// later seed, preserve the original DDL for 002 so migration replay still works.
async function createTables(db) {
  try {
    console.log('Starting to build tables...');

    await db.query(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY,
        username varchar(255) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        location VARCHAR(255) NOT NULL DEFAULT '',
        active BOOLEAN DEFAULT true
      );
    `);

    await db.query(`
    CREATE TABLE posts (
      id SERIAL PRIMARY KEY,
      "authorId" INTEGER REFERENCES users(id) NOT NULL,
      title VARCHAR(255) NOT NULL,
      content TEXT NOT NULL,
      active BOOLEAN DEFAULT true
    );
  `);

    await db.query(`
   CREATE TABLE tags(
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) UNIQUE NOT NULL
   )`);

    await db.query(`
   CREATE TABLE post_tags(
    "postId" INTEGER REFERENCES posts(id),
    "tagId" INTEGER REFERENCES tags(id),
    UNIQUE("postId", "tagId")
    )`);

    console.log('Finished building tables!');
  } catch (error) {
    console.error('Error building tables!');
    throw error;
  }
}

async function createInitialPosts(accounts, db) {
  try {
    const { albert, sandra, glamgal } = accounts;

    console.log('Starting to create posts...');
    await createPost({
      authorId: albert.id,
      title: 'First Post',
      content:
        'This is my first post. I hope I love writing blogs as much as I love writing them.',
      tags: ['#happy', '#youcandoanything'],
    }, db);

    await createPost({
      authorId: sandra.id,
      title: 'Second Post',
      content: 'Hey there. I love dogs and kittens.',
      tags: ['#happy', '#worst-day-ever'],
    }, db);

    await createPost({
      authorId: glamgal.id,
      title: 'Third Post',
      content: 'Hi. I love makeup!!',
      tags: ['#happy', '#youcandoanything', '#canmandoeverything'],
    }, db);

    console.log('Finished creating posts!');
  } catch (error) {
    console.log('Error creating posts!');
    throw error;
  }
}

async function buildDemoData(accounts, db = client) {
  await dropTables(db);
  await createTables(db);
  await createInitialUsers(accounts, db);
  await createInitialPosts(accounts, db);
}

async function rebuildDB() {
  await createAuthTables();
  const accounts = await seedAccounts();
  await buildDemoData(accounts);
  await stampMigrations('juicebox');
}

if (require.main === module) {
  (async () => {
    try {
      refuseInProduction('seed:juicebox');
      await rebuildDB();
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    } finally {
      await Promise.all([client.end(), authClient.end()]);
    }
  })();
}

module.exports = { buildDemoData, rebuildDB };

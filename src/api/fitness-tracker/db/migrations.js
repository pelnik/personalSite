// Applied migrations are immutable. Add schema changes as new entries.
module.exports = [{
  id: '001-baseline',
  async up(db) {
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL
      );
      CREATE TABLE IF NOT EXISTS activities (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) UNIQUE NOT NULL,
        description TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS routines (
        id SERIAL PRIMARY KEY,
        "creatorId" INTEGER REFERENCES users(id),
        "isPublic" BOOLEAN DEFAULT false,
        name VARCHAR(255) UNIQUE NOT NULL,
        goal TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS routine_activities (
        id SERIAL PRIMARY KEY,
        "routineId" INTEGER REFERENCES routines(id),
        "activityId" INTEGER REFERENCES activities(id),
        duration INTEGER,
        count INTEGER,
        UNIQUE("routineId","activityId")
      );
    `);
  },
}, {
  id: '002-shared-accounts',
  async up(db) {
    const { findOrCreateDemoAccounts } = require('../../auth');
    const { buildDemoData } = require('./seedData');
    await buildDemoData(await findOrCreateDemoAccounts(), db);
  },
}];

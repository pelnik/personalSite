const { refuseInProduction } = require('../../refuseInProduction');
const { stampMigrations } = require('../../migrations');
const client = require('./client');
const { createAuthTables, dropAuthTables } = require('./schema');
const { seedAccounts } = require('./seedAccounts');

async function rebuildDB() {
  await dropAuthTables();
  await createAuthTables();
  await stampMigrations('auth');
  return seedAccounts();
}

if (require.main === module) {
  (async () => {
    try {
      refuseInProduction('seed:auth');
      await rebuildDB();
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    } finally {
      await client.end();
    }
  })();
}

module.exports = { rebuildDB };

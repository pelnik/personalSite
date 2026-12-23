const { stampMigrations } = require('../../migrations');
const client = require('./client');
const { createDealsTables } = require('./schema');

// Votes can't be collected again, so this only creates missing tables.
async function createDB() {
  await createDealsTables();
  await stampMigrations('deals');
}

if (require.main === module) {
  (async () => {
    try {
      await createDB();
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    } finally {
      await client.end();
    }
  })();
}

module.exports = { createDB };

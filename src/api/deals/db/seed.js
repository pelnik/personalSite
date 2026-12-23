const { runMigrations } = require('../../migrations');
const client = require('./client');

// Votes can't be collected again, so this never drops anything. It runs the
// migrations, which also bring an older database up to date.
async function createDB() {
  await runMigrations('deals');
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

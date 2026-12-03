require('dotenv').config();
const { refuseInProduction } = require('../../refuseInProduction');
const client = require('./client');
const { rebuildDB } = require('./seedData');

(async () => {
  try {
    refuseInProduction('seed:fitness');
    await rebuildDB();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();

require('dotenv').config();
const { refuseInProduction } = require('../../refuseInProduction');
const client = require('./client');
const authClient = require('../../auth/db').client;
const { rebuildDB } = require('./seedData');

(async () => {
  try {
    refuseInProduction('seed:fitness');
    await rebuildDB();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await Promise.all([client.end(), authClient.end()]);
  }
})();

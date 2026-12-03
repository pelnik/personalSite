require('../../../../tests/support/testEnv');
const endAuthPool = require('../../../../tests/support/endAuthPool');
const { ensureTestDatabases } = require('../../../../tests/support/testDatabases');

const setup = async () => {
  console.log('--- JEST SETUP ---');
  await ensureTestDatabases();

  const { rebuildDB } = require('../db/seedData');
  const client = require('../db/client');
  try {
    await rebuildDB();
  } finally {
    await Promise.all([client.end(), endAuthPool()]);
  }
};

module.exports = setup;

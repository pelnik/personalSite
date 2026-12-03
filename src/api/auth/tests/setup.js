require('../../../../tests/support/testEnv');
const endAuthPool = require('../../../../tests/support/endAuthPool');
const { ensureTestDatabases } = require('../../../../tests/support/testDatabases');

module.exports = async () => {
  await ensureTestDatabases();
  const { createAuthTables, seedAccounts } = require('../db');
  try {
    await createAuthTables();
    await seedAccounts();
  } finally {
    await endAuthPool();
  }
};

require('../../../../tests/support/testEnv');
const assertLocalDatabase = require('../../../../tests/support/assertLocalDatabase');
const endAuthPool = require('../../../../tests/support/endAuthPool');
const { ensureTestDatabases } = require('../../../../tests/support/testDatabases');
module.exports = async () => {
  await ensureTestDatabases();
  assertLocalDatabase('CW_DATABASE_URL');
  assertLocalDatabase('AUTH_DATABASE_URL');
  const cw = require('../db');
  const auth = require('../../auth/db');
  try {
    await auth.createAuthTables();
    await auth.seedAccounts();
    await cw.dropCwTables();
    await cw.createCwTables();
  } finally {
    await Promise.all([cw.client.end(), endAuthPool()]);
  }
};

require('../../../../tests/support/testEnv');
const assertLocalDatabase = require('../../../../tests/support/assertLocalDatabase');
const endAuthPool = require('../../../../tests/support/endAuthPool');
const { ensureTestDatabases } = require('../../../../tests/support/testDatabases');

module.exports = async () => {
  await ensureTestDatabases();
  assertLocalDatabase('DEALS_DATABASE_URL');
  assertLocalDatabase('AUTH_DATABASE_URL');
  const deals = require('../db');
  const auth = require('../../auth/db');
  const { stampMigrations } = require('../../migrations');
  try {
    await auth.createAuthTables();
    await auth.seedAccounts();
    // Not a shared seed account, because the auth tests use the same database.
    await auth.createAccount({ username: 'deals-admin', password: 'dealspass1' });
    await auth.setAdmin('deals-admin', true);
    await deals.dropDealsTables();
    await deals.createDealsTables();
    // These are the latest tables, and the core tests' setup runs the migrations.
    await stampMigrations('deals');
  } finally {
    await Promise.all([deals.client.end(), endAuthPool()]);
  }
};

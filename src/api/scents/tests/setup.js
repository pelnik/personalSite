require('../../../../tests/support/testEnv');
const { ensureTestDatabases } = require('../../../../tests/support/testDatabases');

const setup = async () => {
  await ensureTestDatabases();

  // Global setup runs outside Jest's module registry, so moduleNameMapper
  // doesn't apply: requiring the seed loads the real stripe package. Nothing
  // here calls Stripe, and this check makes sure a real key can't be present.
  if (process.env.STRIPE_KEY !== 'sk_test_stub') {
    throw new Error('STRIPE_KEY must be the test stub key during scents test setup');
  }

  // Jest's other global setups may have closed their auth pool.
  const authDir = require('node:path').dirname(require.resolve('../../auth/index.js'));
  for (const file of Object.keys(require.cache)) {
    if (file.startsWith(authDir + '/')) delete require.cache[file];
  }
  const client = require('../db/client');
  const { createFixtures } = require('./fixtures');
  const { client: authClient, createAuthTables, seedAccounts } = require('../../auth/db');

  try {
    await createAuthTables();
    await createFixtures(await seedAccounts());
  } finally {
    await Promise.all([client.end(), authClient.end()]);
    for (const file of Object.keys(require.cache)) {
      if (file.startsWith(authDir + '/')) delete require.cache[file];
    }
  }
};

module.exports = setup;

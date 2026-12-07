require('../../../../tests/support/testEnv');
const endAuthPool = require('../../../../tests/support/endAuthPool');
const { ensureTestDatabases } = require('../../../../tests/support/testDatabases');

// Seeds users albert, sandra and glamgal, each with one post.
const setup = async () => {
  await ensureTestDatabases();

  const { rebuildDB } = require('../db/seed');
  const { client } = require('../db');
  try {
    await rebuildDB();
  } finally {
    await Promise.all([client.end(), endAuthPool()]);
  }
};

module.exports = setup;

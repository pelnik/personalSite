require('../../../tests/support/testEnv');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');
const { ensureTestDatabases } = require('../../../tests/support/testDatabases');

module.exports = async () => {
  await ensureTestDatabases();
  // Other Jest projects run global setup in this process and close their pools.
  // Give the baseline runner its own process so both sides get fresh pools.
  await promisify(execFile)(process.execPath, [path.resolve(__dirname, '../../../scripts/migrate.js')], {
    env: { ...process.env, MIGRATION_BACKUP_DIR: '' },
  });
};

require('dotenv').config();
const { endAllPools } = require('../src/api/createPool');
const { initializeManifest } = require('../src/api/migrationManifest');
const { migrateAll, pendingAll } = require('../src/api/migrations');

async function main() {
  try {
    if (process.argv[2] === '--pending') {
      const pending = Object.entries(await pendingAll()).filter(([, ids]) => ids.length);
      for (const [name, ids] of pending) {
        console.error(`${name}: pending ${ids.join(', ')}`);
      }
      console.log(pending.reduce((total, [, ids]) => total + ids.length, 0));
    } else {
      const { MIGRATION_BACKUP_DIR: backupDir, MIGRATION_MANIFEST: manifest, DEPLOY_SHA: label } = process.env;
      if (backupDir && manifest) await initializeManifest(manifest, label ?? 'local');
      await migrateAll({
        backupDir,
        label,
        manifest,
        onApplied: (name, id) => console.error(`${name}: applied ${id}`),
      });
    }
  } finally {
    await endAllPools();
  }
}

(async () => {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
})();

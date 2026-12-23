const os = require('node:os');
const { queryEachPool } = require('../checkDatabases');
const { snapshot } = require('../metrics');

const envNames = [
  'AUTH_DATABASE_URL', 'CW_DATABASE_URL', 'DEALS_DATABASE_URL', 'FITNESS_DATABASE_URL', 'DATABASE_URL',
  'SCENTS_DATABASE_URL', 'JWT_SECRET', 'STRIPE_KEY', 'ADMIN_TOKEN', 'DEALS_SYNC_TOKEN', 'DEALS_SOURCES',
  'ACME_WEBROOT',
];

async function adminDiagnostics(req, res, next) {
  try {
    const versions = await queryEachPool('SHOW server_version');
    const postgresVersions = Object.fromEntries(Object.entries(versions).map(
      ([name, { rows }]) => [name, rows?.[0]?.server_version ?? null]
    ));
    const networkAddresses = Object.entries(os.networkInterfaces()).flatMap(([name, entries]) =>
      (entries ?? []).filter(({ internal }) => !internal).map(({ family, address }) => ({
        interface: name, family, address,
      }))
    );
    const { pm_id: pmId, restart_time: restartTime, NODE_ENV: nodeEnv } = process.env;
    const { databasePools, activeResources } = snapshot();

    return res.send({
      hostname: os.hostname(),
      networkAddresses,
      pm2: pmId === undefined ? null : { id: Number(pmId), restarts: restartTime === undefined ? null : Number(restartTime) },
      nodeEnv: nodeEnv ?? null,
      env: Object.fromEntries(envNames.map((name) => [name, Boolean(process.env[name])])),
      databasePools,
      activeResources,
      postgresVersions,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { adminDiagnostics };

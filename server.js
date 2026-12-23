require('dotenv').config();

const http = require('http');
const app = require('./app');
const { endAllPools } = require('./src/api/createPool');
const { startMetricsLog } = require('./src/api/metrics');
const { ensureDbInitialized } = require('./src/api/fitness-tracker/db/seedData');
const { listenConfig } = require('./src/api/listenConfig');

const { host, httpPort } = listenConfig();

if (process.env.NODE_ENV === 'development') {
  ensureDbInitialized();
}

const server = http.createServer(app);
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    // Another clone's server may own it, so don't suggest killing it.
    console.error(`Port ${httpPort} is already in use. "lsof -i :${httpPort}" shows which process has it.`);
    process.exit(1);
  }
  throw err;
});
server.listen(httpPort, host, () => {
  // "127.0.0.1:3000", or just "3000" when listening on every interface.
  console.log(`http server listening on ${host ? `${host}:${httpPort}` : httpPort}`);
});

// One JSON line of memory and pool stats every 5 minutes (METRICS_INTERVAL_MS
// to change, 0 to turn off). See DEPLOYMENT.md for reading them.
const metricsIntervalMs = Number(process.env.METRICS_INTERVAL_MS || 5 * 60 * 1000);
if (!Number.isFinite(metricsIntervalMs)) {
  console.warn(
    `METRICS_INTERVAL_MS=${process.env.METRICS_INTERVAL_MS} isn't a number of milliseconds; metrics logging is off`
  );
} else if (metricsIntervalMs > 0) {
  startMetricsLog(metricsIntervalMs);
}

// PM2 sends SIGINT on restart (SIGTERM in some setups). Stop accepting
// connections, let in-flight requests finish, close the database pools, then
// exit. Give up after 10 seconds so a stuck connection can't block a restart.
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down`);

  setTimeout(() => {
    console.error('Shutdown took longer than 10s, exiting anyway');
    process.exit(1);
  }, 10_000).unref();

  try {
    await new Promise((resolve) => server.close(resolve));
    await endAllPools();
    process.exit(0);
  } catch (error) {
    console.error('Error during shutdown', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

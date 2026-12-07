const { performance } = require('node:perf_hooks');
const { pools } = require('./createPool');

// An unresponsive database host could otherwise leave the check waiting for
// the OS TCP timeout. Give each check its own deadline.
const CHECK_TIMEOUT_MS = 3000;

function timeout(ms) {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms).unref();
  });
}

async function queryEachPool(sql) {
  const results = await Promise.all(
    [...pools].map(async ([name, pool]) => {
      const start = performance.now();
      try {
        const { rows } = await Promise.race([pool.query(sql), timeout(CHECK_TIMEOUT_MS)]);
        return [name, { rows, latencyMs: Math.round(performance.now() - start) }];
      } catch (error) {
        return [name, { error }];
      }
    })
  );
  return Object.fromEntries(results);
}

async function checkDatabases() {
  const results = await queryEachPool('SELECT 1');
  return Object.fromEntries(Object.entries(results).map(([name, { error, latencyMs }]) => {
    if (error) {
      console.error(`Health check: ${name} database unreachable:`, error.message);
      return [name, { status: 'error', latencyMs: null }];
    }
    return [name, { status: 'ok', latencyMs }];
  }));
}

module.exports = { checkDatabases, queryEachPool, CHECK_TIMEOUT_MS, timeout };

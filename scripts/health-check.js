// Checks that the running app is healthy, at the address server.js listens on.
// The deploy runs this after starting the app. Behind Caddy, a request to
// http://localhost reaches the proxy, so it can't show whether the app is up.
//
// Exits 0 and prints the response once GET /api/health answers 200 with status
// "ok". Retries until then, HEALTH_RETRIES times (default 10), waiting
// HEALTH_RETRY_DELAY_MS (default 3000) in between, then exits 1.
require('dotenv').config();
const { setTimeout: wait } = require('node:timers/promises');
const { listenConfig } = require('../src/api/listenConfig');

const TIMEOUT_MS = 5000;

async function check(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await response.text();
  if (response.status !== 200) throw new Error(`${response.status} ${text}`);
  if (JSON.parse(text).status !== 'ok') throw new Error(`unexpected response: ${text}`);
  return text;
}

async function main() {
  const { host, httpPort } = listenConfig();
  const url = `http://${host ?? '127.0.0.1'}:${httpPort}/api/health`;
  const attempts = Number(process.env.HEALTH_RETRIES) || 10;
  const delayMs = Number(process.env.HEALTH_RETRY_DELAY_MS) || 3000;

  for (let attempt = 1; ; attempt += 1) {
    try {
      console.log(await check(url));
      return;
    } catch (error) {
      if (attempt >= attempts) {
        // fetch reports a refused connection as "fetch failed", with the reason in cause.
        const reason = error.cause?.message || error.cause?.code || error.message;
        throw new Error(`${url} is not healthy after ${attempts} attempts: ${reason}`, { cause: error });
      }
      await wait(delayMs);
    }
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

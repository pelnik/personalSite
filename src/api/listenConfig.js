// Where server.js listens, from the environment. Shared with
// scripts/health-check.js, so the deploy checks the port the app really uses.
//
// Production listens on port 80 and 443 on every interface unless .env says
// otherwise. Behind Caddy (#132) it sets HTTP_HOST=127.0.0.1, HTTP_PORT=3000
// and HTTPS_PORT=off. Development listens on 3000, without HTTPS.
function port(name, value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 65535) {
    throw new Error(`${name} must be a port number, got "${value}"`);
  }
  return number;
}

function listenConfig(env = process.env) {
  const host = env.HTTP_HOST || undefined;

  if (env.NODE_ENV !== 'production') {
    return { host, httpPort: env.HTTP_PORT ? port('HTTP_PORT', env.HTTP_PORT) : 3000, httpsPort: null };
  }

  let httpsPort = 443;
  if (env.HTTPS_PORT === 'off') httpsPort = null;
  else if (env.HTTPS_PORT) httpsPort = port('HTTPS_PORT', env.HTTPS_PORT);

  return { host, httpPort: env.HTTP_PORT ? port('HTTP_PORT', env.HTTP_PORT) : 80, httpsPort };
}

module.exports = { listenConfig };

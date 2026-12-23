// Where server.js listens, from the environment. Shared with
// scripts/health-check.js, so the deploy checks the port the app really uses.
//
// Production listens only on 127.0.0.1, so every request comes through Caddy,
// which handles TLS (deploy/caddy/personalsite.caddy). Development listens on
// every interface.
function port(name, value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > 65535) {
    throw new Error(`${name} must be a port number, got "${value}"`);
  }
  return number;
}

function listenConfig(env = process.env) {
  return {
    host: env.HTTP_HOST || (env.NODE_ENV === 'production' ? '127.0.0.1' : undefined),
    httpPort: env.HTTP_PORT ? port('HTTP_PORT', env.HTTP_PORT) : 3000,
  };
}

module.exports = { listenConfig };

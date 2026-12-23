// When the site's TLS certificate expires, for /api/diagnostics behind Caddy
// (#132). Node no longer holds the certificate there, so it asks the local
// proxy: a TLS handshake to 127.0.0.1:443 with the request's hostname.
//
// rejectUnauthorized is off so that an expired or otherwise invalid
// certificate still reports its date: that's when it matters most. Nothing is
// sent over the connection.
const tls = require('node:tls');

const CACHE_MS = 60 * 60 * 1000;
// A failed read is retried sooner: the proxy may only be starting up, or still
// getting its first certificate.
const FAILED_CACHE_MS = 60 * 1000;
const cache = new Map();

function connectForExpiry(servername, { host, port, timeoutMs }) {
  return new Promise((resolve) => {
    let socket;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      socket = tls.connect({ host, port, servername, rejectUnauthorized: false }, () => {
        const { valid_to: validTo } = socket.getPeerCertificate();
        const expires = validTo ? new Date(validTo) : null;
        finish(expires && !Number.isNaN(expires.getTime()) ? expires.toISOString() : null);
      });
      socket.on('error', () => finish(null));
    } catch {
      finish(null);
    }
  });
}

// Resolves to the expiry as an ISO string, or null if it can't be read. Never
// rejects. Cached per servername: an hour for a date, a minute for null.
async function readCertificateExpiry(servername, { host = '127.0.0.1', port = 443, timeoutMs = 2000 } = {}) {
  const cached = cache.get(servername);
  if (cached && Date.now() < cached.expiresAt) return cached.value;

  const value = await connectForExpiry(servername, { host, port, timeoutMs });
  cache.set(servername, { value, expiresAt: Date.now() + (value === null ? FAILED_CACHE_MS : CACHE_MS) });
  return value;
}

function clearCertificateExpiryCache() {
  cache.clear();
}

module.exports = { readCertificateExpiry, clearCertificateExpiryCache };

const { execFileSync } = require('node:child_process');
const { X509Certificate } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const tls = require('node:tls');
const { readCertificateExpiry, clearCertificateExpiryCache } = require('../certificateExpiry');

const listen = (server) => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});
const close = (server) => new Promise((resolve) => server.close(resolve));

describe('readCertificateExpiry', () => {
  let dir, credentials, expires;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'certificate-expiry-'));
    const [key, cert] = [path.join(dir, 'key.pem'), path.join(dir, 'cert.pem')];
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30', '-subj', '/CN=example.test', '-keyout', key, '-out', cert,
    ], { stdio: 'ignore' });
    credentials = { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
    expires = new Date(new X509Certificate(credentials.cert).validTo).toISOString();
  });

  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
  beforeEach(() => clearCertificateExpiryCache());

  it("resolves to the certificate's expiry, even though it's self-signed", async () => {
    const server = tls.createServer(credentials);
    const port = await listen(server);

    expect(await readCertificateExpiry('example.test', { port })).toBe(expires);
    await close(server);
  });

  it('answers a second call within the hour from the cache', async () => {
    const server = tls.createServer(credentials);
    const port = await listen(server);
    await readCertificateExpiry('example.test', { port });
    await close(server);

    expect(await readCertificateExpiry('example.test', { port })).toBe(expires);
    // The same port really is closed: another name isn't in the cache.
    expect(await readCertificateExpiry('other.test', { port })).toBeNull();
  });

  it('connects again after an hour', async () => {
    const server = tls.createServer(credentials);
    const port = await listen(server);
    await readCertificateExpiry('example.test', { port });
    await close(server);
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 60 * 60 * 1000);

    expect(await readCertificateExpiry('example.test', { port })).toBeNull();
    now.mockRestore();
  });

  it('caches a failed read for a minute, then tries again', async () => {
    const closed = net.createServer();
    const closedPort = await listen(closed);
    await close(closed);
    const start = Date.now();
    const now = jest.spyOn(Date, 'now').mockReturnValue(start);
    const server = tls.createServer(credentials);

    try {
      expect(await readCertificateExpiry('example.test', { port: closedPort })).toBeNull();

      // The certificate can be read now, but the failure is still cached.
      const port = await listen(server);
      now.mockReturnValue(start + 60 * 1000 - 1);
      expect(await readCertificateExpiry('example.test', { port })).toBeNull();

      now.mockReturnValue(start + 60 * 1000);
      expect(await readCertificateExpiry('example.test', { port })).toBe(expires);
    } finally {
      now.mockRestore();
      await close(server);
    }
  });

  it('resolves to null when the port refuses the connection', async () => {
    const server = net.createServer();
    const port = await listen(server);
    await close(server);

    expect(await readCertificateExpiry('example.test', { port })).toBeNull();
  });

  it('resolves to null when the handshake never finishes', async () => {
    const sockets = [];
    const server = net.createServer((socket) => sockets.push(socket));
    const port = await listen(server);

    expect(await readCertificateExpiry('example.test', { port, timeoutMs: 100 })).toBeNull();
    sockets.forEach((socket) => socket.destroy());
    await close(server);
  });
});

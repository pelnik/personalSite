const request = require('supertest');

// Before the app loads: the real one connects to port 443.
jest.mock('../certificateExpiry', () => ({ readCertificateExpiry: jest.fn() }));
const { readCertificateExpiry } = require('../certificateExpiry');
const app = require('../../../tests/support/apiApp');
const siteApp = require('../../../app');
const { pools } = require('../createPool');

describe('GET /api/diagnostics', () => {
  const originalPmId = process.env.pm_id;
  const number = expect.any(Number);
  const string = expect.any(String);

  afterEach(() => {
    if (originalPmId === undefined) delete process.env.pm_id;
    else process.env.pm_id = originalPmId;
    jest.restoreAllMocks();
  });

  it('returns the public snapshot and forbids caching', async () => {
    delete process.env.pm_id;
    const res = await request(app)
      .get('/api/diagnostics')
      .set('User-Agent', 'Diagnostics test browser');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const database = { status: 'ok', latencyMs: number };
    expect(res.body).toEqual({
      generatedAt: string,
      status: 'ok',
      server: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        cpuCount: number,
        loadAverage: [number, number, number],
        systemUptimeSeconds: number,
        processUptimeSeconds: number,
      },
      memoryMB: {
        systemTotal: number,
        systemAvailable: number,
        processRss: number,
        heapUsed: number,
        heapTotal: number,
        heapLimit: number,
        restartLimit: null,
      },
      diskGB: { total: number, available: number },
      eventLoopDelayMs: { p50: number, p99: number, max: number },
      databases: { auth: database, cw: database, deals: database, juicebox: database, fitness: database, scents: database },
      versions: { serverCommit: expect.stringMatching(/^[0-9a-f]{7,}$/), serverCommittedAt: string },
      tls: null,
      visitor: {
        ip: expect.stringMatching(/^(127\.0\.0\.1|::1)$/),
        userAgent: 'Diagnostics test browser',
        httpVersion: '1.1',
        secure: false,
      },
    });
  });

  it("reports the visitor's own connection behind the proxy", async () => {
    readCertificateExpiry.mockResolvedValue('2027-01-01T00:00:00.000Z');

    const res = await request(app)
      .get('/api/diagnostics')
      .set('Host', 'pelnik.dev')
      .set('X-Forwarded-For', '203.0.113.9')
      .set('X-Forwarded-Proto', 'https')
      .set('X-Client-TLS-Version', 'tls1.3')
      .set('X-Client-HTTP-Version', 'HTTP/2.0');

    expect(res.body.visitor).toMatchObject({ ip: '203.0.113.9', secure: true, httpVersion: '2.0' });
    expect(res.body.tls).toEqual({ protocol: 'TLSv1.3', certificateExpires: '2027-01-01T00:00:00.000Z' });
    expect(readCertificateExpiry).toHaveBeenCalledWith('pelnik.dev');
  });

  it('answers with a null expiry when the certificate cannot be read', async () => {
    readCertificateExpiry.mockResolvedValue(null);

    const res = await request(app).get('/api/diagnostics').set('X-Client-TLS-Version', 'tls1.2');

    expect(res.status).toBe(200);
    expect(res.body.tls).toEqual({ protocol: 'TLSv1.2', certificateExpires: null });
  });

  it('reports the direct connection without proxy headers', async () => {
    const res = await request(app).get('/api/diagnostics');

    expect(res.body.visitor).toMatchObject({ ip: '127.0.0.1', secure: false, httpVersion: '1.1' });
    expect(res.body.tls).toBeNull();
  });

  it('trusts forwarding headers only from a loopback peer', () => {
    const trusts = siteApp.get('trust proxy fn');

    expect(trusts('127.0.0.1', 0)).toBe(true);
    expect(trusts('::1', 0)).toBe(true);
    expect(trusts('203.0.113.9', 0)).toBe(false);
  });

  it('still answers 200 when a database is unreachable', async () => {
    jest.spyOn(pools.get('fitness'), 'query').mockRejectedValueOnce(new Error('connection refused'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).get('/api/diagnostics');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('error');
    expect(res.body.databases.fitness).toEqual({ status: 'error', latencyMs: null });
  });

  it('reports the restart limit under PM2', async () => {
    process.env.pm_id = '0';

    const res = await request(app).get('/api/diagnostics');

    expect(res.body.memoryMB.restartLimit).toBe(300);
  });
});

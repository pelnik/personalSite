const { execFile } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

const script = path.resolve(__dirname, '../../../scripts/health-check.js');

// Runs the script as the deploy does, against 127.0.0.1:port.
const runHealthCheck = (port) => new Promise((resolve) => {
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HTTP_HOST: '127.0.0.1',
    HTTP_PORT: String(port),
    HEALTH_RETRIES: '2',
    HEALTH_RETRY_DELAY_MS: '10',
  };
  execFile(process.execPath, [script], { env }, (error, stdout, stderr) => {
    resolve({ code: error ? error.code : 0, stdout, stderr });
  });
});

describe('scripts/health-check.js', () => {
  let server, port, requests, respond;

  beforeEach(async () => {
    requests = [];
    server = http.createServer((req, res) => {
      requests.push(`${req.method} ${req.url}`);
      const { status, body } = respond(requests.length);
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    });
    await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    ({ port } = server.address());
  });

  afterEach(() => new Promise((resolve) => { server.close(resolve); }));

  it('exits 0 and prints the response for a 200 with status ok', async () => {
    respond = () => ({ status: 200, body: { status: 'ok' } });

    const { code, stdout } = await runHealthCheck(port);

    expect(code).toBe(0);
    expect(stdout).toContain('{"status":"ok"}');
    expect(requests).toEqual(['GET /api/health']);
  });

  it('retries, and exits 0 once the app is healthy', async () => {
    respond = (attempt) => (attempt === 1
      ? { status: 503, body: { status: 'error' } }
      : { status: 200, body: { status: 'ok' } });

    expect((await runHealthCheck(port)).code).toBe(0);
    expect(requests).toHaveLength(2);
  });

  it('exits 1 for a 503', async () => {
    respond = () => ({ status: 503, body: { status: 'error' } });

    const { code, stderr } = await runHealthCheck(port);

    expect(code).toBe(1);
    expect(stderr).toContain('not healthy after 2 attempts: 503');
    expect(requests).toHaveLength(2);
  });

  it("exits 1 for a 200 whose status isn't ok", async () => {
    respond = () => ({ status: 200, body: { status: 'error' } });

    expect((await runHealthCheck(port)).code).toBe(1);
  });

  it('exits 1 when nothing is listening', async () => {
    await new Promise((resolve) => { server.close(resolve); });

    const { code, stderr } = await runHealthCheck(port);

    expect(code).toBe(1);
    expect(stderr).toContain('ECONNREFUSED');
    server = http.createServer().listen(0, '127.0.0.1');
  });
});

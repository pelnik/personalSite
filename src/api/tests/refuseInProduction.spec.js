const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { DATABASE_ENV_VARS } = require('../../../tests/support/testDatabases');
const { refuseInProduction } = require('../refuseInProduction');

test('refuses production and allows tests', () => {
  const original = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    expect(() => refuseInProduction('seed:auth')).toThrow('refusing to run with NODE_ENV=production');
    process.env.NODE_ENV = 'test';
    expect(() => refuseInProduction('seed:auth')).not.toThrow();
  } finally {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  }
});

test.each([
  ['auth', 'auth'],
  ['juicebox', 'juicebox'],
  ['fitness', 'fitness-tracker'],
  ['scents', 'scents'],
])('seed:%s refuses before querying the database', (script, folder) => {
  const entry = path.resolve(__dirname, '..', folder, 'db', 'seed.js');
  const unreachable = Object.fromEntries(
    DATABASE_ENV_VARS.map((name) => [name, 'postgres://nobody@127.0.0.1:1/none'])
  );
  const result = spawnSync(process.execPath, [entry], {
    env: { ...process.env, ...unreachable, NODE_ENV: 'production', STRIPE_KEY: 'sk_test_stub' },
    encoding: 'utf8',
    timeout: 10000,
  });

  expect(result.status).toBe(1);
  expect(result.stderr).toContain(`seed:${script} drops or resets data`);
  expect(result.stderr).toContain('refusing to run with NODE_ENV=production');
  expect(result.stderr).not.toContain('ECONNREFUSED');
});

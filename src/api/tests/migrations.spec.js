const { randomBytes } = require('node:crypto');
const { mkdtemp, readdir, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const cw = require('../cw/db/client');
const { createPool } = require('../createPool');
const {
  appliedIds, pendingMigrations, runMigrations, stampMigrations,
} = require('../migrations');

const schema = `migtest_${randomBytes(8).toString('hex')}`;
const url = new URL(process.env.CW_DATABASE_URL);
url.searchParams.set('options', `-c search_path=${schema}`);
const pool = createPool('migtest', url.toString());
const moduleFixture = {
  name: 'migtest',
  envVar: 'CW_DATABASE_URL',
  pool,
  migrations: [
    {
      id: '001-baseline',
      up: (db) => db.query('CREATE TABLE migtest_values (value TEXT NOT NULL)'),
    },
    {
      id: '002-value',
      up: (db) => db.query("INSERT INTO migtest_values (value) VALUES ('second')"),
    },
  ],
};

beforeEach(async () => {
  await cw.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await cw.query(`CREATE SCHEMA ${schema}`);
});

afterAll(async () => {
  await pool.end();
  await cw.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await cw.end();
});

test('applies migrations in order, records them and skips them on rerun', async () => {
  const ids = ['001-baseline', '002-value'];
  expect(await runMigrations(moduleFixture)).toEqual(ids);
  expect(await appliedIds(moduleFixture)).toEqual(ids);
  expect(await runMigrations(moduleFixture)).toEqual([]);
  expect((await pool.query('SELECT value FROM migtest_values')).rows).toEqual([{ value: 'second' }]);
});

test('rolls back the failed migration and keeps earlier successful migrations', async () => {
  const failing = {
    ...moduleFixture,
    migrations: [
      moduleFixture.migrations[0],
      {
        id: '002-failure',
        async up(db) {
          await db.query('CREATE TABLE migtest_partial (id INTEGER)');
          throw new Error('migration failed');
        },
      },
    ],
  };
  await expect(runMigrations(failing)).rejects.toThrow('migration failed');
  expect(await appliedIds(failing)).toEqual(['001-baseline']);
  await expect(pool.query('SELECT id FROM migtest_partial')).rejects.toMatchObject({ code: '42P01' });
});

test('stamps all migrations without running them', async () => {
  await stampMigrations(moduleFixture);
  await stampMigrations(moduleFixture);
  expect(await appliedIds(moduleFixture)).toEqual(['001-baseline', '002-value']);
  await expect(pool.query('SELECT value FROM migtest_values')).rejects.toMatchObject({ code: '42P01' });
});

test('reports all migrations pending before the tracking table exists without creating it', async () => {
  expect(await pendingMigrations(moduleFixture)).toEqual(moduleFixture.migrations);
  await expect(pool.query('SELECT id FROM schema_migrations')).rejects.toMatchObject({ code: '42P01' });
});

test('concurrent runs apply each migration exactly once', async () => {
  const results = await Promise.all([runMigrations(moduleFixture), runMigrations(moduleFixture)]);
  expect(results.flat().sort()).toEqual(['001-baseline', '002-value']);
  expect((await pool.query('SELECT value FROM migtest_values')).rows).toEqual([{ value: 'second' }]);
});

test('backs up once for a module with pending migrations and skips the backup on rerun', async () => {
  const backupDir = await mkdtemp(path.join(os.tmpdir(), 'migration-backup-'));
  const execFile = jest.fn((command, args, done) => done(null, '', ''));
  try {
    await runMigrations(moduleFixture, { backupDir, label: 'abc1234', execFile });
    await runMigrations(moduleFixture, { backupDir, label: 'abc1234', execFile });
    expect(execFile).toHaveBeenCalledTimes(1);
    const [dump] = await readdir(backupDir);
    expect(dump).toMatch(/^migtest-abc1234-.*\.dump$/);
    expect(execFile).toHaveBeenCalledWith(
      'pg_dump', ['-Fc', '--no-owner', '-f', path.join(backupDir, dump), process.env.CW_DATABASE_URL],
      expect.any(Function)
    );
  } finally {
    await rm(backupDir, { recursive: true, force: true });
  }
});

test('a failed backup leaves migrations pending and discards the incomplete dump', async () => {
  const backupDir = await mkdtemp(path.join(os.tmpdir(), 'migration-backup-'));
  const execFile = jest.fn((command, args, done) => done(new Error('backup failed')));
  try {
    await expect(runMigrations(moduleFixture, { backupDir, execFile })).rejects.toThrow('Could not back up migtest');
    expect(await appliedIds(moduleFixture)).toEqual([]);
    expect(await readdir(backupDir)).toEqual([]);
    await expect(pool.query('SELECT value FROM migtest_values')).rejects.toMatchObject({ code: '42P01' });
  } finally {
    await rm(backupDir, { recursive: true, force: true });
  }
});

test('records the backup and only the migrations that committed when a later migration fails', async () => {
  const backupDir = await mkdtemp(path.join(os.tmpdir(), 'migration-manifest-'));
  const manifest = path.join(backupDir, 'manifest.json');
  const execFile = jest.fn((command, args, done) => done(null, '', ''));
  const { initializeManifest, readManifest } = require('../migrationManifest');
  const failing = {
    ...moduleFixture,
    migrations: [
      moduleFixture.migrations[0],
      {
        id: '002-failure',
        async up(db) {
          await db.query('DROP TABLE migtest_values');
          throw new Error('migration failed');
        },
      },
    ],
  };
  try {
    await initializeManifest(manifest, 'abc1234');
    await expect(runMigrations(failing, { backupDir, label: 'abc1234', manifest, execFile }))
      .rejects.toThrow('migration failed');
    const [backup] = (await readdir(backupDir)).filter((file) => file.endsWith('.dump'));
    expect(await readManifest(manifest)).toEqual({
      sha: 'abc1234',
      modules: [{
        module: 'migtest',
        envVar: 'CW_DATABASE_URL',
        backup: path.join(backupDir, backup),
        applied: ['001-baseline'],
      }],
    });
  } finally {
    await rm(backupDir, { recursive: true, force: true });
  }
});

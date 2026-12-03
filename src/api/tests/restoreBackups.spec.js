const { execFile, spawnSync } = require('node:child_process');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { Client } = require('pg');
const assertLocalDatabase = require('../../../tests/support/assertLocalDatabase');
const { createPool } = require('../createPool');
const { initializeManifest, readManifest, writeManifest } = require('../migrationManifest');
const { runMigrations, stampMigrations } = require('../migrations');

const tools = ['pg_dump', 'pg_restore', 'psql'];
const missing = tools.filter((tool) => spawnSync(tool, ['--version']).error?.code === 'ENOENT');
const suite = missing.length ? describe.skip : describe;
if (missing.length) console.log(`Skipping database restore tests: missing ${missing.join(', ')}`);

suite('restore-backups', () => {
  const script = path.resolve(__dirname, '../../../scripts/restore-backups.js');
  const name = `migtest_restore_${process.pid}`;
  const envVar = 'MIGTEST_RESTORE_DATABASE_URL';
  const url = new URL(process.env.CW_DATABASE_URL);
  url.pathname = `/${name}`;
  const maintenance = new URL(url);
  maintenance.pathname = '/postgres';
  const admin = new Client({ connectionString: maintenance.toString() });
  const pool = createPool('migtest_restore', url.toString());
  const baseline = {
    name: 'migtest_restore',
    envVar,
    pool,
    migrations: [{ id: '001-baseline' }],
  };
  let backupDir;
  let manifest;
  let databaseCreated = false;
  let originalUrl;

  beforeAll(async () => {
    originalUrl = process.env[envVar];
    process.env[envVar] = url.toString();
    assertLocalDatabase(envVar);
    await admin.connect();
    await admin.query(`CREATE DATABASE ${name}`);
    databaseCreated = true;
  });

  beforeEach(async () => {
    backupDir = await mkdtemp(path.join(os.tmpdir(), 'restore-test-'));
    manifest = path.join(backupDir, 'manifest.json');
    await pool.query(`
      DROP SCHEMA IF EXISTS public CASCADE;
      DROP SCHEMA IF EXISTS auxiliary CASCADE;
      CREATE SCHEMA public;
      CREATE TABLE original (id INTEGER PRIMARY KEY, label TEXT);
      INSERT INTO original VALUES (1, 'before deploy');
    `);
    await stampMigrations(baseline);
    await initializeManifest(manifest, 'abc1234');
  });

  afterEach(async () => {
    await rm(backupDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    try {
      await pool.end();
      if (databaseCreated) await admin.query(`DROP DATABASE ${name}`);
    } finally {
      await admin.end();
      if (originalUrl === undefined) delete process.env[envVar];
      else process.env[envVar] = originalUrl;
    }
  });

  async function migrate() {
    await runMigrations({
      ...baseline,
      migrations: [
        ...baseline.migrations,
        {
          id: '002-change',
          up: (db) => db.query('ALTER TABLE original DROP COLUMN label; CREATE TABLE added (id INTEGER)'),
        },
      ],
    }, { backupDir, label: 'abc1234', manifest });
  }

  function restore() {
    return promisify(execFile)(process.execPath, [script, manifest], {
      env: { ...process.env, [envVar]: url.toString() }, timeout: 30000,
    });
  }

  async function expectMigratedSchema() {
    expect((await pool.query('SELECT * FROM original')).rows).toEqual([{ id: 1 }]);
    expect((await pool.query("SELECT to_regclass('public.added') AS added")).rows[0].added).toBe('added');
    expect((await pool.query('SELECT id FROM schema_migrations ORDER BY id')).rows).toEqual([
      { id: '001-baseline' }, { id: '002-change' },
    ]);
  }

  test('restores dropped columns, rows and tracking data, and removes new tables', async () => {
    const stamps = (await pool.query('SELECT * FROM schema_migrations')).rows;
    await migrate();
    const { stdout } = await restore();
    expect(stdout).toContain('Restored databases: migtest_restore');
    expect((await pool.query('SELECT * FROM original')).rows).toEqual([{ id: 1, label: 'before deploy' }]);
    expect((await pool.query("SELECT to_regclass('public.added') AS added")).rows[0].added).toBeNull();
    expect((await pool.query('SELECT * FROM schema_migrations')).rows).toEqual(stamps);
  });

  test('restores in reverse order when two modules have backups of the same database', async () => {
    await migrate();
    await runMigrations({
      ...baseline,
      name: 'migtest_second',
      migrations: [{ id: '001-later', up: (db) => db.query('CREATE TABLE later (id INTEGER)') }],
    }, { backupDir, label: 'abc1234', manifest });
    const { stdout } = await restore();
    expect(stdout).toContain('Restored databases: migtest_second, migtest_restore');
    expect((await pool.query('SELECT * FROM original')).rows).toEqual([{ id: 1, label: 'before deploy' }]);
    expect((await pool.query("SELECT to_regclass('public.added') AS added, to_regclass('public.later') AS later")).rows)
      .toEqual([{ added: null, later: null }]);
  });

  test('ignores a backup with no applied migrations', async () => {
    await migrate();
    const contents = await readManifest(manifest);
    contents.modules[0].applied = [];
    await writeManifest(manifest, contents);
    const { stdout } = await restore();
    expect(stdout).toContain('No databases to restore');
    await expectMigratedSchema();
  });

  test('uses the tracking table to resolve a commit interrupted before recording it', async () => {
    await migrate();
    const contents = await readManifest(manifest);
    const [entry] = contents.modules;
    entry.inFlight = entry.applied.pop();
    await writeManifest(manifest, contents);
    await expect(restore()).resolves.toMatchObject({ stdout: expect.stringContaining('Restored databases:') });
    expect((await pool.query('SELECT * FROM original')).rows).toEqual([{ id: 1, label: 'before deploy' }]);
  });

  test('rejects a corrupt archive without changing the database', async () => {
    await migrate();
    const { modules: [entry] } = await readManifest(manifest);
    await writeFile(entry.backup, 'invalid archive');
    await expect(restore()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('pg_restore: error:') });
    await expectMigratedSchema();
  });

  test('rolls back the public schema replacement when replaying SQL fails', async () => {
    // This schema exists both in the dump and in the live database, so replay
    // fails on CREATE SCHEMA after the public schema has already been dropped.
    await pool.query('CREATE SCHEMA auxiliary');
    await migrate();
    await expect(restore()).rejects.toMatchObject({
      code: 1, stderr: expect.stringContaining('schema "auxiliary" already exists'),
    });
    await expectMigratedSchema();
  });
});

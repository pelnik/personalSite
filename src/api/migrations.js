const { execFile } = require('node:child_process');
const { mkdir, open, readdir, unlink } = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { CHECK_TIMEOUT_MS, timeout } = require('./checkDatabases');
const { readManifest, writeManifest } = require('./migrationManifest');

const MODULES = [
  {
    name: 'auth',
    envVar: 'AUTH_DATABASE_URL',
    get pool() { return require('./auth/db/client'); },
    migrations: require('./auth/db/migrations'),
  },
  {
    name: 'cw',
    envVar: 'CW_DATABASE_URL',
    get pool() { return require('./cw/db/client'); },
    migrations: require('./cw/db/migrations'),
  },
  {
    name: 'deals',
    envVar: 'DEALS_DATABASE_URL',
    get pool() { return require('./deals/db/client'); },
    migrations: require('./deals/db/migrations'),
  },
  {
    name: 'juicebox',
    envVar: 'DATABASE_URL',
    get pool() { return require('./juicebox/db').client; },
    migrations: require('./juicebox/db/migrations'),
  },
  {
    name: 'fitness',
    envVar: 'FITNESS_DATABASE_URL',
    get pool() { return require('./fitness-tracker/db/client'); },
    migrations: require('./fitness-tracker/db/migrations'),
  },
  {
    name: 'scents',
    envVar: 'SCENTS_DATABASE_URL',
    get pool() { return require('./scents/db/client'); },
    migrations: require('./scents/db/migrations'),
  },
];

function getModule(module) {
  if (typeof module !== 'string') return module;
  const entry = MODULES.find(({ name }) => name === module);
  if (!entry) throw new Error(`Unknown migration module: ${module}`);
  return entry;
}

async function transaction(pool, work) {
  const db = await pool.connect();
  let rollbackError;
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await db.query('ROLLBACK');
    } catch (rollbackFailure) {
      rollbackError = rollbackFailure;
    }
    throw error;
  } finally {
    db.release(rollbackError);
  }
}

async function createMigrationsTable(db) {
  // Serialize the initial CREATE TABLE even when modules share a database.
  await db.query("SELECT pg_advisory_xact_lock(hashtext('schema_migrations'))");
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      module TEXT NOT NULL,
      id TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (module, id)
    )
  `);
}

async function ensureMigrationsTable(pool) {
  await transaction(pool, createMigrationsTable);
}

async function appliedIds(module) {
  const { name, pool } = getModule(module);
  try {
    const { rows } = await pool.query('SELECT id FROM schema_migrations WHERE module = $1 ORDER BY id', [name]);
    return rows.map(({ id }) => id);
  } catch (error) {
    if (error.code === '42P01') return [];
    throw error;
  }
}

async function pendingMigrations(module) {
  const entry = getModule(module);
  const applied = await appliedIds(entry);
  return entry.migrations.filter(({ id }) => !applied.includes(id));
}

async function backupDatabase({ name, envVar }, backupDir, label, dump) {
  const connectionString = process.env[envVar];
  if (!connectionString) throw new Error(`${envVar} is required to back up ${name}`);
  if (!/^[a-zA-Z0-9]+$/.test(label)) throw new Error('Invalid migration backup label');

  await mkdir(backupDir, { mode: 0o700, recursive: true });
  const timestamp = new Date().toISOString().replaceAll(':', '');
  const file = path.join(backupDir, `${name}-${label}-${timestamp}.dump`);
  const handle = await open(file, 'wx', 0o600);
  await handle.close();
  try {
    await promisify(dump)('pg_dump', ['-Fc', '--no-owner', '-f', file, connectionString]);
  } catch (error) {
    await unlink(file);
    const details = error.stderr?.trim().replaceAll(connectionString, '[database URL]') || error.code || 'unknown error';
    throw new Error(`Could not back up ${name}: ${details}`, { cause: error });
  }

  const backups = (await readdir(backupDir))
    .filter((file) => file.startsWith(`${name}-`) && file.endsWith('.dump'))
    .sort((a, b) => b.slice(-27).localeCompare(a.slice(-27)));
  await Promise.all(backups.slice(5).map((file) => unlink(path.join(backupDir, file))));
  return file;
}

async function runMigrations(module, {
  backupDir, label = 'local', manifest, execFile: dump = execFile, onApplied,
} = {}) {
  const entry = getModule(module);
  const { name, pool } = entry;
  const pending = await pendingMigrations(entry);
  if (!pending.length) return [];
  const backup = backupDir && await backupDatabase(entry, backupDir, label, dump);
  let contents;
  let record;
  if (backup && manifest) {
    contents = await readManifest(manifest);
    record = { module: name, envVar: entry.envVar, backup, applied: [] };
    contents.modules.push(record);
    await writeManifest(manifest, contents);
  }
  await ensureMigrationsTable(pool);

  const applied = [];
  for (const migration of pending) {
    const ran = await transaction(pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('schema_migrations:' || $1))", [name]);
      const { rowCount } = await db.query(
        'SELECT 1 FROM schema_migrations WHERE module = $1 AND id = $2', [name, migration.id]
      );
      if (rowCount) return false;

      await migration.up(db);
      await db.query('INSERT INTO schema_migrations (module, id) VALUES ($1, $2)', [name, migration.id]);
      if (record) {
        // Persist the id before COMMIT so recovery can resolve an interrupted commit.
        record.inFlight = migration.id;
        await writeManifest(manifest, contents);
      }
      return true;
    });
    if (ran) {
      applied.push(migration.id);
      if (record) {
        record.applied.push(migration.id);
        delete record.inFlight;
        await writeManifest(manifest, contents);
      }
      onApplied?.(name, migration.id);
    }
  }

  return applied;
}

async function stampMigrations(module, db) {
  const { name, pool, migrations } = getModule(module);
  async function stamp(connection) {
    await createMigrationsTable(connection);
    await connection.query(
      'INSERT INTO schema_migrations (module, id) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING',
      [name, migrations.map(({ id }) => id)],
    );
  }
  if (db) await stamp(db);
  else await transaction(pool, stamp);
}

async function migrateAll(options) {
  const applied = {};
  for (const module of MODULES) {
    applied[module.name] = await runMigrations(module, options);
  }
  return applied;
}

async function pendingAll() {
  return Object.fromEntries(await Promise.all(MODULES.map(async (module) => [
    module.name,
    (await pendingMigrations(module)).map(({ id }) => id),
  ])));
}

async function checkSchemas(names) {
  return Object.fromEntries(await Promise.all(names.map(async (name) => {
    try {
      const pending = await Promise.race([pendingMigrations(name), timeout(CHECK_TIMEOUT_MS)]);
      return [name, pending.length ? 'pending' : 'ok'];
    } catch (error) {
      console.error(`Health check: ${name} schema check failed:`, error.message);
      return [name, 'error'];
    }
  })));
}

module.exports = {
  MODULES, transaction, ensureMigrationsTable, appliedIds, pendingMigrations, runMigrations,
  stampMigrations, migrateAll, pendingAll, checkSchemas,
};

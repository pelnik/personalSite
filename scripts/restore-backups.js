require('dotenv').config();
const { execFile, spawn } = require('node:child_process');
const { createWriteStream } = require('node:fs');
const { mkdtemp, open, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { promisify } = require('node:util');
const { createPool, endAllPools } = require('../src/api/createPool');
const { readManifest } = require('../src/api/migrationManifest');
const { appliedIds } = require('../src/api/migrations');

function completed(child, command) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} failed (${signal ?? code})`));
    });
  });
}

async function restoreDatabase(backup, url) {
  const scratch = await mkdtemp(path.join(os.tmpdir(), 'ps-restore-'));
  try {
    const toc = path.join(scratch, 'archive.list');
    const sql = path.join(scratch, 'restore.sql');
    const { stdout: list } = await promisify(execFile)('pg_restore', ['--list', backup]);
    // Remove only the archive's public schema creation entry, never its data or comments.
    const entries = list.split('\n').filter((line) => !/^\d+; \d+ \d+ SCHEMA - public(?:\s|$)/.test(line));
    await writeFile(toc, entries.join('\n'), { mode: 0o600 });
    await writeFile(sql, 'DROP SCHEMA public CASCADE;\nCREATE SCHEMA public;\n', { mode: 0o600 });

    const archive = spawn('pg_restore', ['--no-owner', '--no-acl', '--use-list', toc, '-f', '-', backup], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    // Decode the full archive before psql starts. A failed producer must never
    // let psql commit an incomplete SQL stream.
    await Promise.all([
      completed(archive, 'pg_restore'),
      pipeline(archive.stdout, createWriteStream(sql, { flags: 'a' })),
    ]);

    const input = await open(sql);
    try {
      const psql = spawn('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-d', url, '-f', '-'], {
        stdio: [input.fd, 2, 2],
      });
      await completed(psql, 'psql');
    } finally {
      await input.close();
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

async function restoreBackups(file) {
  const { modules } = await readManifest(file);
  const candidates = modules.filter(({ applied, inFlight }) => applied.length || inFlight).reverse();
  const restored = [];
  try {
    for (const entry of candidates) {
      const { module: name, envVar, backup, applied, inFlight } = entry;
      const url = process.env[envVar];
      if (!url) throw new Error(`${envVar} is required to restore ${name}`);
      if (!applied.length && inFlight) {
        const pool = createPool(`restore-${name}`, url);
        if (!(await appliedIds({ name, pool })).includes(inFlight)) continue;
      }
      await restoreDatabase(backup, url);
      restored.push(name);
    }
  } catch (error) {
    const remaining = candidates.filter(({ module }) => !restored.includes(module)).map(({ module }) => module);
    console.error(`Restored: ${restored.join(', ') || 'none'}. Restore incomplete for: ${remaining.join(', ')}.`);
    throw error;
  }
  console.log(restored.length ? `Restored databases: ${restored.join(', ')}.` : 'No databases to restore.');
}

(async () => {
  try {
    const [, , file] = process.argv;
    if (!file) throw new Error('Usage: npm run restore-backups -- <manifest>');
    await restoreBackups(file);
  } catch (error) {
    // The psql error from completed() contains its exit status, with no connection URL.
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await endAllPools();
  }
})();

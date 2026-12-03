const { mkdir, readFile, rename, writeFile } = require('node:fs/promises');
const path = require('node:path');

async function readManifest(file) {
  const contents = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(contents.modules)) throw new Error('Invalid migration manifest');
  return contents;
}

async function writeManifest(file, contents) {
  const temporary = `${file}.tmp`;
  await writeFile(temporary, JSON.stringify(contents, null, 2) + '\n', { mode: 0o600 });
  await rename(temporary, file);
}

async function initializeManifest(file, sha) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  await writeManifest(file, { sha, modules: [] });
}

module.exports = { readManifest, writeManifest, initializeManifest };

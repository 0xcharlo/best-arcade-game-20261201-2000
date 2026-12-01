// ── EMBER CORE · entry hand-in for best-arcade-game-20261201-2000 ─────────
// Node 22, standard library only. The game is this directory's game/
// folder — plain static files a desktop browser loads offline — plus
// screenshots/ of the game itself. This program copies both to /output
// and writes /output/dossier.json with the vendored make.fun library,
// exactly as the kit's starter does.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for
// /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the others refuse an entry the scorer would refuse, so they are set to
// the same limits the scorer enforces.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Copy the game and its screenshots into the output directory. */
function stageEntry(): void {
  mkdirSync(OUTPUT, { recursive: true });
  cpSync(join(ROOT, 'game'), join(OUTPUT, 'game'), { recursive: true });
  mkdirSync(join(OUTPUT, 'screenshots'), { recursive: true });
  if (existsSync(join(ROOT, 'screenshots'))) {
    cpSync(join(ROOT, 'screenshots'), join(OUTPUT, 'screenshots'), { recursive: true });
  }
}

/**
 * Walk a directory tree and collect every file with its byte size, so the
 * refusal report can check the game folder against the caps itself.
 * Symlinks and special files are reported, never followed.
 */
function listGameFiles(
  dir: string,
  rel: string,
  found: string[],
  files: { path: string; bytes: number }[],
): void {
  let items;
  try {
    items = readdirSync(dir, { withFileTypes: true });
  } catch {
    found.push(`dossier: ${rel} cannot be read`);
    return;
  }
  for (const item of items) {
    const relPath = rel === '' ? item.name : `${rel}/${item.name}`;
    const fullPath = join(dir, item.name);
    if (Buffer.byteLength(relPath) > GAME_PATH_MAX_BYTES) {
      found.push(`dossier cap: game/${relPath} is a path of ${formatNumber(Buffer.byteLength(relPath))} bytes (max ${formatNumber(GAME_PATH_MAX_BYTES)})`);
    }
    const stat = lstatSync(fullPath);
    if (stat.isDirectory()) listGameFiles(fullPath, relPath, found, files);
    else if (stat.isFile()) files.push({ path: relPath, bytes: stat.size });
    else found.push(`dossier: game/${relPath} is a symbolic link or special file`);
  }
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

/** Check the staged game folder against the caps, one line per problem. */
function checkGameFolder(dir: string, caps: DossierCaps, found: string[]): void {
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
    return;
  }
  const files: { path: string; bytes: number }[] = [];
  listGameFiles(gameDir, '', found, files);
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  if (files.length > caps.game_max_files) {
    found.push(`dossier cap: game/ has ${formatNumber(files.length)} files and directories (max ${formatNumber(caps.game_max_files)})`);
  }
  if (totalBytes > caps.game_max_bytes) {
    found.push(`dossier cap: game/'s files come to ${formatNumber(totalBytes)} bytes (max ${formatNumber(caps.game_max_bytes)})`);
  }
  const index = files.find((file) => file.path === 'index.html');
  if (!index) {
    found.push('dossier: game/index.html is missing');
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${formatNumber(index.bytes)} bytes (max ${formatNumber(INDEX_HTML_MAX_BYTES)})`);
  }
}

/** Check the staged screenshots folder against the caps. */
function checkShotsFolder(dir: string, caps: DossierCaps, found: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
    return;
  }
  const names = readdirSync(shotsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (names.length === 0) found.push('dossier: screenshots/ holds no image');
  if (names.length > maxShots) {
    found.push(`dossier cap: screenshots/ has ${formatNumber(names.length)} files (max ${formatNumber(maxShots)})`);
  }
  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(join(shotsDir, name)).size;
    if (bytes > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} is ${formatNumber(bytes)} bytes (max ${formatNumber(maxShotBytes)})`);
    }
  }
}

/**
 * Every refusal buildDossier would make of the output dir, one line each.
 * buildDossier itself stops at the first, so this walks the tree and lists
 * them all, to make a local failure readable before submitting.
 */
function describeRefusals(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  checkGameFolder(dir, caps, found);
  checkShotsFolder(dir, caps, found);
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

stageEntry();

try {
  writeFileSync(join(OUTPUT, 'dossier.json'), buildDossier(OUTPUT, CAPS));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(describeRefusals(OUTPUT, CAPS, err));
  process.exitCode = 1;
}

// EMBER CORE — entry hand-in for best-arcade-game-20261201-2000 (Node 22,
// standard library only). The game is this directory's game/ folder, plain
// static files a desktop browser loads offline, plus screenshots/ of the game
// itself. This program copies both to /output and writes /output/dossier.json
// with the vendored make.fun library, exactly as the kit's starter does.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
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

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(dossierRefusalReport(out, caps, err));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the output dir, one line each.
 * buildDossier itself stops at the first, so this walks the tree and lists
 * them all, to make a local failure readable before submitting.
 */
function dossierRefusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const walk = (path: string, rel: string, entries: { path: string; bytes: number }[]) => {
    let items;
    try {
      items = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${rel} cannot be read`);
      return;
    }
    for (const item of items) {
      const p = rel === '' ? item.name : `${rel}/${item.name}`;
      const full = join(path, item.name);
      if (Buffer.byteLength(p) > GAME_PATH_MAX_BYTES) {
        found.push(`dossier cap: game/${p} is a path of ${n(Buffer.byteLength(p))} bytes (max ${n(GAME_PATH_MAX_BYTES)})`);
      }
      const st = lstatSync(full);
      if (st.isDirectory()) walk(full, p, entries);
      else if (st.isFile()) entries.push({ path: p, bytes: st.size });
      else found.push(`dossier: game/${p} is a symbolic link or special file`);
    }
  };

  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    const entries: { path: string; bytes: number }[] = [];
    walk(gameDir, '', entries);
    const total = entries.reduce((sum, f) => sum + f.bytes, 0);
    if (entries.length > caps.game_max_files) {
      found.push(`dossier cap: game/ has ${n(entries.length)} files and directories (max ${n(caps.game_max_files)})`);
    }
    if (total > caps.game_max_bytes) {
      found.push(`dossier cap: game/'s files come to ${n(total)} bytes (max ${n(caps.game_max_bytes)})`);
    }
    const index = entries.find((f) => f.path === 'index.html');
    if (!index) found.push('dossier: game/index.html is missing');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)})`);
    }
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(join(shotsDir, name)).size;
      if (bytes > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      }
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

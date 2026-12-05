// Homophone Heist — make.fun entry (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library, no
// network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library (vendor/makefun-game.ts, copied unchanged from the kit).
//
// Serve it locally with `node serve.ts` (or any static server on game/),
// then open http://localhost:8080. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { closeSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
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

// The gate scorer's caps, as the kit's reference/gate.json gives them: only
// text_max_bytes shapes the dossier's bytes; the rest refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; game/
// over 993 entries or 48 MiB in all, or a path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every reason buildDossier would refuse this entry, one line each. */
function dossierProblems(): string[] {
  const found: string[] = [];
  const gameDir = join(out, 'game');
  const shotsDir = join(out, 'screenshots');
  let entries = 0;
  let bytes = 0;
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
        found.push(`dossier cap: game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${caps.game_path_max_bytes})`);
      }
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full, path);
      else if (entry.isFile()) bytes += lstatSync(full).size;
      else found.push(`dossier: game/${path} is a symbolic link or special file`);
    }
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else {
    walk(gameDir, '');
    if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${entries} files and directories (max ${caps.game_max_files})`);
    if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ comes to ${bytes} bytes (max ${caps.game_max_bytes})`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  }
  if (!existsSync(shotsDir)) found.push('dossier: screenshots/ is missing');
  else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${DOSSIER_MAX_IMAGES})`);
    }
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES)) {
        found.push(`dossier cap: screenshots/${name} is ${size} bytes (max ${DOSSIER_MAX_BYTES})`);
      }
      // A screenshot is a whole PNG or JPEG: check the magic bytes, as the
      // gate does, so a stray file is caught here instead of at submission.
      const fd = openSync(join(shotsDir, name), 'r');
      const head = Buffer.alloc(8);
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = dossierProblems();
  console.error('main.ts: no dossier.json written: buildDossier refuses this entry:');
  for (const line of problems) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}

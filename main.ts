// SECOND CAST — The Lake Remembers, handed in for the fishing bounty.
//
// The playable game lives in game/ as plain static files (index.html plus
// two ES modules, no library, no network). This program's only job is to
// stage that folder and the screenshots into the output directory and to
// write dossier.json with the vendored make.fun library, so the judge
// reads exactly what a player would open in desktop Chrome.
//
// Run it the way the grader does, with a local stand-in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// --- pre-flight: refuse early, in plain words, if the entry is incomplete.
const problems: string[] = [];
const need = (rel: string, what: string) => {
  if (!existsSync(join(here, rel))) problems.push(`missing ${rel} (${what})`);
};
need('game/index.html', 'the page a browser opens');
need('game/src/game.js', 'the game itself');
need('game/src/data.js', '36 species, 8 waters, 24 contracts, 12 upgrades');
need('vendor/makefun-game.ts', 'the kit library, copied unchanged');

const shotDir = join(here, 'screenshots');
const shots = existsSync(shotDir)
  ? readdirSync(shotDir).filter((n) => !n.startsWith('.')).sort()
  : [];
if (shots.length < 3 || shots.length > 4) {
  problems.push(`screenshots/ holds ${shots.length} files; the bounty wants 3 or 4`);
}
for (const name of shots) {
  const bytes = statSync(join(shotDir, name)).size;
  if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes, over the 256 KiB cap`);
  if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG`);
}
if (problems.length > 0) {
  console.error('SECOND CAST cannot be handed in yet:');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

// --- stage game/ and screenshots/ exactly as they sit beside this file.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotDir, join(out, 'screenshots'), { recursive: true });

// Caps mirror the scorer's gate: dossier text budget, at most four
// screenshots of 256 KiB, and the game tree limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

let dossier: Uint8Array;
try {
  dossier = buildDossier(out, caps);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('buildDossier refused this entry: ' + err.message);
    console.error('Fix the named file, then run main.ts again locally before submitting.');
    process.exit(1);
  }
  throw err;
}
writeFileSync(join(out, 'dossier.json'), dossier);

// --- read back what was written: a dossier that does not parse, or that
// lost the cover screenshot on the way, is worse than no dossier at all.
const written = readFileSync(join(out, 'dossier.json'));
if (!written.equals(Buffer.from(dossier))) {
  console.error('dossier.json read-back differs from what buildDossier produced');
  process.exit(1);
}
JSON.parse(written.toString('utf8'));
const stagedShots = readdirSync(join(out, 'screenshots')).sort();
if (stagedShots.join(',') !== shots.join(',')) {
  console.error(`staged screenshots (${stagedShots}) do not match the repo (${shots})`);
  process.exit(1);
}
if (!existsSync(join(out, 'game', 'index.html'))) {
  console.error('staged output is missing game/index.html');
  process.exit(1);
}

console.log(
  `SECOND CAST staged: game/ + ${shots.length} screenshots (${shots.join(', ')}), ` +
  `dossier.json ${written.length} bytes. Release it. Meet it again bigger.`,
);

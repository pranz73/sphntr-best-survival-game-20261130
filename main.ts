// Emberfall Vale — build script. Copies game/ and screenshots/ into the
// output directory and writes a deterministic dossier.json via the
// make.fun library (vendor/makefun-game.ts, copied byte-for-byte).
// Node 22, standard library only. Run: node main.ts
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = resolve(fileURLToPath(import.meta.url), '..');
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || join(here, 'out'));

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`dossier written to ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);

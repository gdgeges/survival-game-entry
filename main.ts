// Twilight Grove — hand-in program.
//
// Running this file is the whole delivery. It mirrors the playable game and
// its screenshots into the output directory, then asks the vendored make.fun
// library to describe exactly those files and writes the result beside them
// as dossier.json. In the grader the repository sits read-only at /bot and
// MAKEFUN_OUTPUT_DIR names the writable /output; anywhere else the variable
// simply points at whatever directory should receive the hand-in.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The sealed gate's published limits, passed through so the dossier written
// here is byte for byte the one the gate builds from the same tree: source
// text capped at 160 KiB, at most four screenshots of 256 KiB apiece, and a
// game tree of at most 993 entries, 48 MiB in all, no path over 1000 bytes.
const GATE_LIMITS = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

// The game's home is the folder this file lives in, never the caller's
// working directory, so the hand-in works from any cwd.
const homeDir = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
for (const part of ['game', 'screenshots']) {
  cpSync(join(homeDir, part), join(outDir, part), { recursive: true });
}

// Describe the copies just delivered, not the originals, so the dossier is a
// picture of the hand-in itself.
const dossierBytes = buildDossier(outDir, GATE_LIMITS);
writeFileSync(join(outDir, 'dossier.json'), dossierBytes);

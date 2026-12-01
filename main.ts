// Twilight Grove - make.fun hand-in program.
//
// Runs under Node 22 with no build step and no dependencies beyond the
// standard library (this file is erasable TypeScript). It copies the game
// and its screenshots into the output directory and writes the dossier
// that the bounty's scorer expects, using the kit's own buildDossier so
// the bytes match what the scorer computes from the same files.
//
// Output directory: $MAKEFUN_OUTPUT_DIR when set, otherwise /output.
// Running it twice over the same entry produces byte-identical output.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier } from './vendor/makefun-game.ts';

/** The directory this program lives in: the root of the entry. */
const entryDir = dirname(fileURLToPath(import.meta.url));

/** Where the grader wants the finished entry. */
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The caps from the bounty's gate, passed whole to buildDossier. */
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

/** Copy one top-level part of the entry (game/ or screenshots/) across. */
function copyPart(name: string): void {
  const from = join(entryDir, name);
  const to = join(outputDir, name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyPart('game');
  copyPart('screenshots');
  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`twilight-grove: wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
}

try {
  main();
} catch (err) {
  console.error(`twilight-grove: refused: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}

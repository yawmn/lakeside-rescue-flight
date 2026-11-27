// main.ts — handoff program for the Lakeside Rescue entry.
// Reads the game out of this repository (game/ + screenshots/), writes it to
// the grader's output directory, and writes /output/dossier.json with the
// kit's own buildDossier so the judge reads exactly what was handed in.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output. Every file is
// written directly to its final path (no temp files inside /output) and left
// at mode 0644, and two runs over the same tree produce a byte-identical
// dossier.json.
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty (see RULES.txt / competition.yaml).
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

type Listed = { rel: string; bytes: number };

function listTree(dir: string, base: string): Listed[] {
  const found: Listed[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) found.push(...listTree(full, base));
    else if (st.isFile()) found.push({ rel: relative(base, full), bytes: st.size });
  }
  return found;
}

function copyTree(srcDir: string, dstDir: string): Listed[] {
  const files = listTree(srcDir, srcDir);
  for (const f of files) {
    const src = join(srcDir, f.rel);
    const dst = join(dstDir, f.rel);
    mkdirSync(join(dst, '..'), { recursive: true });
    copyFileSync(src, dst);
    chmodSync(dst, 0o644);
  }
  return files;
}

function run(): void {
  mkdirSync(OUT, { recursive: true });

  const gameFiles = copyTree(join(REPO, 'game'), join(OUT, 'game'));
  if (gameFiles.length > CAPS.game_max_files) {
    throw new Error(`game/ holds ${gameFiles.length} files, cap is ${CAPS.game_max_files}`);
  }
  const gameBytes = gameFiles.reduce((sum, f) => sum + f.bytes, 0);
  if (gameBytes > CAPS.game_max_bytes) {
    throw new Error(`game/ is ${gameBytes} bytes, cap is ${CAPS.game_max_bytes}`);
  }

  let shotFiles: Listed[] = [];
  if (existsSync(join(REPO, 'screenshots'))) {
    shotFiles = copyTree(join(REPO, 'screenshots'), join(OUT, 'screenshots'));
  }
  if (shotFiles.length > CAPS.screenshots.max) {
    throw new Error(`${shotFiles.length} screenshots, cap is ${CAPS.screenshots.max}`);
  }
  for (const f of shotFiles) {
    if (f.bytes > CAPS.screenshots.max_bytes) {
      throw new Error(`screenshot ${f.rel} is ${f.bytes} bytes, cap is ${CAPS.screenshots.max_bytes}`);
    }
  }

  const dossierPath = join(OUT, 'dossier.json');
  const dossier = buildDossier(OUT, CAPS);
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);

  console.log(
    `lakeside-rescue: game ${gameFiles.length} files / ${gameBytes} bytes, ` +
      `screenshots ${shotFiles.length}, dossier ${dossier.length} bytes -> ${OUT}`,
  );
}

run();

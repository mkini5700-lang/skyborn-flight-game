// Skyborn: Island Courier - hand-in program (Node 22, standard library only).
//
// The game is this repository's game/ folder: plain static files a desktop
// browser loads offline (game/index.html plus classic scripts, no library
// and no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output - or to MAKEFUN_OUTPUT_DIR
// outside the grader - and writes dossier.json there with buildDossier
// from the vendored make.fun library, unchanged. Before copying, it checks
// the obvious failure modes itself (missing page, wrong screenshot count,
// an oversized screenshot) so a local run says plainly what to fix instead
// of failing deep inside the dossier builder.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse, so passing them here
// makes a local run fail exactly where the gate would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function preflightProblems(): string[] {
  const problems: string[] = [];
  const indexHtml = join(repoDir, 'game', 'index.html');
  if (!existsSync(indexHtml)) {
    problems.push('game/index.html is missing (the page a browser opens)');
  }
  const shotsDir = join(repoDir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds 3 or 4 renders, the first by name the cover)');
    return problems;
  }
  const shots = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (shots.length < 3 || shots.length > caps.screenshots.max) {
    problems.push(`screenshots/ holds ${shots.length} images (want 3 or ${caps.screenshots.max})`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > caps.screenshots.max_bytes) {
      problems.push(`screenshots/${name} is ${bytes} bytes (max ${caps.screenshots.max_bytes})`);
    }
    if (!/\.(png|jpe?g)$/i.test(name)) {
      problems.push(`screenshots/${name} is not a PNG or JPEG`);
    }
  }
  return problems;
}

const problems = preflightProblems();
if (problems.length > 0) {
  for (const problem of problems) console.error('skyborn: ' + problem);
  process.exitCode = 1;
} else {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

  try {
    const dossier = buildDossier(outputDir, caps);
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
    const shots = readdirSync(join(outputDir, 'screenshots')).sort();
    console.log(
      `skyborn: game/, ${shots.length} screenshots (${shots.join(', ')}) ` +
      `and dossier.json (${dossier.length} bytes) written to ${outputDir}`,
    );
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error('skyborn: no dossier.json written: ' + err.message);
    process.exitCode = 1;
  }
}

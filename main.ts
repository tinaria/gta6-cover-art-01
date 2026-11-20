// Sunset Cover Studio — entry program (Node 22, standard library only).
//
// The app is this repository's app/ folder: plain static files a desktop
// browser loads offline (index.html and its ES modules, the DejaVu fonts,
// two sample photos, no network request). This program hands it in: it
// copies app/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. It runs twice in grading, and both runs write the same
// bytes: the output directory is emptied first, so nothing stale survives.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-app.ts';

// Where the handed-in files go: /output in grading, or the directory the
// MAKEFUN_OUTPUT_DIR environment variable names when one is set.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const repoDir = dirname(fileURLToPath(import.meta.url));

// Empty the output directory WITHOUT removing the directory itself. In
// grading /output is a mounted volume on a read-only filesystem and the
// grader's user (65534) cannot remove the mount point, so deleting the
// directory itself throws and the run exits 1 — that is what rejected the
// previous entry. Removing each child instead leaves the directory in place
// and works in both the grader and a plain local run.
mkdirSync(outDir, { recursive: true });
for (const name of readdirSync(outDir)) {
  rmSync(join(outDir, name), { recursive: true, force: true });
}

// Hand in the app and the screenshots, whole.
cpSync(join(repoDir, 'app'), join(outDir, 'app'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The dossier the judge reads: byte for byte what the vendored library
// writes from the handed-in files, under the scorer's own caps (only
// text_max_bytes shapes the bytes; the others refuse an entry the scorer
// would refuse: more than 4 screenshots or one over 256 KiB, more than
// 993 files in app/ or 48 MiB of app files in all, or a path under app/
// over 1000 bytes — app/ counts beside /output's own 1000-entry cap).
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    app_max_files: 993,
    app_max_bytes: 50331648,
    app_path_max_bytes: 1000,
  }),
);

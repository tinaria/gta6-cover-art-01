// app/src/shots.js — Sunset Cover Studio screenshot driver.
// Build-time tool, run with Node 22 from the repository root:
//   node app/src/shots.js
// It serves app/ on loopback, screenshots each entry of shots.json with
// headless Chromium, converts them to JPEG (long side at most 1280, each at
// most 256 KiB) and writes them to screenshots/. It never touches the
// recorder or any other process: Chromium runs once per shot as its own
// child and is waited on.

import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const appDir = join(repoRoot, 'app');
const shotsPath = join(repoRoot, 'shots.json');
const outDir = join(repoRoot, 'screenshots');

const MIME = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
};

function chromiumPath() {
  const candidates = [
    '/usr/bin/chromium',
    join(process.env.HOME ?? '', '.cache/ms-playwright/chromium-1254/chrome-linux64/chrome'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error('no Chromium found (looked for /usr/bin/chromium and the Playwright build)');
}

/**
 * Run Chromium asynchronously and wait for it to exit. Async matters: the
 * screenshot server runs in this same process, so a synchronous wait would
 * freeze the event loop and the page could never load (no screenshot).
 */
function runChromium(chromium, args, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(chromium, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ status: 1, stderr: String(err) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ status: code, stderr });
    });
  });
}

function serve() {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = join(appDir, rel);
    if (!file.startsWith(appDir) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

/** Convert a PNG screenshot to a JPEG within the gate's caps, via Pillow. */
function toJpeg(pngPath, jpgPath, maxBytes) {
  const script = `
from PIL import Image
import sys
im = Image.open(sys.argv[1]).convert('RGB')
if max(im.size) > 1280:
    im.thumbnail((1280, 1280), Image.LANCZOS)
q = 88
im.save(sys.argv[2], 'JPEG', quality=q)
import os
while os.path.getsize(sys.argv[2]) > ${maxBytes} and q > 55:
    q -= 8
    im.save(sys.argv[2], 'JPEG', quality=q)
print(im.size, os.path.getsize(sys.argv[2]))
`;
  const run = spawnSync('python3', ['-c', script, pngPath, jpgPath], { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`Pillow convert failed for ${pngPath}: ${run.stderr}`);
  return run.stdout.trim();
}

async function main() {
  const shots = JSON.parse(readFileSync(shotsPath, 'utf8'));
  const chromium = chromiumPath();
  mkdirSync(outDir, { recursive: true });
  const { server, port } = await serve();
  let errors = 0;
  try {
    for (const shot of shots) {
      const pngPath = join('/tmp', `cover-shot-${shot.name}.png`);
      const jpgPath = join(outDir, shot.name);
      const url = `http://127.0.0.1:${port}${shot.path}`;
      const run = await runChromium(
        chromium,
        [
          '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
          '--force-device-scale-factor=1', '--enable-logging=stderr', '--v=0',
          `--window-size=${shot.width},${shot.height}`,
          '--virtual-time-budget=9000',
          `--screenshot=${pngPath}`, url,
        ],
        60000,
      );
      const stderr = run.stderr ?? '';
      const consoleErrors = stderr.split('\n').filter((l) => l.includes('Uncaught') || l.includes('net::ERR_') || l.includes('Failed to load'));
      if (run.status !== 0) {
        console.error(`shot ${shot.name}: chromium exited ${run.status}: ${stderr.slice(-500)}`);
        errors++;
        continue;
      }
      if (consoleErrors.length > 0) {
        console.error(`shot ${shot.name}: console errors:\n${consoleErrors.join('\n')}`);
        errors++;
      }
      if (!existsSync(pngPath)) {
        console.error(`shot ${shot.name}: no screenshot written`);
        errors++;
        continue;
      }
      const info = toJpeg(pngPath, jpgPath, 262144);
      console.log(`shot ${shot.name}: ${shot.width}x${shot.height} -> ${jpgPath} (${info})`);
    }
  } finally {
    server.close();
  }
  if (errors > 0) {
    console.error(`${errors} shot(s) failed`);
    process.exit(1);
  }
  console.log('all shots OK');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});

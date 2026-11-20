// Sunset Cover Studio — editor wiring.
//
// Owns the editor state, loads the photos (the user's own, read locally,
// or the two built-in samples), wires every control to a live re-render,
// and exports the cover as a PNG. In a ?shot= scene it hands control to
// shots.js, which renders once and reports readiness to the driver.

import { drawCover, SIZES } from './cover.js';
import { shotParams, applyShotParams, finishShotMode } from './shots.js';

/** The built-in sample photos, by the name the ?photo= query uses. */
const SAMPLES = {
  boulevard: 'samples/boulevard.jpg',
  pier: 'samples/pier.jpg',
};

/** Which sample each panel starts with: the boulevard hero, the pier, repeat. */
const SAMPLE_PATTERN = ['boulevard', 'pier', 'boulevard'];

const canvas = document.getElementById('cover');
const statusEl = document.getElementById('status');
const captionEl = document.getElementById('caption');
const subtitleEl = document.getElementById('subtitle');

/** Load one image by URL; rejects when the file cannot be read. */
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`could not load ${url}`));
    image.src = url;
  });
}

/**
 * The editor state, read from the controls as the page hands them out, so
 * the markup and the state can never disagree about a default.
 */
const state = {
  layout: document.querySelector('input[name="layout"]:checked')?.value || 'grid',
  size: document.querySelector('input[name="size"]:checked')?.value || 'wide',
  caption: captionEl.value,
  subtitle: subtitleEl.value,
  color: document.querySelector('input[name="color"]:checked')?.value || 'gold',
  panels: [...document.querySelectorAll('#panels .panel')].map((card, i) => ({
    sample: SAMPLE_PATTERN[i],
    img: null,
    zoom: Number(card.querySelector('.zoom').value),
    x: Number(card.querySelector('.panx').value),
    y: Number(card.querySelector('.pany').value),
    grade: card.querySelector('.grade').value,
  })),
};

/** Draw the cover from the current state. */
function render() {
  drawCover(canvas, state);
}

/** Write the editor controls back from the state (after a ?shot= applies). */
function syncControls() {
  captionEl.value = state.caption;
  subtitleEl.value = state.subtitle;
  for (const [name, value] of [['layout', state.layout], ['size', state.size], ['color', state.color]]) {
    const radio = document.querySelector(`input[name="${name}"][value="${value}"]`);
    if (radio) radio.checked = true;
  }
  document.querySelectorAll('#panels .panel').forEach((card, i) => {
    const panel = state.panels[i];
    card.querySelector('.zoom').value = String(panel.zoom);
    card.querySelector('.panx').value = String(panel.x);
    card.querySelector('.pany').value = String(panel.y);
    card.querySelector('.grade').value = panel.grade;
  });
}

/** Fill every panel with its sample photo, then re-render. */
async function fillSamples() {
  const loads = state.panels.map(async (panel, i) => {
    panel.sample = SAMPLE_PATTERN[i];
    panel.img = await loadImage(SAMPLES[panel.sample]);
  });
  await Promise.all(loads);
  render();
  statusEl.textContent = 'Sample photos loaded — pick a layout, edit the caption, export.';
}

/** Export the cover at its exact size as a PNG download. */
function exportPNG() {
  render();
  const [width, height] = SIZES[state.size] || SIZES.wide;
  const name = `sunset-cover-${width}x${height}.png`;
  canvas.toBlob((blob) => {
    if (!blob) {
      statusEl.textContent = 'Export failed — the cover could not be written.';
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    statusEl.textContent = `Saved ${name} (${width}×${height}).`;
  }, 'image/png');
}

// A ?shot= scene configures the state before anything loads.
const params = shotParams();
const inShotMode = params.shot !== '';
if (inShotMode) {
  applyShotParams(state, params);
  if (params.shot === 'cover' || params.shot === 'export') document.body.classList.add('cover-only');
  syncControls();
}

// The cover font, then the photos: readiness is both.
const fontReady = Promise.all([
  document.fonts.load('700 100px "Cover Sans"'),
  document.fonts.load('400 20px "Cover Sans"'),
]).catch(() => undefined);
const photosReady = fillSamples().catch((error) => {
  statusEl.textContent = `A sample photo could not be loaded (${error.message}).`;
  throw error;
});
const ready = Promise.all([photosReady, fontReady]).then(() => undefined);
ready.then(render);
document.fonts.ready.then(render);
render();

// Every control re-renders live.
captionEl.addEventListener('input', () => { state.caption = captionEl.value; render(); });
subtitleEl.addEventListener('input', () => { state.subtitle = subtitleEl.value; render(); });
for (const name of ['layout', 'size', 'color']) {
  document.querySelectorAll(`input[name="${name}"]`).forEach((radio) => {
    radio.addEventListener('change', () => { state[name] = radio.value; render(); });
  });
}
document.getElementById('fill-samples').addEventListener('click', () => {
  fillSamples().catch(() => undefined);
});
document.getElementById('export').addEventListener('click', exportPNG);

document.querySelectorAll('#panels .panel').forEach((card, i) => {
  const panel = state.panels[i];
  card.querySelector('.zoom').addEventListener('input', (event) => { panel.zoom = Number(event.target.value); render(); });
  card.querySelector('.panx').addEventListener('input', (event) => { panel.x = Number(event.target.value); render(); });
  card.querySelector('.pany').addEventListener('input', (event) => { panel.y = Number(event.target.value); render(); });
  card.querySelector('.grade').addEventListener('change', (event) => { panel.grade = event.target.value; render(); });
  card.querySelector('input[type="file"]').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      loadImage(String(reader.result)).then((image) => {
        panel.img = image;
        panel.sample = null;
        render();
        statusEl.textContent = `Panel ${i + 1} photo loaded — ${file.name}.`;
      }).catch(() => {
        statusEl.textContent = `Panel ${i + 1}: ${file.name} could not be read as a photo.`;
      });
    };
    reader.readAsDataURL(file);
  });
});

if (inShotMode) finishShotMode(canvas, state, render, ready);

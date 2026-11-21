// app/src/main.js — Sunset Cover Studio editor.
// Loads photos (your files or the bundled samples), lets you crop and
// position each panel, edit the caption, switch layouts and sizes, and
// export the cover as a PNG. Runs fully offline; photos never leave the page.

import { SIZES, LAYOUTS, makeSlot, renderCover, exportCover } from './cover.js';

const params = new URLSearchParams(location.search);
const SAMPLES = ['samples/pier.jpg', 'samples/boulevard.jpg'];

const state = {
  layout: LAYOUTS[params.get('layout')] ? params.get('layout') : 'vice',
  size: SIZES[params.get('size')] ? params.get('size') : 'landscape',
  title: 'SUNSET HEIST',
  subtitle: 'One last job under a burning sky',
  slots: [null, null, null],
  selected: 0,
};

const $ = (id) => document.getElementById(id);
const preview = $('preview');
const pctx = preview.getContext('2d');

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

/** Load the bundled samples into the three photo slots (alternating). */
async function loadSamples() {
  const hero = params.get('sample') === '2' ? 1 : 0;
  const other = 1 - hero;
  const [a, b] = await Promise.all([loadImage(SAMPLES[hero]), loadImage(SAMPLES[other])]);
  state.slots = [makeSlot(a), makeSlot(b), makeSlot(a)];
  render();
}

/** Draw the current cover into the visible preview, scaled to fit. */
function render() {
  const off = exportCover(state);
  const box = preview.parentElement.getBoundingClientRect();
  const maxW = Math.min(box.width - 32, 720);
  const scale = Math.min(maxW / off.width, 560 / off.height);
  preview.width = Math.max(320, Math.round(off.width * scale));
  preview.height = Math.max(180, Math.round(off.height * scale));
  pctx.drawImage(off, 0, 0, preview.width, preview.height);
  syncControls();
}

/** Reflect the state in the buttons, inputs and sliders. */
function syncControls() {
  document.querySelectorAll('[data-layout]').forEach((b) => {
    b.classList.toggle('active', b.dataset.layout === state.layout);
    b.setAttribute('aria-pressed', String(b.dataset.layout === state.layout));
  });
  document.querySelectorAll('[data-size]').forEach((b) => {
    b.classList.toggle('active', b.dataset.size === state.size);
    b.setAttribute('aria-pressed', String(b.dataset.size === state.size));
  });
  $('titleInput').value = state.title;
  $('subtitleInput').value = state.subtitle;
  const slot = state.slots[state.selected];
  if (slot) {
    $('zoomRange').value = String(slot.zoom);
    $('panXRange').value = String(slot.panX);
    $('panYRange').value = String(slot.panY);
  }
  document.querySelectorAll('.slot-row').forEach((row, i) => {
    row.classList.toggle('selected', i === state.selected);
    row.querySelector('.slot-photo').textContent = state.slots[i] && state.slots[i].image ? 'Photo loaded' : 'Empty';
  });
  const size = SIZES[state.size];
  $('exportInfo').textContent = `${LAYOUTS[state.layout].name} · ${size.w} × ${size.h} PNG`;
}

function selectSlot(i) {
  const layout = LAYOUTS[state.layout];
  state.selected = Math.min(i, layout.panels.length - 1);
  render();
}

/** Which panel (if any) holds a point given in preview-canvas pixels. */
function panelAt(x, y) {
  const layout = LAYOUTS[state.layout];
  const nx = x / preview.width;
  const ny = y / preview.height;
  return layout.panels.findIndex((p) => nx >= p.x && nx < p.x + p.w && ny >= p.y && ny < p.y + p.h);
}

function bindEditor() {
  document.querySelectorAll('[data-layout]').forEach((b) => {
    b.addEventListener('click', () => {
      state.layout = b.dataset.layout;
      state.selected = 0;
      render();
    });
  });
  document.querySelectorAll('[data-size]').forEach((b) => {
    b.addEventListener('click', () => {
      state.size = b.dataset.size;
      render();
    });
  });
  $('titleInput').addEventListener('input', (e) => {
    state.title = e.target.value;
    render();
  });
  $('subtitleInput').addEventListener('input', (e) => {
    state.subtitle = e.target.value;
    render();
  });
  $('zoomRange').addEventListener('input', (e) => {
    const slot = state.slots[state.selected];
    if (slot) slot.zoom = Number(e.target.value);
    render();
  });
  $('panXRange').addEventListener('input', (e) => {
    const slot = state.slots[state.selected];
    if (slot) slot.panX = Number(e.target.value);
    render();
  });
  $('panYRange').addEventListener('input', (e) => {
    const slot = state.slots[state.selected];
    if (slot) slot.panY = Number(e.target.value);
    render();
  });
  document.querySelectorAll('.slot-row').forEach((row, i) => {
    row.addEventListener('click', () => selectSlot(i));
    row.querySelector('.slot-file').addEventListener('click', (e) => e.stopPropagation());
    row.querySelector('.slot-upload').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImage(url);
        state.slots[i] = makeSlot(img);
        state.selected = i;
        render();
      } finally {
        URL.revokeObjectURL(url);
      }
    });
    row.querySelector('.slot-sample').addEventListener('click', async (e) => {
      e.stopPropagation();
      const img = await loadImage(SAMPLES[i % SAMPLES.length]);
      state.slots[i] = makeSlot(img);
      state.selected = i;
      render();
    });
  });
  $('exportBtn').addEventListener('click', () => {
    const canvas = exportCover(state);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sunset-cover-${state.size}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      const size = SIZES[state.size];
      $('exportInfo').textContent = `Exported ${size.w} × ${size.h} PNG — check your downloads`;
    }, 'image/png');
  });
  // Drag the preview to pan the selected panel; click a panel to select it.
  let drag = null;
  preview.addEventListener('pointerdown', (e) => {
    const rect = preview.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * preview.width;
    const y = ((e.clientY - rect.top) / rect.height) * preview.height;
    const hit = panelAt(x, y);
    if (hit >= 0) state.selected = hit;
    drag = { x: e.clientX, y: e.clientY, panX: state.slots[state.selected]?.panX ?? 0, panY: state.slots[state.selected]?.panY ?? 0 };
    preview.setPointerCapture(e.pointerId);
    render();
  });
  preview.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const slot = state.slots[state.selected];
    if (!slot) return;
    const rect = preview.getBoundingClientRect();
    slot.panX = Math.max(-0.5, Math.min(0.5, drag.panX + ((e.clientX - drag.x) / rect.width) * 1.6));
    slot.panY = Math.max(-0.5, Math.min(0.5, drag.panY + ((e.clientY - drag.y) / rect.height) * 1.6));
    render();
  });
  preview.addEventListener('pointerup', () => {
    drag = null;
  });
  window.addEventListener('resize', render);
}

/** Cover-only view (for screenshots): the cover fills the viewport. */
function bindCoverView() {
  document.body.classList.add('cover-only');
  const fit = () => {
    const off = exportCover(state);
    const scale = Math.min(window.innerWidth / off.width, window.innerHeight / off.height);
    preview.width = Math.round(off.width * scale);
    preview.height = Math.round(off.height * scale);
    pctx.drawImage(off, 0, 0, preview.width, preview.height);
  };
  window.addEventListener('resize', fit);
  document.fonts.ready.then(fit);
  fit();
}

loadSamples().then(() => {
  if (params.get('view') === 'cover') {
    bindCoverView();
  } else {
    bindEditor();
    render();
  }
  // Re-render once the bundled bold font arrives, so lettering is exact.
  document.fonts.load('700 40px "DejaVu Sans"').then(() => render());
});

// Sunset Cover Studio — editor wiring.
//
// Loads the bundled DejaVu font and the sample photos, draws the preview,
// and wires every control: layout, size, caption, subtitle, caption colour,
// per-panel photo / zoom / position / grade, Load sample photos, Export.

import {
  CAPTION_COLORS,
  GRADES,
  LAYOUTS,
  PREVIEW,
  SIZES,
  defaultState,
  exportPNG,
  layoutPanels,
  loadImage,
  renderCover,
} from './cover.js';
import { applyShotParams, runShot } from './shots.js';

const state = defaultState();
const canvas = document.getElementById('cover');
const statusEl = document.getElementById('status');

function setStatus(text) {
  statusEl.textContent = text;
}

function previewBox() {
  return PREVIEW[state.size] || PREVIEW.wide;
}

function render() {
  const box = previewBox();
  renderCover(canvas, state, box.w, box.h);
  // Outline the selected panel so the sliders' target is visible.
  const clips = layoutPanels(state.layout, canvas.width, canvas.height);
  const count = LAYOUTS[state.layout].panels;
  if (state.selected < count) {
    const clip = clips[state.selected];
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.strokeStyle = '#ffc94d';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    if (clip.kind === 'rect') {
      ctx.rect(clip.x + 2, clip.y + 2, clip.w - 4, clip.h - 4);
    } else {
      ctx.moveTo(clip.points[0][0], clip.points[0][1]);
      for (let i = 1; i < clip.points.length; i += 1) ctx.lineTo(clip.points[i][0], clip.points[i][1]);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();
  }
}

function fileNameOf(caption, w, h) {
  const slug = caption
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'cover';
  return `${slug}-${w}x${h}.png`;
}

async function loadSamples() {
  const jobs = state.panels.map(async (panel) => {
    try {
      panel.img = await loadImage(panel.src);
    } catch {
      panel.img = null;
    }
  });
  await Promise.all(jobs);
}

function buildPanelControls() {
  const host = document.getElementById('panels');
  host.innerHTML = '';
  state.panels.forEach((panel, i) => {
    const box = document.createElement('div');
    box.className = 'panel';
    box.dataset.index = String(i);
    const title = document.createElement('h3');
    title.textContent = `Panel ${i + 1} — ${panel.name}`;
    box.appendChild(title);

    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'pick';
    pick.textContent = 'Select this panel';
    pick.addEventListener('click', () => {
      state.selected = i;
      render();
      syncPanelHighlight();
    });
    box.appendChild(pick);

    const fileLabel = document.createElement('label');
    fileLabel.textContent = 'Choose a photo';
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      try {
        const url = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('cannot read file'));
          reader.readAsDataURL(f);
        });
        panel.img = await loadImage(url);
        panel.src = f.name;
        state.selected = i;
        render();
        syncPanelHighlight();
        setStatus(`Photo loaded into Panel ${i + 1} — ${panel.name}.`);
      } catch {
        setStatus('That file could not be read as a photo.');
      }
    });
    fileLabel.appendChild(file);
    box.appendChild(fileLabel);

    const sliders = [
      ['Zoom', 'zoom', 1, 2.5, 0.01],
      ['Left–right', 'dx', -0.4, 0.4, 0.01],
      ['Up–down', 'dy', -0.4, 0.4, 0.01],
    ];
    for (const [label, key, min, max, step] of sliders) {
      const wrap = document.createElement('label');
      wrap.textContent = label;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(panel[key]);
      input.addEventListener('input', () => {
        panel[key] = parseFloat(input.value);
        state.selected = i;
        render();
        syncPanelHighlight();
      });
      wrap.appendChild(input);
      box.appendChild(wrap);
    }

    const gradeLabel = document.createElement('label');
    gradeLabel.textContent = 'Grade';
    const grade = document.createElement('select');
    for (const [value, def] of Object.entries(GRADES)) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = def.label;
      if (panel.grade === value) opt.selected = true;
      grade.appendChild(opt);
    }
    grade.addEventListener('change', () => {
      panel.grade = grade.value;
      state.selected = i;
      render();
      syncPanelHighlight();
    });
    gradeLabel.appendChild(grade);
    box.appendChild(gradeLabel);
    host.appendChild(box);
  });
}

function syncPanelHighlight() {
  document.querySelectorAll('#panels .panel').forEach((el) => {
    el.classList.toggle('selected', Number(el.dataset.index) === state.selected);
  });
}

function wireControls() {
  document.querySelectorAll('input[name=layout]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        state.layout = radio.value;
        if (state.selected >= LAYOUTS[state.layout].panels) state.selected = 0;
        render();
        syncPanelHighlight();
      }
    });
  });
  document.querySelectorAll('input[name=size]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        state.size = radio.value;
        render();
      }
    });
  });
  document.querySelectorAll('input[name=color]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        state.color = radio.value;
        render();
      }
    });
  });
  const caption = document.getElementById('caption');
  caption.addEventListener('input', () => {
    state.caption = caption.value;
    render();
  });
  const subtitle = document.getElementById('subtitle');
  subtitle.addEventListener('input', () => {
    state.subtitle = subtitle.value;
    render();
  });
  document.getElementById('fill-samples').addEventListener('click', async () => {
    setStatus('Loading sample photos…');
    await loadSamples();
    render();
    setStatus('Sample photos loaded — pick a layout, edit the caption, export.');
  });
  document.getElementById('export').addEventListener('click', () => {
    const size = SIZES[state.size] || SIZES.wide;
    setStatus(`Rendering ${size.w}×${size.h}…`);
    try {
      const url = exportPNG(state, size.w, size.h);
      const name = fileNameOf(state.caption, size.w, size.h);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatus(`Exported ${name} — check your downloads.`);
    } catch {
      setStatus('Export failed — try another size.');
    }
  });
  // Click a panel in the preview to select it.
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const clips = layoutPanels(state.layout, canvas.width, canvas.height);
    const count = LAYOUTS[state.layout].panels;
    for (let i = 0; i < count; i += 1) {
      const clip = clips[i];
      let inside = false;
      if (clip.kind === 'rect') {
        inside = x >= clip.x && x <= clip.x + clip.w && y >= clip.y && y <= clip.y + clip.h;
      } else {
        // Slanted strip: inside when between its left and right edges at y.
        const t = y / canvas.height;
        const left = clip.points[0][0] + (clip.points[3][0] - clip.points[0][0]) * t;
        const right = clip.points[1][0] + (clip.points[2][0] - clip.points[1][0]) * t;
        inside = x >= left && x <= right;
      }
      if (inside) {
        state.selected = i;
        render();
        syncPanelHighlight();
        break;
      }
    }
  });
}

async function init() {
  // Colour swatches show their colour in the label.
  document.querySelectorAll('input[name=color]').forEach((radio) => {
    const swatch = radio.closest('label');
    if (swatch) swatch.style.setProperty('--swatch', CAPTION_COLORS[radio.value] || '#ffffff');
  });
  const shot = applyShotParams(state);
  // Reflect the (possibly overridden) state in the controls.
  const caption = document.getElementById('caption');
  caption.value = state.caption;
  document.getElementById('subtitle').value = state.subtitle;
  document.querySelectorAll('input[name=layout]').forEach((r) => {
    r.checked = r.value === state.layout;
  });
  document.querySelectorAll('input[name=size]').forEach((r) => {
    r.checked = r.value === state.size;
  });
  document.querySelectorAll('input[name=color]').forEach((r) => {
    r.checked = r.value === state.color;
  });
  buildPanelControls();
  syncPanelHighlight();
  wireControls();
  setStatus('Loading sample photos…');
  try {
    await Promise.all([
      document.fonts.load('700 100px "DejaVu Sans"'),
      document.fonts.load('400 40px "DejaVu Sans"'),
      loadSamples(),
    ]);
  } catch {
    // Fonts or samples failing must not block the editor: placeholders draw.
  }
  render();
  setStatus('Sample photos loaded — pick a layout, edit the caption, export.');
  if (shot) {
    await runShot(state, render);
  }
}

init().catch((err) => {
  window.__shotError = String(err && err.message ? err.message : err);
  window.__shotReady = true;
  setStatus('Something went wrong loading the studio.');
});

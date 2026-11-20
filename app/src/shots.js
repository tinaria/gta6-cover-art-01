// Sunset Cover Studio — screenshot modes for the ?shot= query parameter.
//
// The editor is a normal web page; the screenshot driver loads it with
// ?shot=editor (a still of the editor) or ?shot=export&size=WxH (the exact
// PNG bytes the Export button would save). Both modes report through
// window.__shotReady / window.__shotError so the driver knows when the
// picture is done, and the export mode publishes window.__exportSize and
// window.__exportPNG.

import { exportPNG, SIZES } from './cover.js';

function params() {
  return new URLSearchParams(window.location.search);
}

// Apply the shot's overrides (layout, caption, subtitle, colour, size) to
// the state before anything is drawn.
export function applyShotParams(state) {
  const q = params();
  if (q.get('layout')) state.layout = q.get('layout');
  if (q.get('size')) {
    const [w, h] = q.get('size').split('x').map((n) => parseInt(n, 10));
    const found = Object.entries(SIZES).find(([, s]) => s.w === w && s.h === h);
    if (found) state.size = found[0];
  }
  if (q.get('caption')) state.caption = q.get('caption');
  if (q.get('subtitle')) state.subtitle = q.get('subtitle');
  if (q.get('color')) state.color = q.get('color');
  return q.get('shot');
}

// Run the requested shot. Returns true when a shot was requested (whether
// it succeeded or not — failures are reported through __shotError).
export async function runShot(state, renderPreview) {
  const q = params();
  const shot = q.get('shot');
  if (!shot) return false;
  try {
    if (shot === 'editor') {
      renderPreview();
    } else if (shot === 'export') {
      const size = q.get('size') || '1920x1080';
      const [w, h] = size.split('x').map((n) => parseInt(n, 10));
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        throw new Error(`bad export size: ${size}`);
      }
      renderPreview();
      window.__exportSize = `${w}x${h}`;
      window.__exportPNG = exportPNG(state, w, h);
    } else {
      throw new Error(`unknown shot: ${shot}`);
    }
    window.__shotReady = true;
  } catch (err) {
    window.__shotError = String(err && err.message ? err.message : err);
    window.__shotReady = true;
  }
  return true;
}

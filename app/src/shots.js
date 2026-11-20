// Sunset Cover Studio — ?shot= scenes.
//
// The app opens in three modes, picked by the query string:
//   (no shot)      the editor, as a person uses it.
//   ?shot=editor   the editor with sample photos loaded and the caption
//                  from the query, ready for a screenshot.
//   ?shot=cover    the cover alone, full-bleed, no editor chrome.
//   ?shot=export   the cover alone at its exact export size, with the PNG
//                  bytes exposed for capture.
// A headless driver waits for window.__shotReady, reads window.__shotError
// when one is set, and in export mode reads window.__exportPNG (a PNG data
// URL) and window.__exportSize ("1920x1080").

import { SIZES } from './cover.js';

const SAMPLE_NAMES = ['boulevard', 'pier'];

/** The query's parameters, with the app's defaults underneath. */
export function shotParams() {
  const query = new URLSearchParams(window.location.search);
  return {
    shot: query.get('shot') || '',
    caption: query.get('caption'),
    subtitle: query.get('subtitle'),
    layout: query.get('layout'),
    size: query.get('size'),
    color: query.get('color'),
    photo: query.get('photo'),
    grades: query.get('grades'),
  };
}

/** Apply the shot parameters to the editor state. */
export function applyShotParams(state, params) {
  if (params.caption !== null) state.caption = params.caption;
  if (params.subtitle !== null) state.subtitle = params.subtitle;
  if (params.layout && ['grid', 'stripes', 'boulevard'].includes(params.layout)) state.layout = params.layout;
  if (params.size) {
    // A size arrives as a radio value ('wide') or as dimensions ('1920x1080').
    if (Object.hasOwn(SIZES, params.size)) state.size = params.size;
    else {
      const named = Object.entries(SIZES).find(([, dims]) => `${dims[0]}x${dims[1]}` === params.size);
      if (named) state.size = named[0];
    }
  }
  if (params.color && ['white', 'pink', 'gold', 'cyan'].includes(params.color)) state.color = params.color;
  if (params.photo && SAMPLE_NAMES.includes(params.photo)) {
    state.panels.forEach((panel) => { panel.sample = params.photo; });
  }
  if (params.grades) {
    const grades = params.grades.split(',');
    grades.forEach((grade, i) => {
      if (state.panels[i] && ['sunset', 'neon', 'bw', 'as-shot'].includes(grade)) state.panels[i].grade = grade;
    });
  }
}

/**
 * Finish a ?shot= scene: render once the photos and fonts are ready, then
 * report readiness through the window flags the driver reads. `render` draws
 * the current state on `canvas`; `ready` resolves when the photos and the
 * cover font have loaded. In export mode the PNG bytes are exposed too.
 */
export async function finishShotMode(canvas, state, render, ready) {
  try {
    await ready;
    render();
    const params = shotParams();
    if (params.shot === 'export') {
      window.__exportPNG = canvas.toDataURL('image/png');
      window.__exportSize = `${canvas.width}x${canvas.height}`;
    }
    window.__shotReady = true;
  } catch (error) {
    window.__shotError = String(error && error.message ? error.message : error);
    window.__shotReady = true;
  }
}

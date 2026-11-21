// app/src/cover.js — Sunset Cover Studio cover renderer.
// Pure canvas drawing: no DOM, no network. A cover is a set of photo panels
// under one colour grade, plus a caption band with a sun, a bold title and a
// subtitle with a dark outline.

/** Export sizes: the common post sizes, in pixels. */
export const SIZES = {
  square: { w: 1080, h: 1080, label: 'Square · 1080 × 1080' },
  portrait: { w: 1080, h: 1350, label: 'Portrait · 1080 × 1350' },
  landscape: { w: 1920, h: 1080, label: 'Wide · 1920 × 1080' },
};

/**
 * Layouts. Each panel rect is a fraction of the cover (x, y, w, h); the
 * caption band always spans the bottom 15% of the cover. `panels` is the
 * number of photo slots the layout uses, in draw order.
 */
export const LAYOUTS = {
  vice: {
    name: 'Vice grid',
    blurb: 'One hero photo over two smaller panels',
    panels: [
      { x: 0, y: 0, w: 1, h: 0.6 },
      { x: 0, y: 0.6, w: 0.5, h: 0.25 },
      { x: 0.5, y: 0.6, w: 0.5, h: 0.25 },
    ],
    grade: 'sunset',
  },
  neon: {
    name: 'Neon stripes',
    blurb: 'Three tall panels under a neon wash',
    panels: [
      { x: 0, y: 0, w: 0.34, h: 0.85 },
      { x: 0.34, y: 0, w: 0.33, h: 0.85 },
      { x: 0.67, y: 0, w: 0.33, h: 0.85 },
    ],
    grade: 'neon',
  },
  boulevard: {
    name: 'Boulevard',
    blurb: 'A wide hero over a low strip',
    panels: [
      { x: 0, y: 0, w: 1, h: 0.7 },
      { x: 0, y: 0.7, w: 1, h: 0.15 },
    ],
    grade: 'dusk',
  },
};

/** Caption band height, as a fraction of the cover height. */
export const BAND_H = 0.15;

/** Sun diameter, as a fraction of the caption band height. */
export const SUN_FRACTION = 0.62;

/** One photo slot: the image plus its crop (zoom 1..2.5, pan -0.5..0.5). */
export function makeSlot(image) {
  return { image, zoom: 1, panX: 0, panY: 0 };
}

/** Draw one photo into a panel rect, cover-fit, with the slot's zoom and pan. */
function drawPanel(ctx, slot, rect, gap) {
  const img = slot.image;
  const px = rect.x + gap;
  const py = rect.y + gap;
  const pw = rect.w - gap * 2;
  const ph = rect.h - gap * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  if (img && img.naturalWidth > 0) {
    const base = Math.max(pw / img.naturalWidth, ph / img.naturalHeight);
    const scale = base * slot.zoom;
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = px + (pw - dw) / 2 + slot.panX * pw * 0.5;
    const dy = py + (ph - dh) / 2 + slot.panY * ph * 0.5;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = '#241a33';
    ctx.fillRect(px, py, pw, ph);
  }
  ctx.restore();
}

/** The layout's colour grade, washed over the panels only. */
function drawGrade(ctx, grade, w, h) {
  const bandTop = h * (1 - BAND_H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, bandTop);
  ctx.clip();
  if (grade === 'sunset') {
    const g = ctx.createLinearGradient(0, 0, 0, bandTop);
    g.addColorStop(0, 'rgba(255, 120, 60, 0.05)');
    g.addColorStop(0.7, 'rgba(255, 110, 80, 0.16)');
    g.addColorStop(1, 'rgba(255, 170, 60, 0.26)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, bandTop);
  } else if (grade === 'neon') {
    ctx.fillStyle = 'rgba(255, 45, 150, 0.15)';
    ctx.fillRect(0, 0, w, bandTop);
    ctx.fillStyle = 'rgba(60, 220, 255, 0.13)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(w * (0.12 + i * 0.2), 0);
      ctx.lineTo(w * (0.2 + i * 0.2), 0);
      ctx.lineTo(w * (0.08 + i * 0.2), bandTop);
      ctx.lineTo(w * (0.0 + i * 0.2), bandTop);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    const g = ctx.createRadialGradient(w / 2, bandTop, 10, w / 2, bandTop, w * 0.7);
    g.addColorStop(0, 'rgba(255, 180, 80, 0.22)');
    g.addColorStop(1, 'rgba(255, 120, 60, 0.02)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, bandTop);
  }
  // Vignette: darken the panel edges a touch.
  const v = ctx.createRadialGradient(w / 2, bandTop / 2, Math.min(w, bandTop) * 0.42, w / 2, bandTop / 2, Math.max(w, bandTop) * 0.75);
  v.addColorStop(0, 'rgba(10, 5, 20, 0)');
  v.addColorStop(1, 'rgba(10, 5, 20, 0.28)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, bandTop);
  ctx.restore();
}

/** The caption band: dark strip, neon rule, sun, title and outlined subtitle. */
function drawCaptionBand(ctx, w, h, title, subtitle) {
  const bandH = h * BAND_H;
  const bandY = h - bandH;
  ctx.fillStyle = '#0e0a16';
  ctx.fillRect(0, bandY, w, bandH);
  const rule = ctx.createLinearGradient(0, 0, w, 0);
  rule.addColorStop(0, '#ff2d96');
  rule.addColorStop(0.5, '#ff9e4f');
  rule.addColorStop(1, '#3cdcff');
  ctx.fillStyle = rule;
  ctx.fillRect(0, bandY, w, Math.max(2, bandH * 0.03));

  // Sun: 0.62x the band height, centred vertically in the band.
  const sunR = (bandH * SUN_FRACTION) / 2;
  const sunX = bandH * 0.62;
  const sunY = bandY + bandH / 2;
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 1.9);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.55)');
  glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 1.9, 0, Math.PI * 2);
  ctx.fill();
  const disc = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
  disc.addColorStop(0, '#ffe98a');
  disc.addColorStop(1, '#ff7a2d');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Title and subtitle, to the right of the sun.
  const textX = sunX + sunR + bandH * 0.28;
  const titleSize = bandH * 0.44;
  const subSize = bandH * 0.21;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${titleSize}px "DejaVu Sans", sans-serif`;
  ctx.fillText(title.toUpperCase(), textX, bandY + bandH * 0.36, w - textX - bandH * 0.3);
  // Subtitle with a dark outline so it reads over any band.
  ctx.font = `700 ${subSize}px "DejaVu Sans", sans-serif`;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#14081f';
  ctx.lineWidth = Math.max(2, subSize * 0.22);
  ctx.strokeText(subtitle, textX, bandY + bandH * 0.76, w - textX - bandH * 0.3);
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText(subtitle, textX, bandY + bandH * 0.76, w - textX - bandH * 0.3);
}

/**
 * Render a cover into `canvas` at the chosen export size.
 * state: { layout, size, title, subtitle, slots } where slots[i] is a photo
 * slot for the layout's i-th panel.
 */
export function renderCover(canvas, state) {
  const size = SIZES[state.size] ?? SIZES.landscape;
  const layout = LAYOUTS[state.layout] ?? LAYOUTS.vice;
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext('2d');
  const w = size.w;
  const h = size.h;
  ctx.fillStyle = '#0d0a14';
  ctx.fillRect(0, 0, w, h);
  const gap = Math.max(3, Math.round(Math.min(w, h) * 0.006));
  layout.panels.forEach((panel, i) => {
    const slot = state.slots[i] ?? { image: null, zoom: 1, panX: 0, panY: 0 };
    drawPanel(ctx, slot, { x: panel.x * w, y: panel.y * h, w: panel.w * w, h: panel.h * h }, gap);
  });
  drawGrade(ctx, layout.grade, w, h);
  drawCaptionBand(ctx, w, h, state.title || 'SUNSET HEIST', state.subtitle || '');
  return canvas;
}

/** Render a cover offscreen at full export size and return the canvas. */
export function exportCover(state) {
  return renderCover(document.createElement('canvas'), state);
}

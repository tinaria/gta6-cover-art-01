// Sunset Cover Studio — cover rendering (canvas, no dependencies).
//
// One poster cover: photo panels in a layout above a sunset caption band
// (gradient sky, sun disc, skyline silhouette, palm silhouettes, big
// outlined caption, letter-spaced subtitle). Everything is drawn from the
// state object, so the editor preview and the exported PNG are the same
// picture at different sizes.

export const SIZES = {
  square: { w: 1080, h: 1080, label: '1080 × 1080' },
  portrait: { w: 1080, h: 1350, label: '1080 × 1350' },
  wide: { w: 1920, h: 1080, label: '1920 × 1080' },
};

export const LAYOUTS = {
  grid: { label: 'Vice grid', panels: 3 },
  stripes: { label: 'Neon stripes', panels: 3 },
  boulevard: { label: 'Boulevard', panels: 1 },
};

export const GRADES = {
  sunset: { label: 'Sunset', filter: 'saturate(1.35) sepia(0.28) contrast(1.06) brightness(1.02)' },
  neon: { label: 'Neon', filter: 'saturate(1.9) contrast(1.12) hue-rotate(-14deg)' },
  bw: { label: 'Black & white', filter: 'grayscale(1) contrast(1.1)' },
  'as-shot': { label: 'As shot', filter: 'none' },
};

export const CAPTION_COLORS = {
  white: '#ffffff',
  pink: '#ff7ad9',
  gold: '#ffc94d',
  cyan: '#7fe7f2',
};

// The caption band's share of the cover height.
const BAND = 0.22;

// Panel rectangles as fractions [x, y, w, h] of the cover (above the band).
// Stripes are slanted: each strip's bottom edge shifts right by SLANT.
const SLANT = 0.045;

function panelRects(layout, w, h) {
  const photoH = h * (1 - BAND);
  if (layout === 'boulevard') {
    return [{ kind: 'rect', x: 0, y: 0, w, h: photoH }];
  }
  if (layout === 'stripes') {
    const rects = [];
    for (let i = 0; i < 3; i += 1) {
      const x0 = (w * i) / 3;
      const x1 = (w * (i + 1)) / 3;
      rects.push({
        kind: 'slant',
        points: [
          [x0, 0],
          [x1, 0],
          [x1 + w * SLANT, photoH],
          [x0 + w * SLANT, photoH],
        ],
      });
    }
    return rects;
  }
  // grid
  return [
    { kind: 'rect', x: 0, y: 0, w: w * 0.62, h: photoH },
    { kind: 'rect', x: w * 0.62, y: 0, w: w * 0.38, h: photoH / 2 },
    { kind: 'rect', x: w * 0.62, y: photoH / 2, w: w * 0.38, h: photoH / 2 },
  ];
}

// The panels a layout shows, in order, as clip paths on a canvas of W×H.
export function layoutPanels(layout, w, h) {
  return panelRects(layout, w, h);
}

export function defaultState() {
  return {
    layout: 'grid',
    size: 'wide',
    caption: 'Sunset Heist',
    subtitle: 'THE JOB STARTS AT SUNDOWN',
    color: 'gold',
    selected: 0,
    panels: [
      { name: 'hero', src: 'samples/boulevard.jpg', img: null, zoom: 1, dx: 0, dy: 0, grade: 'sunset' },
      { name: 'top right', src: 'samples/pier.jpg', img: null, zoom: 1, dx: 0, dy: 0, grade: 'as-shot' },
      { name: 'bottom right', src: 'samples/boulevard.jpg', img: null, zoom: 1, dx: 0, dy: 0, grade: 'bw' },
    ],
  };
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`cannot load ${src}`));
    img.src = src;
  });
}

function drawPlaceholder(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#3b1160');
  g.addColorStop(0.6, '#a3136b');
  g.addColorStop(1, '#ff8a3d');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `700 ${Math.max(14, h * 0.08)}px "DejaVu Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Add a photo', x + w / 2, y + h / 2);
}

function drawPanel(ctx, panel, clip, w, h) {
  ctx.save();
  ctx.beginPath();
  if (clip.kind === 'rect') {
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
  } else {
    ctx.moveTo(clip.points[0][0], clip.points[0][1]);
    for (let i = 1; i < clip.points.length; i += 1) ctx.lineTo(clip.points[i][0], clip.points[i][1]);
    ctx.closePath();
  }
  ctx.clip();
  // Bounds of the clip, for the cover fit.
  const xs = clip.kind === 'rect' ? [clip.x, clip.x + clip.w] : clip.points.map((p) => p[0]);
  const ys = clip.kind === 'rect' ? [clip.y, clip.y + clip.h] : clip.points.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const pw = x1 - x0;
  const ph = y1 - y0;
  if (panel.img) {
    const grade = GRADES[panel.grade] || GRADES['as-shot'];
    ctx.filter = grade.filter;
    const scale = Math.max(pw / panel.img.width, ph / panel.img.height) * panel.zoom;
    const dw = panel.img.width * scale;
    const dh = panel.img.height * scale;
    const cx = x0 + pw / 2 + panel.dx * pw;
    const cy = y0 + ph / 2 + panel.dy * ph;
    ctx.drawImage(panel.img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.filter = 'none';
  } else {
    drawPlaceholder(ctx, x0, y0, pw, ph);
  }
  ctx.restore();
  // Thin frame around the panel.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.5, w * 0.0016);
  ctx.beginPath();
  if (clip.kind === 'rect') {
    ctx.rect(clip.x, clip.y, clip.w, clip.h);
  } else {
    ctx.moveTo(clip.points[0][0], clip.points[0][1]);
    for (let i = 1; i < clip.points.length; i += 1) ctx.lineTo(clip.points[i][0], clip.points[i][1]);
    ctx.closePath();
  }
  ctx.stroke();
  ctx.restore();
}

function drawPalm(ctx, x, y, s, flip) {
  // Trunk: a gentle curve leaning away from flip.
  const lean = flip ? -1 : 1;
  ctx.save();
  ctx.strokeStyle = '#1c0b33';
  ctx.fillStyle = '#1c0b33';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 10 * s, y - 90 * s, x + lean * 26 * s, y - 170 * s);
  ctx.lineWidth = Math.max(3, 11 * s);
  ctx.stroke();
  const cx = x + lean * 26 * s;
  const cy = y - 170 * s;
  // Fronds: curves drooping downward from the crown.
  ctx.lineWidth = Math.max(2, 5 * s);
  for (let k = 0; k < 6; k += 1) {
    const theta = (-75 + k * 30) * (Math.PI / 180);
    const lx = Math.sin(theta);
    const ly = Math.cos(theta);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + lx * 52 * s, cy + ly * 16 * s - 6 * s, cx + lx * 100 * s, cy + ly * 62 * s);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4 * s, 7 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBand(ctx, state, w, h) {
  const bandTop = h * (1 - BAND);
  const bandH = h * BAND;
  // Sky: purple into magenta into orange.
  const g = ctx.createLinearGradient(0, bandTop, 0, h);
  g.addColorStop(0, '#3b1160');
  g.addColorStop(0.55, '#a3136b');
  g.addColorStop(1, '#ff8a3d');
  ctx.fillStyle = g;
  ctx.fillRect(0, bandTop, w, bandH);
  // Sun disc behind the caption, kept inside the band: a disc any bigger
  // rises into the photo panels and drowns the subtitle in bright yellow.
  const sunR = bandH * 0.62;
  const sunX = w * 0.5;
  const sunY = bandTop + bandH * 0.55;
  const sg = ctx.createRadialGradient(sunX, sunY, sunR * 0.1, sunX, sunY, sunR);
  sg.addColorStop(0, '#ffe98a');
  sg.addColorStop(0.7, '#ffb13d');
  sg.addColorStop(1, '#ff8a3d');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  // Skyline silhouette along the bottom.
  const buildings = [
    [0.0, 0.055, 0.42], [0.055, 0.04, 0.3], [0.095, 0.06, 0.55], [0.155, 0.045, 0.34],
    [0.2, 0.07, 0.62], [0.27, 0.05, 0.4], [0.32, 0.06, 0.5], [0.38, 0.045, 0.3],
    [0.62, 0.05, 0.46], [0.67, 0.06, 0.6], [0.73, 0.045, 0.34], [0.775, 0.055, 0.5],
    [0.83, 0.04, 0.3], [0.87, 0.06, 0.58], [0.93, 0.07, 0.44],
  ];
  ctx.fillStyle = '#1c0b33';
  for (const [fx, fw, fh] of buildings) {
    const bw = w * fw;
    const bh = bandH * fh;
    ctx.fillRect(w * fx, h - bh, bw, bh);
  }
  // Palms at both edges.
  drawPalm(ctx, w * 0.045, h - bandH * 0.06, bandH / 150, false);
  drawPalm(ctx, w * 0.955, h - bandH * 0.06, bandH / 150, true);
  // Caption: bold, dark outline, fitted to the width.
  const color = CAPTION_COLORS[state.color] || CAPTION_COLORS.gold;
  let size = bandH * 0.52;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const setFont = (px) => {
    ctx.font = `700 ${px}px "DejaVu Sans", sans-serif`;
  };
  setFont(size);
  const maxW = w * 0.94;
  while (ctx.measureText(state.caption).width > maxW && size > bandH * 0.16) {
    size *= 0.94;
    setFont(size);
  }
  const capY = bandTop + bandH * 0.44;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#241040';
  ctx.lineWidth = Math.max(2, size * 0.14);
  ctx.strokeText(state.caption, w / 2, capY);
  ctx.fillStyle = color;
  ctx.fillText(state.caption, w / 2, capY);
  // Subtitle: small, letter-spaced, white, with the same dark outline as
  // the caption so it stays readable where it crosses the sun disc.
  const subSize = Math.max(10, bandH * 0.13);
  ctx.font = `400 ${subSize}px "DejaVu Sans", sans-serif`;
  try {
    ctx.letterSpacing = `${Math.max(2, subSize * 0.32)}px`;
  } catch { /* older canvas: no letter spacing */ }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#241040';
  ctx.lineWidth = Math.max(1.5, subSize * 0.18);
  ctx.strokeText(state.subtitle.toUpperCase(), w / 2, bandTop + bandH * 0.82);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(state.subtitle.toUpperCase(), w / 2, bandTop + bandH * 0.82);
  try {
    ctx.letterSpacing = '0px';
  } catch { /* ignore */ }
}

// Draw the whole cover onto the preview canvas (scaled to fit on screen).
export function renderCover(canvas, state, pw, ph) {
  const { w, h } = SIZES[state.size] || SIZES.wide;
  // Keep the preview's aspect equal to the cover's, scaled to fit pw×ph.
  const scale = Math.min(pw / w, ph / h);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a1033';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Draw at export size on an offscreen canvas, then scale down: one code
  // path for preview and export, so what you see is what you get.
  const full = document.createElement('canvas');
  full.width = w;
  full.height = h;
  const fctx = full.getContext('2d');
  fctx.fillStyle = '#1a1033';
  fctx.fillRect(0, 0, w, h);
  const clips = layoutPanels(state.layout, w, h);
  const count = LAYOUTS[state.layout] ? LAYOUTS[state.layout].panels : 3;
  for (let i = 0; i < count; i += 1) {
    drawPanel(fctx, state.panels[i], clips[i], w, h);
  }
  drawBand(fctx, state, w, h);
  ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// The cover at export size, as a PNG data URL.
export function exportPNG(state, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a1033';
  ctx.fillRect(0, 0, w, h);
  const clips = layoutPanels(state.layout, w, h);
  const count = LAYOUTS[state.layout] ? LAYOUTS[state.layout].panels : 3;
  for (let i = 0; i < count; i += 1) {
    drawPanel(ctx, state.panels[i], clips[i], w, h);
  }
  drawBand(ctx, state, w, h);
  return canvas.toDataURL('image/png');
}

// Preview size on screen for each export size (max dimension ~960).
export const PREVIEW = {
  square: { w: 760, h: 760 },
  portrait: { w: 640, h: 800 },
  wide: { w: 960, h: 540 },
};

// Sunset Cover Studio — cover renderer.
//
// Draws the whole cover on a 2D canvas, with nothing fetched and nothing
// random: a code-drawn sunset sky, three photo panels in one of three
// layouts, and a caption band with a slatted sun, a skyline, palm
// silhouettes and bold auto-fitting lettering. The caller hands in loaded
// images (or null for an empty panel); this file only draws.

/** Export sizes, by the radio value the editor uses. */
export const SIZES = {
  square: [1080, 1080],
  portrait: [1080, 1350],
  wide: [1920, 1080],
};

/** Layout names, in the order the editor lists them. */
export const LAYOUTS = ['grid', 'stripes', 'boulevard'];

/** The canvas filter each colour grade paints a panel with. */
export const GRADES = {
  sunset: 'saturate(1.7) sepia(0.45) hue-rotate(-12deg) contrast(1.12) brightness(1.05)',
  neon: 'saturate(1.9) contrast(1.15) brightness(1.04)',
  bw: 'grayscale(1) contrast(1.15) brightness(1.05)',
  'as-shot': 'none',
};

/** Caption ink, by the colour radio value. */
export const CAPTION_COLORS = {
  white: '#ffffff',
  pink: '#ff7ad9',
  gold: '#ffc94d',
  cyan: '#7fe7ff',
};

/** A small deterministic generator, so the skyline is the same every render. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The three panel shapes of a layout: rects, or polygons for the stripes. */
export function panelShapes(layout, width, panelsHeight) {
  const gutter = Math.max(6, Math.round(width * 0.008));
  if (layout === 'boulevard') {
    const heroHeight = Math.round(panelsHeight * 0.58);
    const lowerTop = heroHeight + gutter;
    const lowerHeight = panelsHeight - lowerTop;
    const halfWidth = Math.round((width - gutter) / 2);
    return [
      { kind: 'rect', x: 0, y: 0, w: width, h: heroHeight },
      { kind: 'rect', x: 0, y: lowerTop, w: halfWidth, h: lowerHeight },
      { kind: 'rect', x: halfWidth + gutter, y: lowerTop, w: width - halfWidth - gutter, h: lowerHeight },
    ];
  }
  if (layout === 'stripes') {
    const slant = Math.round(width * 0.09);
    const third = width / 3;
    const shapes = [];
    for (let i = 0; i < 3; i += 1) {
      const topLeft = Math.round(i * third);
      const topRight = Math.round((i + 1) * third);
      shapes.push({
        kind: 'poly',
        points: [
          [topLeft, 0],
          [topRight, 0],
          [topRight + slant, panelsHeight],
          [topLeft + slant, panelsHeight],
        ],
        x: topLeft,
        y: 0,
        w: topRight - topLeft + slant,
        h: panelsHeight,
      });
    }
    return shapes;
  }
  // Vice grid: a big hero panel left, two stacked panels right.
  const heroWidth = Math.round(width * 0.62);
  const rightX = heroWidth + gutter;
  const rightWidth = width - rightX;
  const topHeight = Math.round((panelsHeight - gutter) / 2);
  return [
    { kind: 'rect', x: 0, y: 0, w: heroWidth, h: panelsHeight },
    { kind: 'rect', x: rightX, y: 0, w: rightWidth, h: topHeight },
    { kind: 'rect', x: rightX, y: topHeight + gutter, w: rightWidth, h: panelsHeight - topHeight - gutter },
  ];
}

/** Trace a panel shape as the current path, for clipping or stroking. */
function traceShape(ctx, shape) {
  ctx.beginPath();
  if (shape.kind === 'rect') {
    ctx.rect(shape.x, shape.y, shape.w, shape.h);
  } else {
    ctx.moveTo(shape.points[0][0], shape.points[0][1]);
    for (let i = 1; i < shape.points.length; i += 1) ctx.lineTo(shape.points[i][0], shape.points[i][1]);
    ctx.closePath();
  }
}

/** Paint one photo into its panel: cover-fit, zoomed, panned, graded. */
function drawPanelPhoto(ctx, image, shape, panel) {
  const iw = image.naturalWidth;
  const ih = image.naturalHeight;
  const scale = Math.max(shape.w / iw, shape.h / ih) * panel.zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const spareX = Math.max(0, dw - shape.w);
  const spareY = Math.max(0, dh - shape.h);
  const dx = shape.x + (shape.w - dw) / 2 + panel.x * (spareX / 2);
  const dy = shape.y + (shape.h - dh) / 2 + panel.y * (spareY / 2);
  ctx.save();
  traceShape(ctx, shape);
  ctx.clip();
  ctx.filter = GRADES[panel.grade] || 'none';
  ctx.drawImage(image, dx, dy, dw, dh);
  if (panel.grade === 'neon') {
    // A neon wash over the photo: magenta up top, violet below, blended so
    // the photo's own colours stay readable instead of spinning away.
    ctx.filter = 'none';
    const wash = ctx.createLinearGradient(shape.x, shape.y, shape.x, shape.y + shape.h);
    wash.addColorStop(0, 'rgba(255, 46, 136, 0.22)');
    wash.addColorStop(1, 'rgba(90, 30, 255, 0.20)');
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = wash;
    ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}

/** Paint the placeholder of a panel with no photo yet. */
function drawPanelEmpty(ctx, shape, index, width) {
  ctx.save();
  traceShape(ctx, shape);
  ctx.clip();
  const gradient = ctx.createLinearGradient(shape.x, shape.y, shape.x, shape.y + shape.h);
  gradient.addColorStop(0, '#2b1055');
  gradient.addColorStop(1, '#12081f');
  ctx.fillStyle = gradient;
  ctx.fillRect(shape.x, shape.y, shape.w, shape.h);
  ctx.fillStyle = '#ff9ad5';
  ctx.font = `700 ${Math.max(18, Math.round(width * 0.02))}px "Cover Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`PANEL ${index + 1}`, shape.x + shape.w / 2, shape.y + shape.h / 2 - 14);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = `${Math.max(12, Math.round(width * 0.012))}px "Cover Sans", sans-serif`;
  ctx.fillText('ADD A PHOTO', shape.x + shape.w / 2, shape.y + shape.h / 2 + 16);
  ctx.restore();
}

/** A synthwave sun: a gradient disc with slats cut from its lower half. */
function sunImage(radius) {
  const size = Math.ceil(radius * 2);
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const c = off.getContext('2d');
  const gradient = c.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, '#ffd76a');
  gradient.addColorStop(0.5, '#ff7a3d');
  gradient.addColorStop(1, '#ff2e88');
  c.fillStyle = gradient;
  c.beginPath();
  c.arc(radius, radius, radius, 0, Math.PI * 2);
  c.fill();
  // Slats: gaps that grow thicker towards the bottom of the disc.
  c.globalCompositeOperation = 'destination-out';
  let y = radius + radius * 0.08;
  let gap = Math.max(2, radius * 0.03);
  while (y < size) {
    c.fillRect(0, y, size, gap);
    y += gap + radius * 0.16;
    gap *= 1.7;
  }
  return off;
}

/** A black skyline along the bottom of the band, with a few lit windows. */
function drawSkyline(ctx, bandX, baseline, bandWidth, bandHeight, gap) {
  const rand = mulberry32(7);
  const ink = '#0d0518';
  ctx.fillStyle = ink;
  let x = bandX;
  while (x < bandX + bandWidth) {
    const bw = 26 + rand() * 64;
    const bh = bandHeight * (0.18 + rand() * 0.2);
    // Leave a window where the low sun shows through the city.
    if (gap && x + bw > gap[0] && x < gap[1]) {
      x += bw + 4 + rand() * 10;
      continue;
    }
    ctx.fillRect(x, baseline - bh, bw, bh);
    if (rand() > 0.6) {
      ctx.fillRect(x + bw * 0.35, baseline - bh - 12 - rand() * 14, 4, 12 + rand() * 14);
    }
    // A couple of lit windows on the taller blocks.
    if (bh > bandHeight * 0.42) {
      ctx.fillStyle = '#ffd76a';
      for (let w = 0; w < 3; w += 1) {
        if (rand() > 0.5) ctx.fillRect(x + 6 + rand() * (bw - 12), baseline - bh + 8 + rand() * (bh - 20), 4, 5);
      }
      ctx.fillStyle = ink;
    }
    x += bw + 4 + rand() * 10;
  }
}

/** A leaning palm silhouette: curved trunk, seven drooping fronds. */
function drawPalm(ctx, baseX, baseY, height, lean) {
  const topX = baseX + lean;
  const topY = baseY - height;
  ctx.strokeStyle = '#0d0518';
  ctx.fillStyle = '#0d0518';
  ctx.lineWidth = Math.max(4, height * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(baseX + lean * 0.4, baseY - height * 0.55, topX, topY);
  ctx.stroke();
  ctx.lineWidth = Math.max(3, height * 0.032);
  for (let i = 0; i < 7; i += 1) {
    const angle = Math.PI * (0.08 + (i / 6) * 0.84);
    const len = height * (0.42 + (i % 3) * 0.05);
    const endX = topX + Math.cos(angle) * len * (lean >= 0 ? 1 : -1) * 0.9;
    const endY = topY + Math.sin(angle) * len * 0.55 + height * 0.1;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + (endX - topX) * 0.5, topY - height * 0.1, endX, endY);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(topX, topY, Math.max(4, height * 0.05), 0, Math.PI * 2);
  ctx.fill();
}

/** The largest bold size at which the caption fits the band's width. */
function fitCaptionSize(ctx, text, maxWidth, startSize) {
  let size = startSize;
  ctx.font = `700 ${size}px "Cover Sans", sans-serif`;
  while (size > 24 && ctx.measureText(text).width > maxWidth) {
    size = Math.floor(size * 0.92);
    ctx.font = `700 ${size}px "Cover Sans", sans-serif`;
  }
  return size;
}

/** The caption band: dusk sky, low sun, skyline, palms, caption, subtitle. */
function drawCaptionBand(ctx, state, width, height, bandTop, bandHeight) {
  const sky = ctx.createLinearGradient(0, bandTop, 0, height);
  sky.addColorStop(0, '#241040');
  sky.addColorStop(0.55, '#6d2168');
  sky.addColorStop(1, '#c2453f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, bandTop, width, bandHeight);

  // Low sun, clipped to the band, glowing behind the skyline: a big dome
  // rising from the bottom edge, with a gap in the buildings to show it.
  const sunRadius = bandHeight * 0.95;
  const sunX = width * 0.5;
  const sunY = bandTop + bandHeight * 0.72;
  const glow = ctx.createRadialGradient(sunX, sunY, sunRadius * 0.2, sunX, sunY, sunRadius * 2.1);
  glow.addColorStop(0, 'rgba(255, 150, 60, 0.55)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - sunRadius * 2.1, bandTop, sunRadius * 4.2, bandHeight);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, bandTop, width, bandHeight);
  ctx.clip();
  ctx.drawImage(sunImage(sunRadius), sunX - sunRadius, sunY - sunRadius);
  ctx.restore();

  drawSkyline(ctx, 0, height, width, bandHeight, [sunX - sunRadius * 0.85, sunX + sunRadius * 0.85]);
  drawPalm(ctx, width * 0.055, height + 4, bandHeight * 0.92, width * 0.018);
  drawPalm(ctx, width * 0.95, height + 4, bandHeight * 0.8, -width * 0.015);

  // Caption: bold, auto-fitting, dark outline, soft shadow.
  const caption = (state.caption || '').trim() || 'SUNSET HEIST';
  const ink = CAPTION_COLORS[state.color] || CAPTION_COLORS.gold;
  const startSize = Math.round(bandHeight * 0.46);
  const size = fitCaptionSize(ctx, caption, width * 0.9, startSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${size}px "Cover Sans", sans-serif`;
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.round(size * 0.06);
  ctx.shadowOffsetY = Math.round(size * 0.03);
  ctx.strokeStyle = '#12081f';
  ctx.lineWidth = Math.max(3, Math.round(size * 0.11));
  const captionY = bandTop + bandHeight * 0.4;
  ctx.strokeText(caption, width / 2, captionY);
  ctx.fillStyle = ink;
  ctx.fillText(caption, width / 2, captionY);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Subtitle: small, letter-spaced, under the caption.
  const subtitle = (state.subtitle || '').trim();
  if (subtitle !== '') {
    const spaced = subtitle.split(' ').map((word) => word.split('').join(' ')).join('   ');
    ctx.font = `400 ${Math.max(14, Math.round(bandHeight * 0.13))}px "Cover Sans", sans-serif`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillText(spaced, width / 2, bandTop + bandHeight * 0.84);
  }
}

/**
 * Draw the whole cover on `canvas` from `state`:
 *   state.layout  'grid' | 'stripes' | 'boulevard'
 *   state.size    'square' | 'portrait' | 'wide'
 *   state.caption, state.subtitle, state.color
 *   state.panels  [{ img, zoom, x, y, grade }] — img null when empty.
 * The canvas is resized to the export size and drawn at full resolution.
 */
export function drawCover(canvas, state) {
  const [width, height] = SIZES[state.size] || SIZES.wide;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const bandHeight = Math.round(height * 0.22);
  const bandTop = height - bandHeight;
  const panelsHeight = bandTop;

  // Sunset sky behind everything.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#160a2e');
  sky.addColorStop(0.45, '#4b1d5e');
  sky.addColorStop(0.75, '#b83a5e');
  sky.addColorStop(1, '#ff7a3d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // The three photo panels, with white poster borders.
  const shapes = panelShapes(state.layout, width, panelsHeight);
  shapes.forEach((shape, i) => {
    const panel = state.panels[i];
    if (panel && panel.img) drawPanelPhoto(ctx, panel.img, shape, panel);
    else drawPanelEmpty(ctx, shape, i, width);
    ctx.save();
    traceShape(ctx, shape);
    ctx.strokeStyle = '#fff6ea';
    ctx.lineWidth = Math.max(3, Math.round(width * 0.003));
    ctx.stroke();
    ctx.restore();
  });

  drawCaptionBand(ctx, state, width, height, bandTop, bandHeight);
}

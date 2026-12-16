/**
 * The sample artwork printed on the hero's products, drawn at runtime on canvases (no image files,
 * no third-party artwork). Every design is invented for the hero: "YOUR LOGO" marks and made-up
 * event copy, in the logo's navy and orange on cream.
 */

/** The logo's navy: the dark ink of every sample design. */
export const INK = '#121c60';
/** Deeper navy for the glossy card fronts, which the studio light brightens. */
const INK_DEEP = '#080d33';
export const CREAM = '#f7f4ee';
export const ORANGE = '#db4605';
export const PEACH = '#f4c9ae';
export const SAGE = '#a7b59c';
export const KRAFT = '#b88a5a';

const SANS = "'Inter Variable', 'Inter', system-ui, sans-serif";
/** The homepage headline face, so the sample designs match the page. */
const DISPLAY = "'Archivo Variable', 'Arial Black', sans-serif";

function sheet(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  return canvas;
}

/** The round "logo" every sample uses: a ring with a triangle, as a customer's mark would sit. */
function mark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.46, y + r * 0.34);
  ctx.lineTo(x, y - r * 0.5);
  ctx.lineTo(x + r * 0.46, y + r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, colour: string, { weight = 600, font = SANS, align = 'left', spacing = 0 }: { weight?: number; font?: string; align?: CanvasTextAlign; spacing?: number } = {}) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (spacing) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(value, x, y);
  ctx.restore();
}

function rule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string) {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
}

/** Business card front (89 × 51 mm): navy, orange mark, cream type. */
export const cardFront = () =>
  sheet(890, 510, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, INK_DEEP);
    mark(ctx, 120, 140, 52, ORANGE);
    text(ctx, 'YOUR LOGO', 200, 160, 54, CREAM, { weight: 700, spacing: 4 });
    rule(ctx, 70, 300, 120, 6, ORANGE);
    text(ctx, 'Your Name', 70, 380, 44, CREAM, { weight: 600 });
    text(ctx, 'Founder · yourbrand.example', 70, 440, 30, '#b7b2a8', { weight: 400 });
  });

/** Business card back: cream with the mark. */
export const cardBack = () =>
  sheet(890, 510, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, CREAM);
    mark(ctx, w / 2, h / 2 - 20, 70, INK);
    text(ctx, 'yourbrand.example', w / 2, h - 70, 30, INK, { weight: 500, align: 'center' });
  });

/** A5 flyer (148 × 210 mm): a sun over hills and an event headline. */
export const flyer = () =>
  sheet(740, 1050, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, CREAM);
    rule(ctx, 0, 0, w, 600, PEACH);
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(520, 230, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SAGE;
    ctx.beginPath();
    ctx.moveTo(0, 600);
    ctx.lineTo(0, 430);
    ctx.quadraticCurveTo(200, 300, 380, 470);
    ctx.quadraticCurveTo(560, 380, w, 460);
    ctx.lineTo(w, 600);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(0, 600);
    ctx.lineTo(0, 520);
    ctx.quadraticCurveTo(300, 400, w, 560);
    ctx.lineTo(w, 600);
    ctx.fill();
    text(ctx, 'Summer', 60, 730, 110, INK, { weight: 800, font: DISPLAY, spacing: -2 });
    text(ctx, 'Market', 60, 840, 110, ORANGE, { weight: 800, font: DISPLAY, spacing: -2 });
    text(ctx, 'SAT 12 · 10 AM – 6 PM', 64, 920, 30, INK, { weight: 600, spacing: 3 });
    rule(ctx, 64, 960, w - 128, 3, INK);
    text(ctx, 'yourbrand.example', 64, 1010, 26, '#5c5952', { weight: 500 });
    mark(ctx, w - 100, 995, 26, INK);
  });

/** Tri-fold brochure, outside (three 99 × 210 mm panels side by side). */
export const brochure = () =>
  sheet(1188, 840, (ctx, w, h) => {
    const p = w / 3;
    rule(ctx, 0, 0, p, h, SAGE);
    rule(ctx, p, 0, p, h, CREAM);
    rule(ctx, p * 2, 0, p, h, INK);
    // Left panel: a pattern of circles.
    ctx.fillStyle = CREAM;
    for (let row = 0; row < 6; row++) for (let col = 0; col < 3; col++) {
      ctx.globalAlpha = (row + col) % 2 ? 0.35 : 0.8;
      ctx.beginPath();
      ctx.arc(66 + col * 132, 90 + row * 132, 46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Middle panel: text.
    text(ctx, 'What', p + 44, 200, 64, INK, { weight: 800, font: DISPLAY, spacing: -2 });
    text(ctx, 'we make', p + 44, 270, 64, INK, { weight: 800, font: DISPLAY, spacing: -2 });
    for (let i = 0; i < 6; i++) rule(ctx, p + 44, 340 + i * 44, p - 88 - (i % 3) * 60, 12, '#c9c3b6');
    rule(ctx, p + 44, 660, 90, 8, ORANGE);
    // Right panel: the cover.
    mark(ctx, p * 2 + p / 2, 260, 80, ORANGE);
    text(ctx, 'YOUR LOGO', p * 2 + p / 2, 430, 44, CREAM, { weight: 700, align: 'center', spacing: 4 });
    text(ctx, 'Studio guide 2027', p * 2 + p / 2, 490, 28, '#b7b2a8', { weight: 400, align: 'center' });
  });

/** Brochure inside: three plain panels with a soft rule (the folds face away). */
export const brochureInside = () =>
  sheet(1188, 840, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, CREAM);
    for (let i = 0; i < 3; i++) rule(ctx, i * (w / 3) + 44, 120, 120, 8, ORANGE);
  });

/** Tuck box faces (front 70 × 110 mm): orange with the mark. */
export const boxFront = () =>
  sheet(560, 880, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, ORANGE);
    rule(ctx, 0, h - 150, w, 150, INK);
    mark(ctx, w / 2, 330, 120, CREAM);
    text(ctx, 'YOUR LOGO', w / 2, 560, 52, CREAM, { weight: 700, align: 'center', spacing: 5 });
    text(ctx, 'Hand-poured · 200 g', w / 2, h - 60, 30, CREAM, { weight: 500, align: 'center' });
  });

export const boxSide = () =>
  sheet(400, 880, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, ORANGE);
    rule(ctx, 0, h - 150, w, 150, INK);
    ctx.strokeStyle = 'rgba(247,244,238,0.55)';
    ctx.lineWidth = 6;
    for (let y = 80; y < h - 200; y += 70) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(w - 40, y + 20);
      ctx.stroke();
    }
  });

export const boxTop = () =>
  sheet(560, 400, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, INK);
    mark(ctx, w / 2, h / 2, 70, ORANGE);
  });

/** Paper bag front (kraft, one-colour logo). */
export const bagFront = () =>
  sheet(640, 800, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, KRAFT);
    // Paper fibre.
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(60,35,10,0.06)';
      ctx.fillRect((i * 137) % w, (i * 251) % h, 2 + (i % 5), 1);
    }
    rule(ctx, 0, 0, w, 60, 'rgba(60,35,10,0.10)');
    mark(ctx, w / 2, 360, 110, INK);
    text(ctx, 'YOUR LOGO', w / 2, 560, 56, INK, { weight: 700, align: 'center', spacing: 5 });
  });

export const bagSide = () =>
  sheet(320, 800, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, '#a97d50');
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(w / 2 - 2, 0, 4, h);
  });

/** Mug wrap (front panel, 2.57 : 1): an orange band with a greeting. */
export const mugWrap = () =>
  sheet(1440, 560, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, '#f6f5f1');
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 300);
    ctx.bezierCurveTo(360, 180, 700, 420, w, 260);
    ctx.lineTo(w, h);
    ctx.fill();
    text(ctx, 'good morning', w / 2, 208, 128, INK, { weight: 800, font: DISPLAY, align: 'center', spacing: -3 });
    mark(ctx, 720, 430, 56, CREAM);
  });

/** A roll of round product labels on a white liner (the strip around the roll). */
export const labelStrip = () =>
  sheet(1600, 320, (ctx, w, h) => {
    rule(ctx, 0, 0, w, h, '#fbfaf7');
    const colours = [ORANGE, INK, SAGE];
    for (let i = 0; i < 8; i++) {
      const x = 100 + i * 200;
      ctx.fillStyle = colours[i % 3]!;
      ctx.beginPath();
      ctx.arc(x, h / 2, 86, 0, Math.PI * 2);
      ctx.fill();
      mark(ctx, x, h / 2 - 18, 30, i % 3 === 0 ? CREAM : i % 3 === 1 ? ORANGE : INK);
      text(ctx, 'FRESH', x, h / 2 + 48, 26, i % 3 === 2 ? INK : CREAM, { weight: 700, align: 'center', spacing: 3 });
    }
  });

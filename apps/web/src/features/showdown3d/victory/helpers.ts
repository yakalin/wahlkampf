/**
 * Kleine Zeichen-Helfer für die Satire-Requisiten der Sieger-Animationen.
 * Alle Texturen werden prozedural auf Canvas gezeichnet (keine externen Assets).
 */
import * as THREE from 'three';

export function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, c);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Einfache Text-Plakette (transparent) für Requisiten. */
export function makeTextPlate(
  text: string,
  opts: {
    width?: number;
    height?: number;
    background?: string;
    border?: string;
    color?: string;
    fontSize?: number;
    font?: string;
    radius?: number;
  } = {},
): THREE.CanvasTexture {
  const w = opts.width ?? 512;
  const h = opts.height ?? 160;
  return makeCanvasTexture(w, h, (ctx) => {
    ctx.clearRect(0, 0, w, h);
    if (opts.background) {
      ctx.fillStyle = opts.background;
      roundedRect(ctx, 6, 6, w - 12, h - 12, opts.radius ?? 24);
      ctx.fill();
    }
    if (opts.border) {
      ctx.lineWidth = Math.max(4, h * 0.06);
      ctx.strokeStyle = opts.border;
      roundedRect(ctx, 6, 6, w - 12, h - 12, opts.radius ?? 24);
      ctx.stroke();
    }
    ctx.fillStyle = opts.color ?? '#0b1220';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = opts.fontSize ?? Math.round(h * 0.5);
    const family = opts.font ?? 'Inter, system-ui, sans-serif';
    ctx.font = `900 ${size}px ${family}`;
    while (ctx.measureText(text).width > w - 48 && size > 18) {
      size -= 4;
      ctx.font = `900 ${size}px ${family}`;
    }
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

/** Weicher runder Nebel-/Staub-Fleck (Radialgradient). */
export function makeSoftBlobTexture(rgb: string, innerAlpha = 0.8): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
    g.addColorStop(0, `rgba(${rgb},${innerAlpha})`);
    g.addColorStop(0.55, `rgba(${rgb},${innerAlpha * 0.45})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
}

/** Fantasie-Geldschein (kein Euro-Motiv): „WAHLKAMPF-TALER“ mit Stern und Kuppel-Symbol. */
export function makeFantasyBillTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = '#5fae7a';
    roundedRect(ctx, 4, 4, 248, 120, 16);
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#2f6b4b';
    roundedRect(ctx, 12, 12, 232, 104, 12);
    ctx.stroke();
    ctx.strokeStyle = '#eaf7ee';
    ctx.lineWidth = 3;
    roundedRect(ctx, 22, 22, 212, 84, 8);
    ctx.stroke();
    // Kuppel-Symbol
    ctx.fillStyle = '#eaf7ee';
    ctx.beginPath();
    ctx.arc(58, 64, 24, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(34, 64, 48, 8);
    ctx.fillStyle = '#5fae7a';
    ctx.fillRect(56, 46, 4, 18);
    ctx.fillStyle = '#f7e6a8';
    ctx.beginPath();
    ctx.arc(58, 32, 6, 0, Math.PI * 2);
    ctx.fill();
    // Nominal + Text
    ctx.fillStyle = '#f7f4e3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 34px Inter, system-ui, sans-serif';
    ctx.fillText('100', 212, 44);
    ctx.font = '900 20px Inter, system-ui, sans-serif';
    ctx.fillText('WAHLKAMPF-TALER', 146, 72);
    ctx.font = '700 16px Inter, system-ui, sans-serif';
    ctx.fillText('FANTASIE-SCHEIN', 140, 98);
  });
}

/** Scribble-Notizzettel für die Erinnerungslücke. */
export function makeNoteTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(192, 240, (ctx) => {
    ctx.fillStyle = '#f7f3e3';
    ctx.fillRect(0, 0, 192, 240);
    ctx.strokeStyle = '#c9c2a6';
    ctx.lineWidth = 2;
    for (let y = 44; y < 228; y += 22) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(178, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#c94a3d';
    ctx.fillRect(0, 0, 192, 26);
    ctx.strokeStyle = '#39445e';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let row = 0; row < 5; row++) {
      const y = 60 + row * 24;
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.bezierCurveTo(54, y - 9, 82, y + 9, 112, y - 2);
      ctx.bezierCurveTo(134, y - 8, 152, y + 6, 174, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#c94a3d';
    ctx.font = '900 58px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('?', 176, 224);
  });
}

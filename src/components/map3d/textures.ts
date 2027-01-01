import * as THREE from 'three';
import { CELL_H, CELL_W, GRID_COLS, GRID_ROWS, MAP_HEIGHT, MAP_WIDTH } from '../../game/data';
import { GRATICULE_PATH } from '../../game/mapGeometry';
import type { FactionId } from '../../game/types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  wrap: THREE.Wrapping = THREE.ClampToEdgeWrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Medium-light gray tabletop ocean texture with subtle blue graticule curves
 * and campaign grid lines matching the user's preferred aesthetic.
 */
export function createOceanTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const [canvas, ctx] = makeCanvas(w, h);
  const sx = w / MAP_WIDTH;
  const sy = h / MAP_HEIGHT;

  // Radial medium-light gray sea gradient (tuned for ACES PBR lighting so it reads gray, not white)
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.46, w * 0.04, w * 0.5, h * 0.5, w * 0.62);
  grad.addColorStop(0, '#9ea7b4');
  grad.addColorStop(0.58, '#8f99a7');
  grad.addColorStop(1, '#7f8a99');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper/board micro-grain for physical tabletop feel
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 6500; i++) {
    const gx = (i * 197.3) % w;
    const gy = (i * 353.7) % h;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Subtle campaign grid (60 x 30) in crisp light blue
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < GRID_COLS; c++) {
    const x = c * CELL_W * sx;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let r = 1; r < GRID_ROWS; r++) {
    const y = r * CELL_H * sy;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Natural Earth blue graticule curves
  ctx.save();
  ctx.scale(sx, sy);
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.28)';
  ctx.lineWidth = 0.75;
  if (typeof Path2D !== 'undefined') {
    ctx.stroke(new Path2D(GRATICULE_PATH));
  }
  ctx.restore();

  // Inner blue border pinstripe framing the ocean plate
  ctx.strokeStyle = 'rgba(29, 78, 216, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  return finalizeTexture(canvas, maxAnisotropy);
}

/** Smooth dark matte desk texture beneath the tabletop game board. */
export function createDeskTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#0e1620';
  ctx.fillRect(0, 0, size, size);

  // Subtle matte slate micro-variation (no sharp banding lines)
  for (let i = 0; i < 4800; i++) {
    const x = (i * 193.7) % size;
    const y = (i * 317.1) % size;
    const s = (i % 3) + 2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.018)' : 'rgba(2,6,23,0.032)';
    ctx.fillRect(x, y, s, s);
  }

  return finalizeTexture(canvas, maxAnisotropy, THREE.RepeatWrapping);
}

/** Crisp pole-less flag texture for each of the 11 playable factions + neutral. */
export function createFlagTexture(faction: FactionId, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 160;
  const h = 112;
  const [canvas, ctx] = makeCanvas(w, h);

  ctx.fillStyle = faction === 'neutral' ? '#cbd5e1' : '#ffffff';
  ctx.fillRect(0, 0, w, h);

  switch (faction) {
    case 'usa':
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, w, h * 0.2);
      ctx.fillRect(0, h * 0.4, w, h * 0.2);
      ctx.fillRect(0, h * 0.8, w, h * 0.2);
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 0, w * 0.45, h * 0.56);
      ctx.fillStyle = '#f8fafc';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.beginPath();
          ctx.arc(w * (0.08 + c * 0.1), h * (0.11 + r * 0.16), 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    case 'china':
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(w * 0.27, h * 0.34, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.45, h * 0.2, 5, 0, Math.PI * 2);
      ctx.arc(w * 0.5, h * 0.34, 5, 0, Math.PI * 2);
      ctx.arc(w * 0.46, h * 0.48, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'russia':
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h / 3);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, h / 3, w, h / 3);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, (2 * h) / 3, w, h / 3);
      break;
    case 'eu':
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#facc15';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(w * 0.5 + Math.cos(a) * 32, h * 0.5 + Math.sin(a) * 32, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'latam':
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * 0.5);
      ctx.lineTo(w * 0.5, h * 0.12);
      ctx.lineTo(w * 0.92, h * 0.5);
      ctx.lineTo(w * 0.5, h * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 21, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'japan':
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 31, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'sk':
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 26, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(18, 18); ctx.lineTo(38, 32);
      ctx.moveTo(w - 38, 32); ctx.lineTo(w - 18, 18);
      ctx.moveTo(18, h - 18); ctx.lineTo(38, h - 32);
      ctx.moveTo(w - 38, h - 32); ctx.lineTo(w - 18, h - 18);
      ctx.stroke();
      break;
    case 'india':
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(0, 0, w, h / 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h / 3, w, h / 3);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, (2 * h) / 3, w, h / 3);
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 14, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'iran':
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 0, w, h / 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h / 3, w, h / 3);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, (2 * h) / 3, w, h / 3);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'israel':
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, h * 0.14, w, h * 0.14);
      ctx.fillRect(0, h * 0.72, w, h * 0.14);
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.34);
      ctx.lineTo(w * 0.62, h * 0.58);
      ctx.lineTo(w * 0.38, h * 0.58);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.66);
      ctx.lineTo(w * 0.62, h * 0.42);
      ctx.lineTo(w * 0.38, h * 0.42);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'nk':
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h * 0.18, w, h * 0.64);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, h * 0.24, w, h * 0.52);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(w * 0.36, h * 0.5, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(w * 0.36, h * 0.5, 9, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(10, 10, w - 20, h - 20);
      break;
  }

  // Crisp dark border around flag edges
  ctx.strokeStyle = '#0a0f18';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  return finalizeTexture(canvas, maxAnisotropy);
}

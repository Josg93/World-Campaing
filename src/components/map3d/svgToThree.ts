import * as THREE from 'three';
import { MAP_HEIGHT, MAP_WIDTH } from '../../game/data';

export const WORLD_SCALE = 0.1;
export const BOARD_W = MAP_WIDTH * WORLD_SCALE; // 120
export const BOARD_D = MAP_HEIGHT * WORLD_SCALE; // 60

export const OCEAN_Y = 0;
export const LAND_THICKNESS = 1.05;
export const LAND_BEVEL = 0.14;
export const LAND_TOP_Y = OCEAN_Y + LAND_THICKNESS + LAND_BEVEL; // top surface where tokens rest

export interface MapPoint {
  x: number;
  y: number;
}

/** Converts 2D map coordinates ([0..1200, 0..600]) to tabletop 3D world X/Z. */
export function mapToWorldXZ(mx: number, my: number): { x: number; z: number } {
  return {
    x: (mx - MAP_WIDTH / 2) * WORLD_SCALE,
    z: (my - MAP_HEIGHT / 2) * WORLD_SCALE,
  };
}

/** Converts 3D tabletop X/Z back to 2D map coordinates. */
export function worldXZToMap(wx: number, wz: number): { x: number; y: number } {
  return {
    x: wx / WORLD_SCALE + MAP_WIDTH / 2,
    y: wz / WORLD_SCALE + MAP_HEIGHT / 2,
  };
}

/** Parses simple SVG polylines (`M`, `L`, `Z`) into closed vertex rings in map coordinates. */
export function parseSvgSubpaths(d: string): MapPoint[][] {
  const rings: MapPoint[][] = [];
  const tokens = d.match(/[MLZmlz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
  if (!tokens) return rings;

  let current: MapPoint[] = [];
  let cmd = '';
  let i = 0;

  const pushPoint = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const last = current[current.length - 1];
    if (last && Math.abs(last.x - x) < 0.08 && Math.abs(last.y - y) < 0.08) return;
    current.push({ x, y });
  };

  const commit = () => {
    if (current.length >= 3) {
      const first = current[0];
      const last = current[current.length - 1];
      if (Math.abs(first.x - last.x) < 0.08 && Math.abs(first.y - last.y) < 0.08) {
        current.pop();
      }
      if (current.length >= 3) {
        rings.push(current);
      }
    }
    current = [];
  };

  while (i < tokens.length) {
    const t = tokens[i];
    if (/^[MLZmlz]$/.test(t)) {
      cmd = t;
      i += 1;
      if (cmd === 'Z' || cmd === 'z') {
        commit();
      }
      continue;
    }

    if (cmd === 'M' || cmd === 'L') {
      const x = Number(tokens[i]);
      const y = Number(tokens[i + 1]);
      i += 2;
      if (cmd === 'M') {
        if (current.length > 0) commit();
        cmd = 'L';
      }
      pushPoint(x, y);
    } else if (cmd === 'm' || cmd === 'l') {
      const dx = Number(tokens[i]);
      const dy = Number(tokens[i + 1]);
      i += 2;
      const prev = current[current.length - 1] ?? { x: 0, y: 0 };
      if (cmd === 'm') {
        if (current.length > 0) commit();
        cmd = 'l';
      }
      pushPoint(prev.x + dx, prev.y + dy);
    } else {
      i += 1;
    }
  }
  commit();
  return rings;
}

function signedArea(ring: MapPoint[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/**
 * Converts SVG territory subpaths into Three.js Shapes in local XY space
 * ready to be extruded along +Z and rotated `-Math.PI / 2` around X so extrusion rises along +Y.
 */
export function buildTerritoryShapes(svgPath: string): {
  shapes: THREE.Shape[];
  borderLoops: THREE.Vector3[][];
} {
  const rings = parseSvgSubpaths(svgPath);
  const shapes: THREE.Shape[] = [];
  const borderLoops: THREE.Vector3[][] = [];

  for (const ring of rings) {
    if (ring.length < 3) continue;
    const area = Math.abs(signedArea(ring));
    if (area < 0.8) continue;

    // Shape sits in local XY: mapX -> wx, mapY -> -wz (so rotateX(-PI/2) puts it at (wx, +y, wz))
    const shape = new THREE.Shape();
    const loop: THREE.Vector3[] = [];
    for (let i = 0; i < ring.length; i++) {
      const w = mapToWorldXZ(ring[i].x, ring[i].y);
      const sx = w.x;
      const sy = -w.z;
      if (i === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
      loop.push(new THREE.Vector3(sx, sy, 0));
    }
    shape.closePath();
    shapes.push(shape);
    borderLoops.push(loop);
  }

  return { shapes, borderLoops };
}

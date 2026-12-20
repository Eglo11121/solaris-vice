import { clamp } from './math';

/** Playable field covering the oval circuit, infield, and runoff. */
export const WORLD = {
  minX: -198,
  maxX: 198,
  minZ: -158,
  maxZ: 158,
  maxY: 88,
  minY: 0,
};

export interface BoundHit {
  x: number;
  y: number;
  z: number;
  hit: boolean;
  ceiling: boolean;
}

export function insideWorld(x: number, z: number, pad = 0): boolean {
  return x >= WORLD.minX + pad && x <= WORLD.maxX - pad && z >= WORLD.minZ + pad && z <= WORLD.maxZ - pad;
}

export function nearBoundary(x: number, y: number, z: number, margin = 10): boolean {
  return (
    x < WORLD.minX + margin ||
    x > WORLD.maxX - margin ||
    z < WORLD.minZ + margin ||
    z > WORLD.maxZ - margin ||
    y > WORLD.maxY - margin
  );
}

/** Soft clamp with a small inward bounce so vehicles never leave the barriers. */
export function clampToWorld(
  x: number,
  y: number,
  z: number,
  vx = 0,
  vz = 0,
  bounce = 0.28,
): BoundHit & { vx: number; vz: number } {
  let hit = false;
  let ceiling = false;
  if (x < WORLD.minX) {
    x = WORLD.minX;
    vx = Math.abs(vx) * bounce;
    hit = true;
  } else if (x > WORLD.maxX) {
    x = WORLD.maxX;
    vx = -Math.abs(vx) * bounce;
    hit = true;
  }
  if (z < WORLD.minZ) {
    z = WORLD.minZ;
    vz = Math.abs(vz) * bounce;
    hit = true;
  } else if (z > WORLD.maxZ) {
    z = WORLD.maxZ;
    vz = -Math.abs(vz) * bounce;
    hit = true;
  }
  if (y > WORLD.maxY) {
    y = WORLD.maxY;
    ceiling = true;
    hit = true;
  }
  if (y < WORLD.minY) y = WORLD.minY;
  return { x, y: clamp(y, WORLD.minY, WORLD.maxY), z, hit, ceiling, vx, vz };
}

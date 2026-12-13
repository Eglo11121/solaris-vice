import { clamp } from "../engine/math";

export const CRIME_HEAT = {
  theft: 18,
  policeTheft: 30,
  collision: 11,
  ped: 24,
  property: 8,
} as const;

export type Crime = keyof typeof CRIME_HEAT;

/** Heat required to climb into each star, index 1..5. */
const STAR_UP = [0, 8, 20, 36, 54, 74];
/** Heat must fall below this to lose that star. */
const STAR_DOWN = [0, 4, 14, 28, 44, 62];

export interface Wanted {
  heat: number;
  stars: number;
  hiddenTime: number;
  lastX: number;
  lastZ: number;
  lastVx: number;
  lastVz: number;
  hasLast: boolean;
}

export interface SearchCone {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  length: number;
  angle: number;
}

export function createWanted(): Wanted {
  return {
    heat: 0,
    stars: 0,
    hiddenTime: 0,
    lastX: 0,
    lastZ: 0,
    lastVx: 0,
    lastVz: -1,
    hasLast: false,
  };
}

export function starsFromHeat(prev: number, heat: number): number {
  let stars = prev;
  while (stars < 5 && heat >= STAR_UP[stars + 1]) stars += 1;
  while (stars > 0 && heat < STAR_DOWN[stars]) stars -= 1;
  return stars;
}

export function addHeat(w: Wanted, amount: number): void {
  w.heat = clamp(w.heat + amount, 0, 100);
  w.stars = starsFromHeat(w.stars, w.heat);
}

export function makeSearchCone(w: Wanted): SearchCone | null {
  if (!w.hasLast || w.stars <= 0) return null;
  let dx = w.lastVx;
  let dz = w.lastVz;
  const speed = Math.hypot(dx, dz);
  if (speed < 0.6) {
    dx = 0;
    dz = -1;
  } else {
    dx /= speed;
    dz /= speed;
  }
  return {
    x: w.lastX,
    z: w.lastZ,
    dirX: dx,
    dirZ: dz,
    length: 26 + w.stars * 12,
    angle: clamp(1.15 - w.stars * 0.08, 0.45, 1.2),
  };
}

export function inSearchCone(x: number, z: number, cone: SearchCone | null): boolean {
  if (!cone) return false;
  const dx = x - cone.x;
  const dz = z - cone.z;
  const dist = Math.hypot(dx, dz);
  if (dist > cone.length || dist < 0.001) return dist <= cone.length;
  const dot = (dx / dist) * cone.dirX + (dz / dist) * cone.dirZ;
  return dot >= Math.cos(cone.angle * 0.5);
}

export interface WantedTick {
  x: number;
  z: number;
  vx: number;
  vz: number;
  los: boolean;
  speeding: boolean;
}

/**
 * Watched suspects barely cool off. Broken line of sight opens a search cone
 * along the last velocity; heat falls slowly inside it and quickly outside it.
 */
export function tickWanted(w: Wanted, dt: number, ctx: WantedTick): SearchCone | null {
  const step = clamp(dt, 0, 0.05);
  if (ctx.los) {
    w.hiddenTime = 0;
    w.lastX = ctx.x;
    w.lastZ = ctx.z;
    w.lastVx = ctx.vx;
    w.lastVz = ctx.vz;
    w.hasLast = true;
    if (ctx.speeding) {
      const over = Math.hypot(ctx.vx, ctx.vz) - 30;
      if (over > 0) w.heat += step * over * 0.85;
    }
    w.heat -= step * 0.22;
  } else if (w.stars > 0 && w.hasLast) {
    w.hiddenTime += step;
    const cone = makeSearchCone(w);
    const inside = inSearchCone(ctx.x, ctx.z, cone);
    w.heat -= step * (inside ? 0.8 : 3.8);
  } else {
    w.hiddenTime = 0;
    w.heat -= step * 1.6;
  }
  w.heat = clamp(w.heat, 0, 100);
  w.stars = starsFromHeat(w.stars, w.heat);
  if (w.stars <= 0 || ctx.los) return null;
  return makeSearchCone(w);
}

/** 5-star line-of-sight fills a 12s bust meter. Breaking sight drains it. */
export function tickBust(bust: number, dt: number, stars: number, los: boolean): number {
  const step = clamp(dt, 0, 0.05);
  if (stars >= 5 && los) return clamp(bust + step / 12, 0, 1);
  return clamp(bust - step / 7, 0, 1);
}

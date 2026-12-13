import { clamp } from './math';

/** Half-width of a driveable roadway in meters. */
export const ROAD_HALF = 8;

export const AVENUE_X = [-160, -96, -32, 32, 96, 160];
export const STREET_Z = [-128, -64, 0, 64];
export const COASTAL_Z = 120;

export const CITY = {
  minX: -210,
  maxX: 210,
  minZ: -180,
  maxZ: 150,
};

export const OCEAN_Z = 162;
export const BOARDWALK_Z = 142;

export const PIER = {
  x: 0,
  halfW: 9,
  z0: 136,
  z1: 210,
  deckY: 1.05,
};

export interface Aabb {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

export type BuildingStyle = 'deco' | 'tower' | 'plaza';

export interface Building {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  style: BuildingStyle;
  billboard?: string;
  facing: number;
  /** Narrow tower used by Palm Spire so the helipad reads as a spire. */
  spire?: boolean;
}

const ROAD_Z0 = STREET_Z[0];
const ROAD_Z1 = COASTAL_Z;
const ROAD_X0 = AVENUE_X[0];
const ROAD_X1 = AVENUE_X[AVENUE_X.length - 1];

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / l2;
  t = clamp(t, 0, 1);
  const qx = ax + dx * t;
  const qz = az + dz * t;
  return Math.hypot(px - qx, pz - qz);
}

export function nearestRoadDistance(x: number, z: number): number {
  let best = Infinity;
  for (const ax of AVENUE_X) {
    best = Math.min(best, distToSegment(x, z, ax, ROAD_Z0, ax, ROAD_Z1));
  }
  for (const sz of STREET_Z) {
    best = Math.min(best, distToSegment(x, z, ROAD_X0, sz, ROAD_X1, sz));
  }
  best = Math.min(best, distToSegment(x, z, ROAD_X0, COASTAL_Z, ROAD_X1, COASTAL_Z));
  return best;
}

export function isOnRoad(x: number, z: number, margin = 0): boolean {
  return nearestRoadDistance(x, z) <= ROAD_HALF + margin;
}

export function isOnPier(x: number, z: number): boolean {
  return Math.abs(x - PIER.x) <= PIER.halfW && z >= PIER.z0 - 1 && z <= PIER.z1;
}

export function isOnSidewalk(x: number, z: number): boolean {
  if (isOnRoad(x, z) || isOnPier(x, z)) return false;
  if (nearestRoadDistance(x, z) <= ROAD_HALF + 4.8) return true;
  const xMin = ROAD_X0 - 12;
  const xMax = ROAD_X1 + 12;
  if (z > COASTAL_Z + ROAD_HALF && z < OCEAN_Z - 1 && x > xMin && x < xMax) return true;
  return false;
}

/** Extra longitudinal drag. 1 = asphalt, higher bleeds speed. */
export function surfaceDrag(x: number, z: number): number {
  if (isOnRoad(x, z) || isOnPier(x, z)) return 1;
  if (z > OCEAN_Z + 1) return 8;
  if (isOnSidewalk(x, z)) return 2.35;
  return 3.3;
}

export interface RoadSnap {
  x: number;
  z: number;
  axis: 'avenue' | 'street';
  distance: number;
}

export function snapToRoad(x: number, z: number): RoadSnap {
  let best: RoadSnap = { x, z, axis: 'avenue', distance: Infinity };
  for (const ax of AVENUE_X) {
    const d = Math.abs(x - ax);
    if (d < best.distance) best = { x: ax, z, axis: 'avenue', distance: d };
  }
  const streets = [...STREET_Z, COASTAL_Z];
  for (const sz of streets) {
    const d = Math.abs(z - sz);
    if (d < best.distance) best = { x, z: sz, axis: 'street', distance: d };
  }
  return best;
}

export function buildingAabb(b: Building): Aabb {
  return {
    minX: b.x - b.w / 2,
    maxX: b.x + b.w / 2,
    minZ: b.z - b.d / 2,
    maxZ: b.z + b.d / 2,
  };
}

interface Block {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  beach: boolean;
}

function blocks(): Block[] {
  const inset = ROAD_HALF + 3.4;
  const out: Block[] = [];
  for (let i = 0; i < AVENUE_X.length - 1; i++) {
    for (let j = 0; j < STREET_Z.length - 1; j++) {
      out.push({
        x0: AVENUE_X[i] + inset,
        x1: AVENUE_X[i + 1] - inset,
        z0: STREET_Z[j] + inset,
        z1: STREET_Z[j + 1] - inset,
        beach: false,
      });
    }
    const last = STREET_Z[STREET_Z.length - 1];
    out.push({
      x0: AVENUE_X[i] + inset,
      x1: AVENUE_X[i + 1] - inset,
      z0: last + inset,
      z1: COASTAL_Z - inset,
      beach: true,
    });
  }
  return out;
}

interface Landmark {
  name: string;
  x: number;
  z: number;
  h: number;
  style: BuildingStyle;
}

const LANDMARKS: Landmark[] = [
  { name: 'SOLARIS BAY', x: 0, z: 92, h: 114, style: 'tower' },
  { name: 'LUMEN FM', x: -64, z: 92, h: 62, style: 'deco' },
  { name: 'VESPER', x: -128, z: -32, h: 102, style: 'tower' },
  { name: 'APEX', x: 128, z: -32, h: 68, style: 'tower' },
  { name: 'PALM PLAZA', x: 64, z: 92, h: 96, style: 'tower' },
];

function styleFor(beach: boolean, n: number): BuildingStyle {
  if (beach) return n % 2 === 0 ? 'plaza' : 'deco';
  return n % 3 === 0 ? 'tower' : 'deco';
}

export function generateBuildings(): Building[] {
  const list: Building[] = [];
  let n = 0;
  for (const block of blocks()) {
    const cx = (block.x0 + block.x1) / 2;
    const cz = (block.z0 + block.z1) / 2;
    const bw = block.x1 - block.x0;
    const bd = block.z1 - block.z0;
    const landmark = LANDMARKS.find((l) => Math.abs(l.x - cx) < 8 && Math.abs(l.z - cz) < 10);
    if (landmark) {
      const spire = landmark.name === 'PALM PLAZA';
      list.push({
        id: `lm-${landmark.name}`,
        x: cx,
        z: cz,
        w: spire ? Math.min(16, bw * 0.42) : Math.min(bw * 0.78, 34),
        d: spire ? Math.min(16, bd * 0.42) : Math.min(bd * 0.72, 30),
        h: landmark.h,
        style: landmark.style,
        billboard: landmark.name,
        facing: 0,
        spire,
      });
      n++;
      continue;
    }
    const split = !block.beach && bw > 36 && n % 2 === 0;
    if (split) {
      const gap = 3.2;
      const w = (bw - gap) / 2;
      for (let s = 0; s < 2; s++) {
        const x = block.x0 + w / 2 + s * (w + gap);
        const tall = (n + s) % 5 === 0;
        list.push({
          id: `b-${n}-${s}`,
          x,
          z: cz,
          w: w * 0.92,
          d: bd * (0.62 + ((n + s) % 3) * 0.08),
          h: tall ? 36 + ((n * 7) % 14) : 16 + ((n * 13 + s * 5) % 18),
          style: styleFor(false, n + s),
          facing: 0,
        });
      }
    } else {
      const tall = block.beach ? n % 4 === 0 : n % 5 === 0;
      list.push({
        id: `b-${n}`,
        x: cx,
        z: cz,
        w: bw * (block.beach ? 0.7 : 0.62),
        d: bd * (block.beach ? 0.66 : 0.58),
        h: tall ? 40 + (n % 5) * 5 : 18 + (n % 7) * 3,
        style: styleFor(block.beach, n),
        facing: 0,
      });
    }
    n++;
  }
  return list;
}

export function buildingAabbs(buildings: Building[] = generateBuildings()): Aabb[] {
  return buildings.map(buildingAabb);
}

export interface Waypoint {
  x: number;
  z: number;
}

export function buildTrafficRoutes(): Waypoint[][] {
  const zs = [...STREET_Z, COASTAL_Z];
  const xs = AVENUE_X;
  const routes: Waypoint[][] = [];
  for (let zi = 0; zi < zs.length; zi++) {
    const z = zs[zi];
    const z2 = zs[(zi + 1) % zs.length];
    const loop: Waypoint[] = [];
    for (const x of xs) loop.push({ x, z });
    for (let i = xs.length - 1; i >= 0; i--) loop.push({ x: xs[i], z: z2 });
    routes.push(loop);
  }
  for (let xi = 0; xi < xs.length; xi++) {
    const x = xs[xi];
    const x2 = xs[(xi + 1) % xs.length];
    const loop: Waypoint[] = [];
    for (const z of zs) loop.push({ x, z });
    for (let i = zs.length - 1; i >= 0; i--) loop.push({ x: x2, z: zs[i] });
    routes.push(loop);
  }
  return routes;
}

export function buildPedPaths(): Waypoint[][] {
  const side = ROAD_HALF + 3.1;
  const paths: Waypoint[][] = [];
  const coastal: Waypoint[] = [];
  for (let x = ROAD_X0; x <= ROAD_X1; x += 32) coastal.push({ x, z: COASTAL_Z - side });
  paths.push(coastal);
  const board: Waypoint[] = [];
  for (let x = ROAD_X0; x <= ROAD_X1; x += 32) {
    if (Math.abs(x) < PIER.halfW + 2) continue;
    board.push({ x, z: BOARDWALK_Z });
  }
  paths.push(board);
  for (const ax of [AVENUE_X[1], AVENUE_X[3], AVENUE_X[4]]) {
    const col: Waypoint[] = [];
    for (const z of [...STREET_Z, COASTAL_Z]) col.push({ x: ax + side, z });
    paths.push(col);
  }
  return paths;
}

export function lampPosts(): Vec2[] {
  const posts: Vec2[] = [];
  const side = ROAD_HALF + 1.6;
  const zs = [...STREET_Z, COASTAL_Z];
  for (const z of zs) {
    for (let x = ROAD_X0; x <= ROAD_X1; x += 48) {
      posts.push({ x, z: z + side });
      if (z !== COASTAL_Z) posts.push({ x: x + 24, z: z - side });
    }
  }
  for (const x of AVENUE_X) {
    for (let z = ROAD_Z0; z <= COASTAL_Z - 20; z += 52) {
      posts.push({ x: x + side, z });
    }
  }
  return posts;
}

export function palmSpots(): Vec2[] {
  const spots: Vec2[] = [];
  for (let x = ROAD_X0 - 8; x <= ROAD_X1 + 8; x += 18) {
    if (Math.abs(x - PIER.x) < PIER.halfW + 6) continue;
    spots.push({ x, z: BOARDWALK_Z + 1.5 });
    if (x % 36 < 18) spots.push({ x: x + 6, z: COASTAL_Z + ROAD_HALF + 2.4 });
  }
  return spots;
}

import { catmullRom, clamp, fbm, lerp, smoothstep } from './math';
import type { BiomeId, LevelDef, Surface, TrailControl } from './levels';

export interface DensePoint {
  x: number;
  z: number;
  y: number;
  width: number;
  surface: Surface;
  heading: number;
  dist: number;
  t: number;
}

export interface BridgeSpan {
  x: number;
  z: number;
  heading: number;
  length: number;
  width: number;
  y: number;
}

export interface WaterPatch {
  x: number;
  z: number;
  radius: number;
  level: number;
}

export interface TerrainSample {
  height: number;
  surface: Surface;
  nx: number;
  ny: number;
  nz: number;
  onTrail: boolean;
  onBridge: boolean;
  inWater: boolean;
  distToTrail: number;
  trailT: number;
  slope: number;
}

export interface TerrainData {
  level: LevelDef;
  points: DensePoint[];
  length: number;
  bridges: BridgeSpan[];
  waters: WaterPatch[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const DENSIFY = 2.4;

function controlAt(trail: TrailControl[], i: number): TrailControl {
  return trail[clamp(i, 0, trail.length - 1)];
}

export function densifyTrail(trail: TrailControl[]): DensePoint[] {
  const raw: Omit<DensePoint, 'heading' | 'dist' | 't'>[] = [];
  for (let i = 0; i < trail.length - 1; i++) {
    const p0 = controlAt(trail, i - 1);
    const p1 = controlAt(trail, i);
    const p2 = controlAt(trail, i + 1);
    const p3 = controlAt(trail, i + 2);
    const span = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const steps = Math.max(2, Math.ceil(span / DENSIFY));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        width: lerp(p1.width, p2.width, t),
        surface: t < 0.5 ? p1.surface : p2.surface,
      });
    }
  }
  const last = trail[trail.length - 1];
  raw.push({ x: last.x, z: last.z, y: last.y, width: last.width, surface: last.surface });

  const points: DensePoint[] = [];
  let dist = 0;
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    if (i > 0) dist += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    points.push({
      ...raw[i],
      heading: Math.atan2(next.x - prev.x, next.z - prev.z),
      dist,
      t: 0,
    });
  }
  const length = dist || 1;
  for (const p of points) p.t = p.dist / length;
  return points;
}

function biomeRelief(x: number, z: number, biome: BiomeId, seed: number): number {
  const n = fbm(x * 0.018, z * 0.018, seed, 5);
  const n2 = fbm(x * 0.045, z * 0.045, seed + 8, 4);
  const ridge = Math.abs(fbm(x * 0.012, z * 0.012, seed + 21, 3) - 0.5) * 2;
  switch (biome) {
    case 'alpine':
      return n * 5.5 + n2 * 1.6 + ridge * 2.4;
    case 'forest':
      return n * 3.4 + n2 * 1.2;
    case 'canyon':
      return n * 4.2 + ridge * 7.5 + n2 * 1.4;
    case 'snow':
      return n * 6.2 + ridge * 3.4 + n2 * 1.5;
  }
}

function trailBump(x: number, z: number, surface: Surface, seed: number): number {
  const n = fbm(x * 0.35, z * 0.35, seed + 40, 3);
  switch (surface) {
    case 'rock':
      return (n - 0.5) * 0.38;
    case 'mud':
      return (n - 0.5) * 0.16;
    case 'snow':
    case 'ice':
      return (n - 0.5) * 0.1;
    case 'wood':
      return 0;
    case 'sand':
      return (n - 0.45) * 0.22;
    case 'water':
      return (n - 0.5) * 0.08;
    default:
      return (n - 0.5) * 0.14;
  }
}

function nearestOnTrail(points: DensePoint[], x: number, z: number, hint = 0): { index: number; dist: number; lateral: number } {
  let best = clamp(hint, 0, points.length - 1);
  let bestD = Infinity;
  const consider = (i: number) => {
    const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  const window = 36;
  const start = Math.max(0, best - window);
  const end = Math.min(points.length - 1, best + window);
  for (let i = start; i <= end; i++) consider(i);
  for (let i = 0; i < points.length; i += 3) consider(i);
  const refine0 = Math.max(0, best - 4);
  const refine1 = Math.min(points.length - 1, best + 4);
  for (let i = refine0; i <= refine1; i++) consider(i);
  const p = points[best];
  const dx = x - p.x;
  const dz = z - p.z;
  const lateral = dx * Math.cos(p.heading) - dz * Math.sin(p.heading);
  return { index: best, dist: Math.sqrt(bestD), lateral };
}

function bridgesFromTrail(points: DensePoint[]): BridgeSpan[] {
  const bridges: BridgeSpan[] = [];
  let i = 0;
  while (i < points.length) {
    if (points[i].surface !== 'wood') {
      i++;
      continue;
    }
    const start = i;
    while (i < points.length && points[i].surface === 'wood') i++;
    const end = i - 1;
    const a = points[start];
    const b = points[end];
    const length = Math.max(8, b.dist - a.dist + 4);
    bridges.push({
      x: (a.x + b.x) * 0.5,
      z: (a.z + b.z) * 0.5,
      heading: Math.atan2(b.x - a.x, b.z - a.z),
      length,
      width: Math.max(a.width, b.width) + 0.4,
      y: (a.y + b.y) * 0.5,
    });
  }
  return bridges;
}

function watersFromTrail(points: DensePoint[]): WaterPatch[] {
  const waters: WaterPatch[] = [];
  let i = 0;
  while (i < points.length) {
    if (points[i].surface !== 'water') {
      i++;
      continue;
    }
    const start = i;
    while (i < points.length && points[i].surface === 'water') i++;
    const mid = points[Math.floor((start + i - 1) / 2)];
    waters.push({
      x: mid.x,
      z: mid.z,
      radius: Math.max(9, (points[i - 1].dist - points[start].dist) * 0.55 + 6),
      level: mid.y + 0.28,
    });
  }
  return waters;
}

export function createTerrain(level: LevelDef): TerrainData {
  const points = densifyTrail(level.trail);
  const bridges = bridgesFromTrail(points);
  const waters = watersFromTrail(points);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const pad = 70;
  return {
    level,
    points,
    length: points[points.length - 1].dist,
    bridges,
    waters,
    bounds: { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad },
  };
}

function onBridge(terrain: TerrainData, x: number, z: number): BridgeSpan | null {
  for (const b of terrain.bridges) {
    const dx = x - b.x;
    const dz = z - b.z;
    const lx = dx * Math.cos(b.heading) - dz * Math.sin(b.heading);
    const lz = dx * Math.sin(b.heading) + dz * Math.cos(b.heading);
    if (Math.abs(lx) <= b.width * 0.5 && Math.abs(lz) <= b.length * 0.5) return b;
  }
  return null;
}

function ravineDepth(terrain: TerrainData, x: number, z: number): number {
  let depth = 0;
  for (const b of terrain.bridges) {
    const dx = x - b.x;
    const dz = z - b.z;
    const lx = dx * Math.cos(b.heading) - dz * Math.sin(b.heading);
    const lz = dx * Math.sin(b.heading) + dz * Math.cos(b.heading);
    const along = 1 - smoothstep(b.length * 0.15, b.length * 0.55, Math.abs(lz));
    const across = 1 - smoothstep(b.width * 0.2, b.width * 1.8, Math.abs(lx));
    depth = Math.max(depth, along * across * 5.4);
  }
  return depth;
}

export function heightAt(terrain: TerrainData, x: number, z: number, hint = 0): number {
  return sampleTerrain(terrain, x, z, hint).height;
}

export function sampleTerrain(terrain: TerrainData, x: number, z: number, hint = 0): TerrainSample {
  const { points, level } = terrain;
  const near = nearestOnTrail(points, x, z, hint);
  const p = points[near.index];
  const half = p.width * 0.5;
  const shoulder = half + (level.biome === 'canyon' ? 8 : 12);
  const wild = biomeRelief(x, z, level.biome, level.seed);
  const trailH = p.y + trailBump(x, z, p.surface, level.seed);
  const blend = smoothstep(half, shoulder, near.dist);
  const rise = level.biome === 'canyon' ? 5.5 : level.biome === 'snow' ? 4.2 : 3.2;
  let height = lerp(trailH, trailH + 0.55 + wild + blend * rise, blend);
  if (level.biome === 'canyon' && near.dist > half + 3) {
    height += smoothstep(half + 3, half + 14, near.dist) * 6.2;
  }
  height -= ravineDepth(terrain, x, z);

  const bridge = onBridge(terrain, x, z);
  let surface: Surface = p.surface;
  let onTrail = near.dist <= half + 0.35;
  if (bridge) {
    height = bridge.y;
    surface = 'wood';
    onTrail = true;
  } else if (!onTrail) {
    if (level.biome === 'alpine') surface = near.dist < shoulder ? 'dirt' : 'grass';
    else if (level.biome === 'forest') surface = near.dist < shoulder ? 'mud' : 'grass';
    else if (level.biome === 'canyon') surface = 'rock';
    else surface = 'snow';
  }

  let inWater = false;
  if (onTrail && (p.surface === 'water' || surface === 'water')) {
    inWater = true;
    surface = 'water';
  }
  for (const w of terrain.waters) {
    const d = Math.hypot(x - w.x, z - w.z);
    if (d < w.radius && height < w.level + 0.2) {
      inWater = true;
      if (onTrail || near.dist < p.width) surface = 'water';
      height = Math.min(height, w.level - 0.08);
    }
  }

  const e = 0.65;
  const hL = rawHeight(terrain, x - e, z, near.index);
  const hR = rawHeight(terrain, x + e, z, near.index);
  const hD = rawHeight(terrain, x, z - e, near.index);
  const hU = rawHeight(terrain, x, z + e, near.index);
  let nx = hL - hR;
  let ny = 2 * e;
  let nz = hD - hU;
  const inv = 1 / Math.hypot(nx, ny, nz);
  nx *= inv;
  ny *= inv;
  nz *= inv;
  const slope = Math.acos(clamp(ny, -1, 1));

  return {
    height,
    surface,
    nx,
    ny,
    nz,
    onTrail,
    onBridge: Boolean(bridge),
    inWater,
    distToTrail: near.dist,
    trailT: p.t,
    slope,
  };
}

function rawHeight(terrain: TerrainData, x: number, z: number, hint: number): number {
  const { points, level } = terrain;
  const near = nearestOnTrail(points, x, z, hint);
  const p = points[near.index];
  const half = p.width * 0.5;
  const shoulder = half + (level.biome === 'canyon' ? 8 : 12);
  const wild = biomeRelief(x, z, level.biome, level.seed);
  const trailH = p.y + trailBump(x, z, p.surface, level.seed);
  const blend = smoothstep(half, shoulder, near.dist);
  const rise = level.biome === 'canyon' ? 5.5 : level.biome === 'snow' ? 4.2 : 3.2;
  let height = lerp(trailH, trailH + 0.55 + wild + blend * rise, blend);
  if (level.biome === 'canyon' && near.dist > half + 3) {
    height += smoothstep(half + 3, half + 14, near.dist) * 6.2;
  }
  height -= ravineDepth(terrain, x, z);
  const bridge = onBridge(terrain, x, z);
  if (bridge) return bridge.y;
  for (const w of terrain.waters) {
    const d = Math.hypot(x - w.x, z - w.z);
    if (d < w.radius && height < w.level + 0.05) height = Math.min(height, w.level - 0.12);
  }
  return height;
}

export function pointAlong(terrain: TerrainData, t: number): DensePoint {
  const d = clamp(t, 0, 1) * terrain.length;
  let i = 0;
  while (i < terrain.points.length - 1 && terrain.points[i + 1].dist < d) i++;
  return terrain.points[i];
}

export function checkpointTs(level: LevelDef): number[] {
  const n = level.checkpointCount;
  const ts: number[] = [];
  for (let i = 1; i <= n; i++) ts.push(i / (n + 1));
  return ts;
}

export const SURFACE_GRIP: Record<Surface, number> = {
  dirt: 1,
  mud: 0.52,
  rock: 1.08,
  wood: 1.04,
  snow: 0.58,
  grass: 0.82,
  water: 0.46,
  sand: 0.74,
  ice: 0.38,
};

export const SURFACE_DRAG: Record<Surface, number> = {
  dirt: 1,
  mud: 1.85,
  rock: 1.05,
  wood: 0.92,
  snow: 1.18,
  grass: 1.22,
  water: 1.7,
  sand: 1.28,
  ice: 0.88,
};

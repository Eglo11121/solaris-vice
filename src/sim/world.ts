import { clamp } from './math';
import {
  CIRCUIT,
  circuitWaypoints,
  isInInfield,
  isOnPitLane,
  isOnRunoff,
  isOnTrack,
  isPitOpening,
  nearestOnCircuit,
  polar,
  sampleCircuit,
  snapToCircuit,
} from './circuit';

/** Half-width of a driveable roadway in meters. */
export const ROAD_HALF = CIRCUIT.halfWidth;

export const AVENUE_X = [-160, -96, -32, 32, 96, 160];
export const STREET_Z = [-128, -64, 0, 64];
export const COASTAL_Z = sampleCircuit(CIRCUIT.startT).z;

export const CITY = {
  minX: -210,
  maxX: 210,
  minZ: -180,
  maxZ: 170,
};

export const OCEAN_Z = 168;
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
  spire?: boolean;
}

export function nearestRoadDistance(x: number, z: number): number {
  if (isOnPitLane(x, z) || isPitOpening(x, z)) return 0;
  return nearestOnCircuit(x, z).distance;
}

export function isOnRoad(x: number, z: number, margin = 0): boolean {
  return isOnTrack(x, z, margin) || isOnPitLane(x, z) || isPitOpening(x, z);
}

export function isOnPier(x: number, z: number): boolean {
  return Math.abs(x - PIER.x) <= PIER.halfW && z >= PIER.z0 - 1 && z <= PIER.z1;
}

export function isOnSidewalk(x: number, z: number): boolean {
  if (isOnRoad(x, z) || isOnPitLane(x, z)) return false;
  const p = polar(x, z);
  const inner = p.trackR - CIRCUIT.halfWidth;
  const outer = p.trackR + CIRCUIT.halfWidth;
  if (p.radius >= inner - 5.2 && p.radius < inner) return true;
  if (p.radius > outer && p.radius <= outer + 5.4) return true;
  return false;
}

/** Extra longitudinal drag. 1 = asphalt, higher bleeds speed. */
export function surfaceDrag(x: number, z: number): number {
  if (isOnRoad(x, z) || isOnPitLane(x, z)) return 1;
  if (isOnRunoff(x, z)) return 1.55;
  if (isOnSidewalk(x, z)) return 2.1;
  if (isInInfield(x, z)) return 1.35;
  const p = polar(x, z);
  if (p.radius > p.trackR + CIRCUIT.halfWidth + CIRCUIT.runoff + 8) return 4.2;
  return 2.6;
}

export interface RoadSnap {
  x: number;
  z: number;
  axis: 'avenue' | 'street';
  distance: number;
}

export function snapToRoad(x: number, z: number): RoadSnap {
  const snap = snapToCircuit(x, z);
  return { x: snap.x, z: snap.z, axis: Math.abs(snap.heading) > Math.PI / 4 && Math.abs(snap.heading) < (3 * Math.PI) / 4 ? 'street' : 'avenue', distance: nearestRoadDistance(x, z) };
}

export function buildingAabb(b: Building): Aabb {
  return {
    minX: b.x - b.w / 2,
    maxX: b.x + b.w / 2,
    minZ: b.z - b.d / 2,
    maxZ: b.z + b.d / 2,
  };
}

interface Landmark {
  name: string;
  x: number;
  z: number;
  h: number;
  style: BuildingStyle;
  w: number;
  d: number;
  spire?: boolean;
}

const LANDMARKS: Landmark[] = [
  { name: 'SOLARIS BAY', x: 0, z: 28, h: 114, style: 'tower', w: 18, d: 18 },
  { name: 'PALM PLAZA', x: 26, z: -8, h: 96, style: 'tower', w: 14, d: 14, spire: true },
  { name: 'VESPER', x: -28, z: -10, h: 102, style: 'tower', w: 16, d: 16 },
  { name: 'LUMEN FM', x: 0, z: 148, h: 62, style: 'deco', w: 22, d: 16 },
  { name: 'APEX', x: 0, z: -148, h: 68, style: 'tower', w: 20, d: 16 },
];

export function generateBuildings(): Building[] {
  const list: Building[] = [];
  for (const landmark of LANDMARKS) {
    list.push({
      id: `lm-${landmark.name}`,
      x: landmark.x,
      z: landmark.z,
      w: landmark.w,
      d: landmark.d,
      h: landmark.h,
      style: landmark.style,
      billboard: landmark.name,
      facing: 0,
      spire: landmark.spire,
    });
  }
  let n = 0;
  for (let i = 0; i < 28; i++) {
    const t = i / 28;
    const pose = sampleCircuit(t);
    const outward = polar(pose.x, pose.z);
    const dist = outward.trackR + CIRCUIT.halfWidth + 28 + (i % 3) * 8;
    const x = Math.cos(outward.angle) * dist;
    const z = Math.sin(outward.angle) * dist;
    if (Math.abs(x) < 18 && z > 130) continue;
    if (Math.abs(x) < 18 && z < -130) continue;
    const tall = i % 4 === 0;
    list.push({
      id: `sky-${n}`,
      x,
      z,
      w: 14 + (i % 5) * 2,
      d: 12 + (i % 4) * 2,
      h: tall ? 48 + (i % 6) * 8 : 22 + (i % 7) * 4,
      style: i % 3 === 0 ? 'tower' : i % 3 === 1 ? 'deco' : 'plaza',
      facing: outward.angle,
    });
    n++;
  }
  return list;
}

export function buildingAabbs(buildings: Building[] = generateBuildings()): Aabb[] {
  return buildings.filter((b) => isInInfield(b.x, b.z)).map(buildingAabb);
}

export interface Waypoint {
  x: number;
  z: number;
}

export function buildTrafficRoutes(): Waypoint[][] {
  return [circuitWaypoints(40, -4.2), circuitWaypoints(40, 4.2), circuitWaypoints(32, 0)];
}

export function buildPedPaths(): Waypoint[][] {
  const inner: Waypoint[] = [];
  const outer: Waypoint[] = [];
  for (let i = 0; i < 24; i++) {
    const a = sampleCircuit(i / 24);
    const p = polar(a.x, a.z);
    const innerR = p.trackR - CIRCUIT.halfWidth - 3.2;
    const outerR = p.trackR + CIRCUIT.halfWidth + 3.4;
    inner.push({ x: Math.cos(p.angle) * innerR, z: Math.sin(p.angle) * innerR });
    outer.push({ x: Math.cos(p.angle) * outerR, z: Math.sin(p.angle) * outerR });
  }
  return [inner, outer];
}

export function lampPosts(): Vec2[] {
  const posts: Vec2[] = [];
  for (let i = 0; i < 32; i++) {
    const pose = sampleCircuit(i / 32);
    const p = polar(pose.x, pose.z);
    const outerR = p.trackR + CIRCUIT.halfWidth + 2.4;
    posts.push({ x: Math.cos(p.angle) * outerR, z: Math.sin(p.angle) * outerR });
  }
  return posts;
}

export function palmSpots(): Vec2[] {
  const spots: Vec2[] = [];
  for (let i = 0; i < 36; i++) {
    const pose = sampleCircuit(i / 36);
    const p = polar(pose.x, pose.z);
    const r = p.trackR + CIRCUIT.halfWidth + CIRCUIT.runoff + 6 + (i % 2) * 3;
    spots.push({ x: Math.cos(p.angle) * r, z: Math.sin(p.angle) * r });
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    spots.push({ x: Math.cos(a) * 42, z: Math.sin(a) * 28 });
  }
  return spots;
}

export function infieldPad(x: number, z: number): boolean {
  return isInInfield(x, z);
}

void clamp;

import { clamp, hash01 } from "../engine/math";

export interface Rect {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface Point {
  x: number;
  z: number;
}

export type District = "downtown" | "neon" | "docks" | "midtown" | "shop" | "skyline";
export type BuildingStyle = "tower" | "shop" | "box" | "skyline";
export type SignFace = "px" | "nx" | "pz" | "nz";

export interface Building extends Rect {
  height: number;
  district: District;
  style: BuildingStyle;
  solid: boolean;
}

export interface Ramp {
  id: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  length: number;
  width: number;
  height: number;
}

export interface Sign {
  text: string;
  x: number;
  y: number;
  z: number;
  face: SignFace;
  w: number;
  h: number;
  bg: string;
  fg: string;
}

export interface PropPoint {
  x: number;
  z: number;
  rot: number;
  scale: number;
  kind: "palm" | "umbrella" | "lamp";
}

export interface Landmark {
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface CityData {
  roads: Rect[];
  buildings: Building[];
  parks: Rect[];
  ramps: Ramp[];
  signs: Sign[];
  props: PropPoint[];
  intersections: Point[];
  landmarks: Landmark[];
  routes: { outer: Point[]; inner: Point[]; patrol: Point[]; convoy: Point[] };
  playerStart: { x: number; z: number; heading: number };
  spawns: { id: string; classId: "coupe" | "muscle" | "buggy" | "interceptor"; x: number; z: number; heading: number }[];
  sandZ: number;
  waterZ: number;
  boulevardZ: number;
}

export const AVENUES = [-150, -100, -50, 0, 50, 100, 150];
export const STREETS = [-150, -100, -50, 0, 50];
export const V_HALF = 6;
export const H_HALF = 5;
export const BOULEVARD_Z = 78;
export const BOULEVARD_HALF = 8;
export const SAND_Z = 90;
export const WATER_Z = 114;
export const ENTER_RADIUS = 6.6;

const SIGN_TEXT = [
  "SOLARA",
  "LUMEN",
  "BAYCLUB",
  "HELIO",
  "MARINA",
  "AURORA",
  "DOCK 9",
  "PALM FM",
  "KITE CO",
  "VISTA",
  "NEREID",
  "SUNDECK",
  "CORAL",
  "APOGEE",
  "DRIFT",
];

const SIGN_BG = ["#140018", "#041820", "#1a0830", "#201008", "#081018"];
const SIGN_FG = ["#ff2bd6", "#3df0ff", "#ffd23f", "#ff6b3d", "#f4f7ff"];

export function overlapAmount(a: Rect, b: Rect): number {
  const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const h = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
  if (w <= 0 || h <= 0) return 0;
  return w * h;
}

export function pointInRect(x: number, z: number, r: Rect, pad = 0): boolean {
  return x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad;
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const d1 = cross(bx - ax, by - ay, cx - ax, cy - ay);
  const d2 = cross(bx - ax, by - ay, dx - ax, dy - ay);
  const d3 = cross(dx - cx, dy - cy, ax - cx, ay - cy);
  const d4 = cross(dx - cx, dy - cy, bx - cx, by - cy);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function segmentHitsRect(x0: number, z0: number, x1: number, z1: number, r: Rect): boolean {
  if (pointInRect(x0, z0, r) || pointInRect(x1, z1, r)) return true;
  const edges: [number, number, number, number][] = [
    [r.minX, r.minZ, r.maxX, r.minZ],
    [r.maxX, r.minZ, r.maxX, r.maxZ],
    [r.maxX, r.maxZ, r.minX, r.maxZ],
    [r.minX, r.maxZ, r.minX, r.minZ],
  ];
  return edges.some((e) => segmentsIntersect(x0, z0, x1, z1, e[0], e[1], e[2], e[3]));
}

export function hasLineOfSight(x0: number, z0: number, x1: number, z1: number, city: CityData, maxDist: number): boolean {
  if (Math.hypot(x1 - x0, z1 - z0) > maxDist) return false;
  for (const b of city.buildings) {
    if (!b.solid) continue;
    if (segmentHitsRect(x0, z0, x1, z1, b)) return false;
  }
  return true;
}

export function pushCircle(
  x: number,
  z: number,
  radius: number,
  rects: Rect[],
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  let hit = false;
  let nx = 0;
  let nz = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    for (const r of rects) {
      const cx = clamp(x, r.minX, r.maxX);
      const cz = clamp(z, r.minZ, r.maxZ);
      let dx = x - cx;
      let dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      hit = true;
      if (d2 < 1e-8) {
        const left = x - r.minX;
        const right = r.maxX - x;
        const north = z - r.minZ;
        const south = r.maxZ - z;
        const m = Math.min(left, right, north, south);
        if (m === left) {
          x = r.minX - radius;
          nx = -1;
          nz = 0;
        } else if (m === right) {
          x = r.maxX + radius;
          nx = 1;
          nz = 0;
        } else if (m === north) {
          z = r.minZ - radius;
          nx = 0;
          nz = -1;
        } else {
          z = r.maxZ + radius;
          nx = 0;
          nz = 1;
        }
      } else {
        const d = Math.sqrt(d2) || 1;
        const pen = radius - d;
        nx = dx / d;
        nz = dz / d;
        x += nx * pen;
        z += nz * pen;
      }
    }
  }
  return { x, z, hit, nx, nz };
}

export function separatePair(
  a: { x: number; z: number },
  b: { x: number; z: number },
  minDist: number,
): { hit: boolean; nx: number; nz: number } {
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let d = Math.hypot(dx, dz);
  if (d >= minDist) return { hit: false, nx: 0, nz: 0 };
  if (d < 1e-5) {
    dx = 1;
    dz = 0;
    d = 1;
  }
  const nx = dx / d;
  const nz = dz / d;
  const half = (minDist - Math.min(d, minDist)) * 0.5;
  a.x -= nx * half;
  a.z -= nz * half;
  b.x += nx * half;
  b.z += nz * half;
  return { hit: true, nx, nz };
}

export function isWater(x: number, z: number, city: CityData): boolean {
  if (z < city.waterZ) return false;
  if (Math.abs(x) <= 8.5 && z <= 162) return false;
  if (x <= -110 && x >= -194 && z <= 116) return false;
  return true;
}

export function sampleSurface(
  x: number,
  z: number,
  city: CityData,
): { y: number; progress: number; grip: number; rampId: string | null } {
  let y = 0;
  let progress = -1;
  let rampId: string | null = null;
  let grip = 1;
  const onDock = x <= -110 && x >= -194 && z >= 86 && z <= 116;
  if (!onDock && z > city.sandZ && z < city.waterZ + 1) grip = 0.58;
  for (const ramp of city.ramps) {
    const dx = x - ramp.x;
    const dz = z - ramp.z;
    const along = dx * ramp.dirX + dz * ramp.dirZ;
    const side = dx * -ramp.dirZ + dz * ramp.dirX;
    if (Math.abs(side) > ramp.width * 0.5) continue;
    if (along < -0.4 || along > ramp.length + 0.3) continue;
    const p = clamp(along / ramp.length, 0, 1);
    const ry = p * ramp.height;
    if (ry >= y) {
      y = ry;
      progress = p;
      rampId = ramp.id;
    }
  }
  return { y, progress, grip, rampId };
}

export function snapToRoad(x: number, z: number, city: CityData): Point {
  let best: Point = { x, z };
  let bestD = Infinity;
  for (const road of city.roads) {
    const vertical = road.maxZ - road.minZ >= road.maxX - road.minX;
    const sx = vertical ? (road.minX + road.maxX) / 2 : clamp(x, road.minX, road.maxX);
    const sz = vertical ? clamp(z, road.minZ, road.maxZ) : (road.minZ + road.maxZ) / 2;
    const d = (sx - x) ** 2 + (sz - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = { x: sx, z: sz };
    }
  }
  return best;
}

export function nextWaypoint(from: Point, target: Point, city: CityData): Point {
  if (!city.buildings.some((b) => b.solid && segmentHitsRect(from.x, from.z, target.x, target.z, b))) {
    return target;
  }
  let best = target;
  let bestScore = Infinity;
  for (const p of city.intersections) {
    const sameRoad = Math.abs(p.x - from.x) < 9 || Math.abs(p.z - from.z) < 9;
    if (!sameRoad) continue;
    if (city.buildings.some((b) => b.solid && segmentHitsRect(from.x, from.z, p.x, p.z, b))) continue;
    const score = Math.hypot(from.x - p.x, from.z - p.z) + Math.hypot(p.x - target.x, p.z - target.z) * 1.15;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function roadSamples(city: CityData, step = 28): Point[] {
  const out: Point[] = [];
  for (const road of city.roads) {
    const cx = (road.minX + road.maxX) / 2;
    const cz = (road.minZ + road.maxZ) / 2;
    if (road.maxZ - road.minZ >= road.maxX - road.minX) {
      for (let z = road.minZ + 10; z <= road.maxZ - 10; z += step) out.push({ x: cx, z });
    } else {
      for (let x = road.minX + 10; x <= road.maxX - 10; x += step) out.push({ x, z: cz });
    }
  }
  return out;
}

function rect(minX: number, minZ: number, maxX: number, maxZ: number): Rect {
  return { minX, minZ, maxX, maxZ };
}

function addSign(signs: Sign[], b: Building, text: string, face: SignFace, index: number): void {
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const y = Math.min(b.height * 0.62, Math.max(3.2, b.height - 1.4));
  const inset = 0.25;
  let x = cx;
  let z = cz;
  if (face === "pz") z = b.maxZ + inset;
  if (face === "nz") z = b.minZ - inset;
  if (face === "px") x = b.maxX + inset;
  if (face === "nx") x = b.minX - inset;
  signs.push({
    text,
    x,
    y,
    z,
    face,
    w: b.style === "shop" ? 6.4 : 8.2,
    h: b.style === "shop" ? 1.7 : 2.3,
    bg: SIGN_BG[index % SIGN_BG.length],
    fg: SIGN_FG[index % SIGN_FG.length],
  });
}

export function buildCity(): CityData {
  const roads: Rect[] = [];
  for (const x of AVENUES) roads.push(rect(x - V_HALF, -170, x + V_HALF, BOULEVARD_Z + BOULEVARD_HALF));
  for (const z of STREETS) roads.push(rect(-176, z - H_HALF, 176, z + H_HALF));
  roads.push(rect(-190, BOULEVARD_Z - BOULEVARD_HALF, 190, BOULEVARD_Z + BOULEVARD_HALF));
  roads.push(rect(-156, 86, -144, 112));
  roads.push(rect(-190, 95, -114, 105));
  roads.push(rect(-8, 70, 8, 160));

  const parks: Rect[] = [];
  const buildings: Building[] = [];
  const sidewalk = 3.2;

  for (let i = 0; i < AVENUES.length - 1; i += 1) {
    for (let j = 0; j < STREETS.length - 1; j += 1) {
      const minX = AVENUES[i] + V_HALF + sidewalk;
      const maxX = AVENUES[i + 1] - V_HALF - sidewalk;
      const minZ = STREETS[j] + H_HALF + sidewalk;
      const maxZ = STREETS[j + 1] - H_HALF - sidewalk;
      if (maxX - minX < 14 || maxZ - minZ < 14) continue;
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      if (AVENUES[i] === -50 && AVENUES[i + 1] === 0 && STREETS[j] === -50 && STREETS[j + 1] === 0) {
        parks.push(rect(minX, minZ, maxX, maxZ));
        continue;
      }
      const district: District =
        cx < -120 ? "docks" : cx > 70 ? "neon" : Math.abs(cx) < 60 && cz < -20 ? "downtown" : "midtown";
      const gap = 2.4;
      const bw = (maxX - minX - gap) / 2;
      for (let slot = 0; slot < 2; slot += 1) {
        const h = hash01(i * 13 + slot * 5, j * 9 + 3);
        let bMinX = slot === 0 ? minX : minX + bw + gap;
        let bMaxX = slot === 0 ? minX + bw : maxX;
        let bMinZ = minZ;
        let bMaxZ = maxZ;
        let height = 12 + h * 22;
        if (district === "downtown" && slot === 1) {
          const tcx = (bMinX + bMaxX) / 2;
          const tcz = (bMinZ + bMaxZ) / 2;
          const hw = (bMaxX - bMinX) * 0.32;
          const hd = (bMaxZ - bMinZ) * 0.32;
          bMinX = tcx - hw;
          bMaxX = tcx + hw;
          bMinZ = tcz - hd;
          bMaxZ = tcz + hd;
          height = 48 + h * 38;
        } else if (district === "downtown") height = 18 + h * 18;
        else if (district === "neon") height = 10 + h * 20;
        else if (district === "docks") height = 7 + h * 9;
        buildings.push({
          minX: bMinX,
          maxX: bMaxX,
          minZ: bMinZ,
          maxZ: bMaxZ,
          height,
          district,
          style: "tower",
          solid: true,
        });
      }
    }
  }

  for (let i = 0; i < AVENUES.length - 1; i += 1) {
    const minX = AVENUES[i] + V_HALF + 2.4;
    const maxX = AVENUES[i + 1] - V_HALF - 2.4;
    if (maxX - minX < 12) continue;
    const gap = 2;
    const slices = maxX - minX > 28 ? 2 : 1;
    const bw = (maxX - minX - gap * (slices - 1)) / slices;
    for (let s = 0; s < slices; s += 1) {
      const h = hash01(i * 3 + s, 77);
      buildings.push({
        minX: minX + s * (bw + gap),
        maxX: minX + s * (bw + gap) + bw,
        minZ: 58,
        maxZ: 67.2,
        height: 5.2 + h * 3.4,
        district: "shop",
        style: "shop",
        solid: true,
      });
    }
  }

  const boxes: Array<[number, number, number, number, number]> = [
    [-186, -170, 107, 112, 4.2],
    [-168, -158, 107.5, 112, 3.4],
    [-186, -172, 88, 93, 3.8],
  ];
  for (const [minX, maxX, minZ, maxZ, height] of boxes) {
    buildings.push({
      minX,
      maxX,
      minZ,
      maxZ,
      height,
      district: "docks",
      style: "box",
      solid: true,
    });
  }

  for (let i = 0; i < 9; i += 1) {
    const h = hash01(i, 400);
    const x = -160 + i * 38;
    const width = 10 + h * 8;
    const depth = 10 + hash01(i, 401) * 6;
    buildings.push({
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: -214,
      maxZ: -214 + depth,
      height: 42 + h * 48,
      district: "skyline",
      style: "skyline",
      solid: false,
    });
  }

  const signs: Sign[] = [];
  let signIndex = 0;
  for (const b of buildings) {
    if (b.style === "shop") {
      addSign(signs, b, SIGN_TEXT[signIndex % SIGN_TEXT.length], "pz", signIndex);
      signIndex += 1;
    } else if (b.district === "neon" && b.style === "tower" && hash01(Math.round(b.minX), Math.round(b.minZ)) > 0.42) {
      addSign(signs, b, SIGN_TEXT[signIndex % SIGN_TEXT.length], signIndex % 2 === 0 ? "pz" : "nz", signIndex);
      signIndex += 1;
    } else if (b.district === "downtown" && b.height > 55) {
      addSign(signs, b, SIGN_TEXT[signIndex % SIGN_TEXT.length], "pz", signIndex);
      signIndex += 1;
    }
    if (signs.length >= 18) break;
  }

  const ramps: Ramp[] = [
    { id: "solara-jump", x: 42, z: BOULEVARD_Z, dirX: 1, dirZ: 0, length: 18, width: 9, height: 3.5 },
    { id: "midtown-lip", x: 0, z: -28, dirX: 0, dirZ: -1, length: 16, width: 8, height: 4.3 },
    { id: "neon-lip", x: 100, z: 6, dirX: 0, dirZ: 1, length: 16, width: 8, height: 3.6 },
    { id: "dock-lip", x: -100, z: -8, dirX: 0, dirZ: -1, length: 14, width: 8, height: 3.2 },
  ];

  const props: PropPoint[] = [];
  for (let x = -170; x <= 170; x += 18) {
    if (Math.abs(x) < 14) continue;
    props.push({ x, z: 91.5, rot: hash01(x, 91) * Math.PI, scale: 0.85 + hash01(x, 3) * 0.35, kind: "palm" });
    if (x > -110) props.push({ x: x + 6, z: 103, rot: hash01(x, 103), scale: 0.75 + hash01(x, 4) * 0.3, kind: "palm" });
  }
  for (let k = 0; k < 10; k += 1) {
    props.push({
      x: -38 + hash01(k, 11) * 26,
      z: -38 + hash01(k, 12) * 26,
      rot: hash01(k, 13) * Math.PI,
      scale: 0.8 + hash01(k, 14) * 0.4,
      kind: "palm",
    });
  }
  for (let x = -160; x <= 160; x += 30) {
    if (Math.abs(x) < 12 || x < -112) continue;
    props.push({ x, z: 104, rot: 0.4, scale: 1, kind: "umbrella" });
  }
  for (let x = -180; x <= 180; x += 26) {
    props.push({ x, z: 87.6, rot: 0, scale: 1, kind: "lamp" });
  }

  const intersections: Point[] = [];
  for (const x of AVENUES) {
    for (const z of STREETS) intersections.push({ x, z });
    intersections.push({ x, z: BOULEVARD_Z });
  }
  intersections.push({ x: -150, z: 100 }, { x: 0, z: 140 }, { x: -170, z: 100 });

  const landmarks: Landmark[] = [
    { id: "solara", name: "Solara Hotel", x: 100, z: -50 },
    { id: "marina", name: "Pier Marina", x: 0, z: 148 },
    { id: "docks", name: "Dock Nine", x: -150, z: 100 },
    { id: "safehouse", name: "Apogee Safehouse", x: -100, z: -150 },
    { id: "park", name: "Lumen Park", x: -25, z: -25 },
  ];

  return {
    roads,
    buildings,
    parks,
    ramps,
    signs,
    props,
    intersections,
    landmarks,
    routes: {
      outer: [
        { x: -150, z: BOULEVARD_Z },
        { x: 150, z: BOULEVARD_Z },
        { x: 150, z: -150 },
        { x: -150, z: -150 },
      ],
      inner: [
        { x: -100, z: -100 },
        { x: 100, z: -100 },
        { x: 100, z: 0 },
        { x: -100, z: 0 },
      ],
      patrol: [
        { x: 0, z: BOULEVARD_Z },
        { x: 0, z: -150 },
        { x: 100, z: -150 },
        { x: 100, z: 50 },
        { x: -100, z: 50 },
        { x: -100, z: BOULEVARD_Z },
      ],
      convoy: [
        { x: 150, z: -100 },
        { x: 150, z: 50 },
        { x: -150, z: 50 },
        { x: -150, z: 100 },
      ],
    },
    playerStart: { x: 0, z: BOULEVARD_Z, heading: -Math.PI / 2 },
    spawns: [
      { id: "v-coupe", classId: "coupe", x: 6.2, z: BOULEVARD_Z, heading: 0 },
      { id: "v-muscle", classId: "muscle", x: -72, z: BOULEVARD_Z, heading: Math.PI },
      { id: "v-buggy", classId: "buggy", x: 38, z: 101, heading: 0.15 },
      { id: "v-interceptor", classId: "interceptor", x: -32, z: -100, heading: 0 },
    ],
    sandZ: SAND_Z,
    waterZ: WATER_Z,
    boulevardZ: BOULEVARD_Z,
  };
}

let cached: CityData | null = null;

export function getCity(): CityData {
  if (!cached) cached = buildCity();
  return cached;
}

export function rampLip(ramp: Ramp): { x: number; y: number; z: number } {
  return { x: ramp.x + ramp.dirX * ramp.length, y: ramp.height, z: ramp.z + ramp.dirZ * ramp.length };
}

export function solidRects(city: CityData): Rect[] {
  return city.buildings.filter((b) => b.solid);
}

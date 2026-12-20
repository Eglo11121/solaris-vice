import { clamp, wrapAngle } from './math';

/** Grand-prix oval wrapping the playable field. Centerline radii in meters. */
export const CIRCUIT = {
  cx: 0,
  cz: 0,
  rx: 148,
  rz: 108,
  halfWidth: 12,
  curb: 1.35,
  runoff: 10,
  /** South straight, t in 0..1 around the oval. */
  startT: 0.75,
  pitInner: 7.4,
  pitHalf: 5.2,
};

export interface CircuitPose {
  x: number;
  z: number;
  heading: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  t: number;
}

export interface LapState {
  lap: number;
  lastT: number;
  armed: boolean;
  lapStartedAt: number;
  currentMs: number;
  lastMs: number;
  bestMs: number;
}

export function ovalRadius(angle: number, rx = CIRCUIT.rx, rz = CIRCUIT.rz): number {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return 1 / Math.sqrt((c * c) / (rx * rx) + (s * s) / (rz * rz));
}

export function sampleCircuit(t: number, lateral = 0): CircuitPose {
  const u = ((t % 1) + 1) % 1;
  const theta = u * Math.PI * 2;
  const x0 = CIRCUIT.cx + CIRCUIT.rx * Math.cos(theta);
  const z0 = CIRCUIT.cz + CIRCUIT.rz * Math.sin(theta);
  const dx = -CIRCUIT.rx * Math.sin(theta);
  const dz = CIRCUIT.rz * Math.cos(theta);
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;
  const nx = tz;
  const nz = -tx;
  return {
    x: x0 + nx * lateral,
    z: z0 + nz * lateral,
    heading: Math.atan2(tx, tz),
    tx,
    tz,
    nx,
    nz,
    t: u,
  };
}

export function circuitLength(): number {
  let len = 0;
  let prev = sampleCircuit(0);
  for (let i = 1; i <= 128; i++) {
    const next = sampleCircuit(i / 128);
    len += Math.hypot(next.x - prev.x, next.z - prev.z);
    prev = next;
  }
  return len;
}

export function polar(x: number, z: number): { angle: number; radius: number; trackR: number; t: number } {
  const dx = x - CIRCUIT.cx;
  const dz = z - CIRCUIT.cz;
  const angle = Math.atan2(dz, dx);
  const radius = Math.hypot(dx, dz);
  const t = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  return { angle, radius, trackR: ovalRadius(angle), t };
}

export function nearestOnCircuit(x: number, z: number): CircuitPose & { lateral: number; distance: number } {
  const p = polar(x, z);
  const pose = sampleCircuit(p.t);
  const lateral = (x - pose.x) * pose.nx + (z - pose.z) * pose.nz;
  return { ...pose, lateral, distance: Math.abs(p.radius - p.trackR) };
}

export function isOnTrack(x: number, z: number, margin = 0): boolean {
  const p = polar(x, z);
  return Math.abs(p.radius - p.trackR) <= CIRCUIT.halfWidth + margin;
}

export function isOnCurb(x: number, z: number): boolean {
  const p = polar(x, z);
  const d = Math.abs(p.radius - p.trackR);
  return d > CIRCUIT.halfWidth - 0.15 && d <= CIRCUIT.halfWidth + CIRCUIT.curb;
}

export function isInInfield(x: number, z: number): boolean {
  const p = polar(x, z);
  return p.radius < p.trackR - CIRCUIT.halfWidth - 0.4;
}

export function isOnRunoff(x: number, z: number): boolean {
  const p = polar(x, z);
  const outer = p.trackR + CIRCUIT.halfWidth;
  return p.radius > outer && p.radius <= outer + CIRCUIT.runoff;
}

/** Pit lane sits on the inner south straight with two openings. */
export function isOnPitLane(x: number, z: number): boolean {
  const pose = nearestOnCircuit(x, z);
  const onSouth = pose.z < -CIRCUIT.rz + 28 && Math.abs(pose.x) < 78;
  if (!onSouth) return false;
  const inner = -(CIRCUIT.halfWidth + CIRCUIT.pitInner);
  return pose.lateral < -CIRCUIT.halfWidth + 1.2 && pose.lateral > inner - CIRCUIT.pitHalf;
}

export function isPitOpening(x: number, z: number): boolean {
  if (!isOnTrack(x, z, 2) && !isOnPitLane(x, z)) return false;
  const pose = nearestOnCircuit(x, z);
  const entry = Math.abs(pose.x + 46) < 9 && pose.z < -70;
  const exit = Math.abs(pose.x - 46) < 9 && pose.z < -70;
  return entry || exit;
}

export function startPose(): CircuitPose {
  return sampleCircuit(CIRCUIT.startT, 0);
}

export function createLapState(): LapState {
  return { lap: 0, lastT: CIRCUIT.startT, armed: false, lapStartedAt: 0, currentMs: 0, lastMs: 0, bestMs: 0 };
}

export function tickLap(state: LapState, x: number, z: number, nowMs: number, heading: number): LapState {
  const pose = nearestOnCircuit(x, z);
  if (!isOnTrack(x, z, 4) && !isOnPitLane(x, z)) {
    state.lastT = pose.t;
    state.currentMs = state.lapStartedAt ? nowMs - state.lapStartedAt : 0;
    return state;
  }
  const prev = state.lastT;
  const next = pose.t;
  const crossedForward = prev > 0.92 && next < 0.08;
  const along = Math.cos(wrapAngle(heading - pose.heading));
  if (crossedForward && along > 0.15) {
    if (state.lapStartedAt > 0) {
      state.lastMs = nowMs - state.lapStartedAt;
      if (!state.bestMs || state.lastMs < state.bestMs) state.bestMs = state.lastMs;
    }
    state.lap += 1;
    state.lapStartedAt = nowMs;
  }
  state.lastT = next;
  state.currentMs = state.lapStartedAt ? nowMs - state.lapStartedAt : 0;
  return state;
}

export function formatLap(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '--:--.---';
  if (ms === 0) return '0:00.000';
  const clamped = Math.max(0, ms);
  const m = Math.floor(clamped / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const milli = Math.floor(clamped % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}

export function circuitWaypoints(count = 36, lateral = 0): { x: number; z: number }[] {
  const pts: { x: number; z: number }[] = [];
  for (let i = 0; i < count; i++) {
    const pose = sampleCircuit(i / count, lateral);
    pts.push({ x: pose.x, z: pose.z });
  }
  return pts;
}

export function snapToCircuit(x: number, z: number): { x: number; z: number; heading: number } {
  const pose = nearestOnCircuit(x, z);
  const lat = clamp(pose.lateral, -CIRCUIT.halfWidth + 1.5, CIRCUIT.halfWidth - 1.5);
  return { x: pose.x + pose.nx * lat, z: pose.z + pose.nz * lat, heading: pose.heading };
}

export function boostPadSpots(): { x: number; z: number; heading: number }[] {
  return [0.08, 0.33, 0.58, 0.83].map((t) => {
    const pose = sampleCircuit(t);
    return { x: pose.x, z: pose.z, heading: pose.heading };
  });
}

export function driftPadSpot(): { x: number; z: number; r: number } {
  return { x: 0, z: 8, r: 22 };
}

import { clamp, clampDt, steerToward } from './math';
import { sampleCircuit } from './circuit';
import { snapToRoad } from './world';

export interface Offense {
  collision: boolean;
  pedestrian: boolean;
  speeding: boolean;
  busted: boolean;
}

export interface GoapState {
  heat: number;
  located: boolean;
  chasing: boolean;
  roadblock: boolean;
  helicopter: boolean;
}

export interface Consideration {
  name: string;
  value: number;
}

export interface UtilityScore {
  action: string;
  score: number;
  considerations: Consideration[];
}

export type UnitRole = 'patrol' | 'pursue' | 'intercept' | 'flank' | 'roadblock';

export interface PoliceUnit {
  id: string;
  x: number;
  z: number;
  heading: number;
  speed: number;
  role: UnitRole;
  waypoint: number;
  active: boolean;
}

export interface Roadblock {
  x: number;
  z: number;
  /** Radians. Cars are spread along this heading and face across it. */
  heading: number;
  placedAt: number;
}

export interface HeliState {
  x: number;
  y: number;
  z: number;
  heading: number;
  active: boolean;
  sweep: number;
}

export interface DirectorInput {
  heat: number;
  hiddenSeconds: number;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  playerSpeed: number;
  units: PoliceUnit[];
  offense: Offense;
  policeNearby: boolean;
  dt: number;
  time: number;
  roadblock: Roadblock | null;
  helicopter: boolean;
}

export interface InspectorSnapshot {
  heat: number;
  stars: number;
  goal: string;
  plan: string[];
  primary: string;
  utilities: UtilityScore[];
  units: { id: string; role: UnitRole; x: number; z: number; active: boolean }[];
  helicopter: boolean;
  roadblock: { x: number; z: number } | null;
  prediction: { x: number; z: number };
  hiddenSeconds: number;
}

export interface DirectorOutput {
  heat: number;
  hiddenSeconds: number;
  stars: number;
  partial: number;
  units: PoliceUnit[];
  roadblock: Roadblock | null;
  helicopter: boolean;
  prediction: { x: number; z: number };
  plan: string[];
  goal: string;
  utilities: UtilityScore[];
  primary: string;
  inspector: InspectorSnapshot;
}

export function wantedStars(heat: number): number {
  return clamp(Math.floor(heat + 1e-6), 0, 5);
}

export function heatLevel(heat: number): number {
  return wantedStars(heat);
}

export function updateHeat(
  heat: number,
  hidden: number,
  offense: Offense,
  policeNearby: boolean,
  dtIn: number,
): { heat: number; hidden: number } {
  const dt = clampDt(dtIn);
  let h = heat;
  if (offense.pedestrian) h += 2;
  if (offense.collision) h += 1;
  if (offense.speeding) h += 0.5 * dt;
  if (offense.busted) h = Math.max(h, 5);
  const exposed = policeNearby || offense.collision || offense.pedestrian || offense.speeding || offense.busted;
  const hid = exposed ? 0 : hidden + dt;
  if (!exposed && hid > 7) h -= 0.18 * dt;
  return { heat: clamp(h, 0, 5), hidden: hid };
}

export function predictPlayer(x: number, z: number, heading: number, speed: number, seconds: number): { x: number; z: number } {
  const s = Math.max(0, speed);
  return {
    x: x + Math.sin(heading) * s * seconds,
    z: z + Math.cos(heading) * s * seconds,
  };
}

export function placeRoadblock(x: number, z: number, heading: number, speed: number, placedAt: number): Roadblock {
  const lead = clamp(20 + Math.max(0, speed) * 1.55, 36, 88);
  const pointAt = (distance: number) => ({
    x: x + Math.sin(heading) * distance,
    z: z + Math.cos(heading) * distance,
  });
  const forwardOf = (px: number, pz: number) => (px - x) * Math.sin(heading) + (pz - z) * Math.cos(heading);
  let ahead = pointAt(lead);
  let snap = snapToRoad(ahead.x, ahead.z);
  if (forwardOf(snap.x, snap.z) < 22) {
    ahead = pointAt(lead + 24);
    const retry = snapToRoad(ahead.x, ahead.z);
    if (forwardOf(retry.x, retry.z) >= 22) snap = retry;
    else snap = { ...snapToRoad(ahead.x, ahead.z), x: ahead.x, z: ahead.z, distance: 0 };
  }
  const axis = snapToRoad(snap.x, snap.z).axis;
  return {
    x: snap.x,
    z: snap.z,
    heading: axis === 'avenue' ? Math.PI / 2 : 0,
    placedAt,
  };
}

function keyOf(s: GoapState): string {
  return `${s.heat}|${s.located ? 1 : 0}|${s.chasing ? 1 : 0}|${s.roadblock ? 1 : 0}|${s.helicopter ? 1 : 0}`;
}

interface ActionDef {
  id: string;
  pre: (s: GoapState) => boolean;
  apply: (s: GoapState) => GoapState;
}

const ACTIONS: ActionDef[] = [
  {
    id: 'begin_pursuit',
    pre: (s) => s.heat >= 1 && s.located && !s.chasing,
    apply: (s) => ({ ...s, chasing: true }),
  },
  {
    id: 'deploy_roadblock',
    pre: (s) => s.heat >= 3 && s.chasing && !s.roadblock,
    apply: (s) => ({ ...s, roadblock: true }),
  },
  {
    id: 'call_helicopter',
    pre: (s) => s.heat >= 4 && s.chasing && !s.helicopter,
    apply: (s) => ({ ...s, helicopter: true }),
  },
  {
    id: 'search',
    pre: (s) => s.heat >= 1 && !s.located,
    apply: (s) => ({ ...s, located: true }),
  },
  {
    id: 'disengage',
    pre: (s) => s.heat < 1 && (s.chasing || s.roadblock || s.helicopter),
    apply: (s) => ({ ...s, chasing: false, roadblock: false, helicopter: false, located: true }),
  },
];

function goalMet(heat: number, s: GoapState): boolean {
  if (heat < 1) return !s.chasing && !s.roadblock && !s.helicopter;
  if (heat < 3) return s.chasing && s.located && !s.roadblock && !s.helicopter;
  if (heat < 4) return s.chasing && s.located && s.roadblock && !s.helicopter;
  return s.chasing && s.located && s.roadblock && s.helicopter;
}

export function goalName(heat: number): string {
  if (heat < 1) return 'Resume patrol';
  if (heat < 3) return 'Close and pursue';
  if (heat < 4) return 'Contain with a roadblock';
  return 'Air-ground containment';
}

export function planGoap(state: GoapState): string[] {
  const heat = state.heat;
  if (goalMet(heat, state)) {
    if (heat < 1) return ['patrol'];
    if (heat >= 4) return ['hold_perimeter'];
    if (heat >= 3) return ['hold_roadblock'];
    return ['pursue'];
  }
  const queue: { s: GoapState; path: string[] }[] = [{ s: state, path: [] }];
  const seen = new Set<string>([keyOf(state)]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.path.length >= 4) continue;
    for (const action of ACTIONS) {
      if (!action.pre(cur.s)) continue;
      const next = action.apply(cur.s);
      const k = keyOf(next);
      if (seen.has(k)) continue;
      seen.add(k);
      const path = cur.path.concat(action.id);
      if (goalMet(heat, next)) return path;
      queue.push({ s: next, path });
    }
  }
  return ['patrol'];
}

function unit(value: number): number {
  return clamp(value, 0, 1);
}

export function scoreTactics(view: {
  heat: number;
  speed: number;
  distance: number;
  hidden: number;
  policeCount: number;
  roadblock: boolean;
  helicopter: boolean;
  located: boolean;
}): UtilityScore[] {
  const heat = view.heat;
  const speedN = unit(view.speed / 45);
  const close = unit(1 - view.distance / 120);
  const hiddenN = unit(view.hidden / 8);
  const units = unit(view.policeCount / 3);
  const out: UtilityScore[] = [];
  const push = (action: string, considerations: Consideration[]) => {
    let score = 1;
    for (const c of considerations) score *= unit(c.value);
    out.push({ action, score, considerations });
  };
  push('patrol', [
    { name: 'calm', value: heat < 1 ? 1 : 0.05 },
    { name: 'no contact', value: view.located ? 0.35 : 1 },
  ]);
  push('pursue', [
    { name: 'heat', value: unit(heat / 2) },
    { name: 'located', value: view.located ? 1 : 0 },
    { name: 'proximity', value: 0.35 + close * 0.65 },
  ]);
  push('intercept', [
    { name: 'heat', value: heat >= 2 ? 1 : 0 },
    { name: 'speed', value: 0.2 + speedN * 0.8 },
    { name: 'located', value: view.located ? 1 : 0 },
  ]);
  push('flank', [
    { name: 'heat', value: heat >= 2 ? 1 : 0 },
    { name: 'units', value: units },
    { name: 'located', value: view.located ? 1 : 0 },
  ]);
  push('deploy_roadblock', [
    { name: 'heat gate', value: heat >= 3 ? 1 : 0 },
    { name: 'speed', value: 0.3 + speedN * 0.7 },
    { name: 'not deployed', value: view.roadblock ? 0.15 : 1 },
  ]);
  push('call_helicopter', [
    { name: 'heat gate', value: heat >= 4 ? 1 : 0 },
    { name: 'not airborne', value: view.helicopter ? 0.2 : 1 },
    { name: 'pursuit', value: heat >= 4 ? 1 : 0 },
  ]);
  push('search', [
    { name: 'heat', value: heat >= 1 ? 1 : 0 },
    { name: 'unseen', value: view.located ? 0 : 0.3 + hiddenN * 0.7 },
  ]);
  return out;
}

export function createRoster(): PoliceUnit[] {
  return Array.from({ length: 6 }, (_, i) => ({
    id: `SBA-${i + 1}`,
    x: -120 + i * 36,
    z: sampleCircuit(0.75).z + 18,
    heading: 0,
    speed: 12,
    role: 'patrol' as UnitRole,
    waypoint: i % 4,
    active: i < 2,
  }));
}

export function createHelicopter(x = 0, z = 0): HeliState {
  return { x, y: 40, z, heading: 0, active: false, sweep: 0 };
}

function rosterNeed(level: number): number {
  if (level >= 4) return 6;
  if (level >= 3) return 5;
  if (level >= 1) return 3;
  return 2;
}

function syncRoster(units: PoliceUnit[], level: number, playerX: number, playerZ: number, heading: number): void {
  const need = rosterNeed(level);
  let active = 0;
  for (const u of units) if (u.active) active++;
  for (const u of units) {
    if (active >= need) break;
    if (u.active) continue;
    u.active = true;
    const back = 16 + active * 9;
    const side = (active % 2 === 0 ? -1 : 1) * 4;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);
    u.x = playerX - fx * back + rx * side;
    u.z = playerZ - fz * back + rz * side;
    u.heading = heading;
    u.speed = 18;
    active++;
  }
  let seen = 0;
  for (const u of units) {
    if (!u.active) continue;
    seen++;
    if (seen > need) {
      u.active = false;
      u.role = 'patrol';
    }
  }
}

const PATROL: { x: number; z: number }[] = [
  sampleCircuit(0.75),
  sampleCircuit(0.0),
  sampleCircuit(0.25),
  sampleCircuit(0.5),
];

export function stepChaser(
  unit: PoliceUnit,
  targetX: number,
  targetZ: number,
  dtIn: number,
  maxSpeed: number,
  stopDist: number,
): void {
  const dt = clampDt(dtIn);
  const dx = targetX - unit.x;
  const dz = targetZ - unit.z;
  const dist = Math.hypot(dx, dz) || 0.0001;
  const desired = Math.atan2(dx, dz);
  unit.heading = steerToward(unit.heading, desired, 2.4 * dt);
  const align = Math.cos(desired - unit.heading);
  let want = maxSpeed;
  if (dist < stopDist) want = 0;
  else if (align < 0.35) want = maxSpeed * 0.4;
  unit.speed += (want - unit.speed) * Math.min(1, dt * 2);
  unit.x += Math.sin(unit.heading) * unit.speed * dt;
  unit.z += Math.cos(unit.heading) * unit.speed * dt;
}

function nearestDistance(units: PoliceUnit[], x: number, z: number): number {
  let best = Infinity;
  for (const u of units) {
    if (!u.active) continue;
    best = Math.min(best, Math.hypot(u.x - x, u.z - z));
  }
  return best;
}

function passedBlock(block: Roadblock, x: number, z: number, heading: number): boolean {
  const dx = x - block.x;
  const dz = z - block.z;
  return dx * Math.sin(heading) + dz * Math.cos(heading) > 10;
}

export function stepHelicopter(
  heli: HeliState,
  playerX: number,
  playerZ: number,
  playerHeading: number,
  active: boolean,
  dtIn: number,
): void {
  const dt = clampDt(dtIn);
  heli.active = active;
  const k = 1 - Math.exp(-1.7 * dt);
  if (!active) {
    heli.y += (52 - heli.y) * Math.min(1, dt * 0.6);
    return;
  }
  const fx = Math.sin(playerHeading);
  const fz = Math.cos(playerHeading);
  const rx = Math.cos(playerHeading);
  const rz = -Math.sin(playerHeading);
  const wantX = playerX - fx * 12 + rx * 7;
  const wantZ = playerZ - fz * 12 + rz * 7;
  heli.x += (wantX - heli.x) * k;
  heli.z += (wantZ - heli.z) * k;
  heli.y += (27 - heli.y) * k;
  heli.heading = playerHeading;
  heli.sweep += dt * 0.85;
}

export function tickDirector(input: DirectorInput): DirectorOutput {
  const dt = clampDt(input.dt);
  const heatState = updateHeat(input.heat, input.hiddenSeconds, input.offense, input.policeNearby, dt);
  const level = heatLevel(heatState.heat);
  const units = input.units;
  syncRoster(units, level, input.playerX, input.playerZ, input.playerHeading);

  const distance = nearestDistance(units, input.playerX, input.playerZ);
  const located = distance < 78 || heatState.hidden < 4 || input.policeNearby;
  const prediction = predictPlayer(input.playerX, input.playerZ, input.playerHeading, input.playerSpeed, 1.45);

  let roadblock = input.roadblock;
  if (level >= 3) {
    const stale = !roadblock || input.time - roadblock.placedAt > 14 || passedBlock(roadblock, input.playerX, input.playerZ, input.playerHeading);
    if (stale) roadblock = placeRoadblock(input.playerX, input.playerZ, input.playerHeading, input.playerSpeed, input.time);
  } else {
    roadblock = null;
  }
  const helicopter = level >= 4;

  const goap: GoapState = {
    heat: level,
    located,
    chasing: level >= 1,
    roadblock: !!roadblock,
    helicopter,
  };
  const plan = planGoap(goap);
  const utilities = scoreTactics({
    heat: level,
    speed: Math.abs(input.playerSpeed),
    distance: Number.isFinite(distance) ? distance : 200,
    hidden: heatState.hidden,
    policeCount: units.filter((u) => u.active).length,
    roadblock: !!roadblock,
    helicopter,
    located,
  });
  const byScore = (name: string) => utilities.find((u) => u.action === name)?.score ?? 0;
  let primary = 'patrol';
  if (level >= 1) {
    primary = 'pursue';
    if (byScore('intercept') > byScore('pursue') && byScore('intercept') > byScore('flank')) primary = 'intercept';
    else if (byScore('flank') > byScore('pursue')) primary = 'flank';
    if (!located) primary = 'search';
  }

  const chasers: PoliceUnit[] = [];
  const blockers: PoliceUnit[] = [];
  for (const u of units) {
    if (!u.active) continue;
    if (roadblock && blockers.length < 3) blockers.push(u);
    else chasers.push(u);
  }

  blockers.forEach((u, i) => {
    const offsets = [-7, 0, 7];
    const off = offsets[i] ?? 0;
    const tx = roadblock!.x + Math.sin(roadblock!.heading) * off;
    const tz = roadblock!.z + Math.cos(roadblock!.heading) * off;
    u.role = 'roadblock';
    stepChaser(u, tx, tz, dt, 36, 1.4);
    if (Math.hypot(u.x - tx, u.z - tz) < 2.2) {
      u.speed = 0;
      u.heading = roadblock!.heading + Math.PI / 2;
    }
  });

  chasers.forEach((u, i) => {
    const fx = Math.sin(input.playerHeading);
    const fz = Math.cos(input.playerHeading);
    const rx = Math.cos(input.playerHeading);
    const rz = -Math.sin(input.playerHeading);
    let tx = input.playerX - fx * (7 + i * 6);
    let tz = input.playerZ - fz * (7 + i * 6);
    let role: UnitRole = 'pursue';
    if (level < 1) {
      role = 'patrol';
      const wp = PATROL[u.waypoint % PATROL.length];
      tx = wp.x;
      tz = wp.z;
      if (Math.hypot(u.x - tx, u.z - tz) < 8) u.waypoint = (u.waypoint + 1) % PATROL.length;
      stepChaser(u, tx, tz, dt, 16, 4);
    } else if (primary === 'intercept') {
      role = 'intercept';
      const side = i % 2 === 0 ? 6 : -6;
      tx = prediction.x + rx * side;
      tz = prediction.z + rz * side;
      stepChaser(u, tx, tz, dt, 48, 6);
    } else if (primary === 'flank') {
      role = 'flank';
      const side = i % 2 === 0 ? 5.5 : -5.5;
      tx = input.playerX + rx * side - fx * 2;
      tz = input.playerZ + rz * side - fz * 2;
      stepChaser(u, tx, tz, dt, 46, 3.5);
    } else {
      stepChaser(u, tx, tz, dt, 44, 5);
    }
    u.role = role;
  });

  const partial = heatState.heat - level;
  const inspector: InspectorSnapshot = {
    heat: heatState.heat,
    stars: level,
    goal: goalName(level),
    plan,
    primary,
    utilities,
    units: units.map((u) => ({ id: u.id, role: u.role, x: u.x, z: u.z, active: u.active })),
    helicopter,
    roadblock: roadblock ? { x: roadblock.x, z: roadblock.z } : null,
    prediction,
    hiddenSeconds: heatState.hidden,
  };

  return {
    heat: heatState.heat,
    hiddenSeconds: heatState.hidden,
    stars: level,
    partial,
    units,
    roadblock,
    helicopter,
    prediction,
    plan,
    goal: goalName(level),
    utilities,
    primary,
    inspector,
  };
}

import { clamp, mulberry32 } from './math';
import { snapToRoad } from './world';

export type ContractKind = 'drift' | 'checkpoint' | 'courier' | 'evasion';
export type ContractStatus = 'offered' | 'active' | 'success' | 'failed';

export interface Waypoint {
  x: number;
  z: number;
  r: number;
}

export interface Contract {
  id: string;
  kind: ContractKind;
  title: string;
  description: string;
  goal: number;
  progress: number;
  timeLimit: number;
  elapsed: number;
  cash: number;
  rep: number;
  waypoints: Waypoint[];
  nextWaypoint: number;
  status: ContractStatus;
}

export interface PlayerStyle {
  heat: number;
  speed: number;
  driftRecent: number;
}

export interface MissionEvents {
  driftScore: number;
  x: number;
  z: number;
  speed: number;
  busted: boolean;
  inZone: boolean;
}

const COPY: Record<ContractKind, { title: string; description: string; cash: number; rep: number; goal: number; time: number }> = {
  drift: {
    title: 'Glasswater Drift',
    description: 'Hold a long slide and bank drift score before the timer dies. The plaza ring doubles the style.',
    cash: 850,
    rep: 4,
    goal: 80,
    time: 48,
  },
  checkpoint: {
    title: 'Neon Checkpoint Run',
    description: 'Thread the glowing gates in order. High speed through a gate pads the score.',
    cash: 1100,
    rep: 5,
    goal: 5,
    time: 55,
  },
  courier: {
    title: 'Vesper Courier',
    description: 'Pick up the Vesper case and drop it at the marked pier plaza. No questions.',
    cash: 700,
    rep: 3,
    goal: 2,
    time: 42,
  },
  evasion: {
    title: 'SBA Evasion Bounty',
    description: 'Stay out of cuffs until the bounty clock clears. A bust forfeits the purse.',
    cash: 1600,
    rep: 8,
    goal: 22,
    time: 28,
  },
};

export function chooseContractKind(style: PlayerStyle): ContractKind {
  if (style.heat >= 3) return 'evasion';
  if (style.driftRecent >= 40) return 'drift';
  if (style.speed >= 34) return 'checkpoint';
  return 'courier';
}

function ahead(x: number, z: number, heading: number, count: number, spacing: number, rand: () => number): Waypoint[] {
  const pts: Waypoint[] = [];
  let px = x;
  let pz = z;
  let h = heading;
  for (let i = 0; i < count; i++) {
    h += (rand() - 0.45) * 0.9;
    const dist = spacing * (0.8 + rand() * 0.35);
    px += Math.sin(h) * dist;
    pz += Math.cos(h) * dist;
    const snap = snapToRoad(px, pz);
    pts.push({ x: snap.x, z: snap.z, r: 7.5 });
    px = snap.x;
    pz = snap.z;
  }
  return pts;
}

let contractSerial = 1;

export function createContract(kind: ContractKind, x: number, z: number, heading: number, seed: number): Contract {
  const meta = COPY[kind];
  const rand = mulberry32(seed);
  let waypoints: Waypoint[] = [];
  if (kind === 'checkpoint') waypoints = ahead(x, z, heading, 5, 42, rand);
  else if (kind === 'courier') waypoints = ahead(x, z, heading, 2, 55, rand);
  else if (kind === 'drift') waypoints = ahead(x, z, heading, 1, 28, rand);
  else waypoints = ahead(x, z, heading + Math.PI, 1, 70, rand);
  return {
    id: `vesper-${contractSerial++}`,
    kind,
    title: meta.title,
    description: meta.description,
    goal: meta.goal,
    progress: 0,
    timeLimit: meta.time,
    elapsed: 0,
    cash: meta.cash,
    rep: meta.rep,
    waypoints,
    nextWaypoint: 0,
    status: 'offered',
  };
}

export function acceptContract(contract: Contract): Contract {
  if (contract.status === 'offered') contract.status = 'active';
  return contract;
}

export function tickContract(contract: Contract, ev: MissionEvents, dt: number): Contract {
  if (contract.status !== 'active') return contract;
  const step = clamp(dt, 0, 0.05);
  contract.elapsed += step;
  if (contract.kind === 'drift') {
    const gain = ev.driftScore * (ev.inZone ? 1.5 : 1);
    contract.progress += gain;
    if (contract.progress >= contract.goal) contract.status = 'success';
  } else if (contract.kind === 'checkpoint' || contract.kind === 'courier') {
    const wp = contract.waypoints[contract.nextWaypoint];
    if (wp && Math.hypot(ev.x - wp.x, ev.z - wp.z) <= wp.r) {
      const speedBonus = contract.kind === 'checkpoint' && ev.speed > 30 ? 0.25 : 0;
      contract.progress += 1 + speedBonus;
      contract.nextWaypoint += 1;
      if (contract.nextWaypoint >= contract.waypoints.length) contract.status = 'success';
    }
  } else if (contract.kind === 'evasion') {
    if (ev.busted) {
      contract.status = 'failed';
      return contract;
    }
    contract.progress += step;
    if (contract.progress >= contract.goal) contract.status = 'success';
  }
  if (contract.status === 'active' && contract.elapsed > contract.timeLimit) contract.status = 'failed';
  return contract;
}

export function contractPayout(contract: Contract, combo: number): { cash: number; rep: number; multiplier: number } {
  const multiplier = 1 + Math.max(0, combo) * 0.15;
  return {
    cash: Math.round(contract.cash * multiplier),
    rep: Math.max(1, Math.round(contract.rep * multiplier)),
    multiplier,
  };
}

export function stepCombo(
  combo: number,
  idle: number,
  event: { drift: boolean; nearMiss: boolean; stunt: boolean },
  dt: number,
): { combo: number; idle: number; multiplier: number } {
  const step = clamp(dt, 0, 0.05);
  let c = combo;
  let idleT = idle;
  if (event.drift || event.nearMiss || event.stunt) {
    c += (event.nearMiss ? 1 : 0) + (event.stunt ? 1 : 0) + (event.drift ? step * 1.6 : 0);
    c = Math.min(20, c);
    idleT = 0;
  } else {
    idleT += step;
    if (idleT > 2.4) c = Math.max(0, c - step * 0.85);
  }
  return { combo: c, idle: idleT, multiplier: 1 + c * 0.15 };
}

export function inDriftZone(contract: Contract | null, x: number, z: number): boolean {
  if (!contract || contract.kind !== 'drift' || contract.status !== 'active') return false;
  const zone = contract.waypoints[0];
  if (!zone) return false;
  return Math.hypot(x - zone.x, z - zone.z) <= zone.r + 6;
}

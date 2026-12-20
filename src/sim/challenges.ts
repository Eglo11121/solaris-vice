import { mulberry32 } from './math';
import { CIRCUIT, driftPadSpot, sampleCircuit } from './circuit';
import { STUNT_COURSES } from './stunts';

export type ChallengeKind = 'checkpoint' | 'escape' | 'stunt' | 'vip';
export type ChallengeStatus = 'idle' | 'active' | 'success' | 'failed';

export interface ChallengeGate {
  x: number;
  z: number;
  r: number;
  heading: number;
}

export interface Challenge {
  kind: ChallengeKind;
  title: string;
  blurb: string;
  status: ChallengeStatus;
  timeLimit: number;
  elapsed: number;
  goal: number;
  progress: number;
  cash: number;
  xp: number;
  gates: ChallengeGate[];
  nextGate: number;
}

export interface Coin {
  id: number;
  x: number;
  z: number;
  kind: 'coin' | 'nitro';
  taken: boolean;
}

export interface DriverProgress {
  cash: number;
  xp: number;
  rank: string;
  nextRankXp: number;
}

const RANKS: { name: string; xp: number }[] = [
  { name: 'Rookie', xp: 0 },
  { name: 'Street Racer', xp: 400 },
  { name: 'Pro Driver', xp: 1200 },
  { name: 'Vice Legend', xp: 2800 },
];

const COPY: Record<ChallengeKind, { title: string; blurb: string; time: number; goal: number; cash: number; xp: number }> = {
  checkpoint: {
    title: 'Checkpoint Time Trial',
    blurb: 'Hit every glowing gate around the oval before the clock dies.',
    time: 55,
    goal: 8,
    cash: 1400,
    xp: 180,
  },
  escape: {
    title: 'Police Escape',
    blurb: 'Outrun the SBA around the circuit for 30 seconds.',
    time: 30,
    goal: 30,
    cash: 2200,
    xp: 260,
  },
  stunt: {
    title: 'Stunt & Drift Master',
    blurb: 'Chain drifts on the corners or launch the infield ramps.',
    time: 48,
    goal: 90,
    cash: 1200,
    xp: 160,
  },
  vip: {
    title: 'VIP Turbo Drop',
    blurb: 'Collect the golden crates around the track and infield.',
    time: 50,
    goal: 6,
    cash: 1600,
    xp: 200,
  },
};

export const CHALLENGE_ORDER: ChallengeKind[] = ['checkpoint', 'escape', 'stunt', 'vip'];

export function rankForXp(xp: number): { rank: string; nextRankXp: number } {
  let rank = RANKS[0];
  let next = RANKS[1]?.xp ?? RANKS[0].xp;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].xp) {
      rank = RANKS[i];
      next = RANKS[i + 1]?.xp ?? RANKS[i].xp;
    }
  }
  return { rank: rank.name, nextRankXp: next };
}

export function createCoins(seed = 7): Coin[] {
  const rand = mulberry32(seed);
  const coins: Coin[] = [];
  let id = 1;
  for (let i = 0; i < 28; i++) {
    const pose = sampleCircuit(i / 28, (rand() - 0.5) * 6);
    coins.push({ id: id++, x: pose.x, z: pose.z, kind: i % 7 === 0 ? 'nitro' : 'coin', taken: false });
  }
  const drift = driftPadSpot();
  coins.push({ id: id++, x: drift.x, z: drift.z, kind: 'nitro', taken: false });
  coins.push({ id: id++, x: 18, z: -12, kind: 'coin', taken: false });
  coins.push({ id: id++, x: -22, z: 16, kind: 'coin', taken: false });
  return coins;
}

export function collectCoins(
  coins: Coin[],
  x: number,
  z: number,
  radius = 3.2,
): { coins: Coin[]; cash: number; nitro: number; picked: Coin[] } {
  let cash = 0;
  let nitro = 0;
  const picked: Coin[] = [];
  for (const coin of coins) {
    if (coin.taken) continue;
    if (Math.hypot(coin.x - x, coin.z - z) > radius) continue;
    coin.taken = true;
    picked.push(coin);
    if (coin.kind === 'nitro') nitro += 0.28;
    else cash += 40;
  }
  return { coins, cash, nitro, picked };
}

function circuitGates(count: number, seed: number): ChallengeGate[] {
  const rand = mulberry32(seed);
  const gates: ChallengeGate[] = [];
  for (let i = 0; i < count; i++) {
    const t = (CIRCUIT.startT + 0.08 + i / count) % 1;
    const pose = sampleCircuit(t, (rand() - 0.5) * 3);
    gates.push({ x: pose.x, z: pose.z, r: 9, heading: pose.heading });
  }
  return gates;
}

function vipGates(seed: number): ChallengeGate[] {
  const rand = mulberry32(seed);
  const gates = circuitGates(4, seed);
  gates.push({ x: 0, z: 0, r: 8, heading: 0 });
  gates.push({ x: 24 + rand() * 6, z: -18, r: 8, heading: 0 });
  return gates;
}

export function createChallenge(kind: ChallengeKind, seed = 1): Challenge {
  const meta = COPY[kind];
  let gates: ChallengeGate[] = [];
  if (kind === 'checkpoint') gates = circuitGates(meta.goal, seed);
  if (kind === 'vip') gates = vipGates(seed);
  if (kind === 'stunt') {
    const ramp = STUNT_COURSES[0];
    gates = [{ x: ramp.x, z: ramp.z, r: 16, heading: ramp.heading }, { ...driftPadSpot(), heading: 0 }];
  }
  return {
    kind,
    title: meta.title,
    blurb: meta.blurb,
    status: 'idle',
    timeLimit: meta.time,
    elapsed: 0,
    goal: meta.goal,
    progress: 0,
    cash: meta.cash,
    xp: meta.xp,
    gates,
    nextGate: 0,
  };
}

export function startChallenge(challenge: Challenge): Challenge {
  challenge.status = 'active';
  challenge.elapsed = 0;
  challenge.progress = 0;
  challenge.nextGate = 0;
  return challenge;
}

export function nextChallengeKind(kind: ChallengeKind): ChallengeKind {
  const i = CHALLENGE_ORDER.indexOf(kind);
  return CHALLENGE_ORDER[(i + 1) % CHALLENGE_ORDER.length];
}

export interface ChallengeEvents {
  x: number;
  z: number;
  speed: number;
  drift: number;
  heat: number;
  stuntScore: number;
  escaped: boolean;
}

export function tickChallenge(challenge: Challenge, ev: ChallengeEvents, dt: number): Challenge {
  if (challenge.status !== 'active') return challenge;
  const step = Math.min(Math.max(dt, 0), 0.05);
  challenge.elapsed += step;
  if (challenge.kind === 'checkpoint' || challenge.kind === 'vip') {
    const gate = challenge.gates[challenge.nextGate];
    if (gate && Math.hypot(ev.x - gate.x, ev.z - gate.z) <= gate.r) {
      challenge.nextGate += 1;
      challenge.progress = challenge.nextGate;
      if (challenge.nextGate >= challenge.gates.length) challenge.status = 'success';
    }
  } else if (challenge.kind === 'escape') {
    challenge.progress = Math.min(challenge.goal, challenge.elapsed);
    if (ev.escaped && challenge.elapsed >= 8) challenge.status = 'success';
    else if (challenge.elapsed >= challenge.goal && ev.heat < 1) challenge.status = 'success';
    else if (challenge.elapsed >= challenge.goal + 4 && ev.heat >= 1) challenge.status = 'failed';
  } else if (challenge.kind === 'stunt') {
    challenge.progress += ev.stuntScore + (ev.drift > 0.38 ? ev.speed * step * 0.55 : 0);
    if (challenge.progress >= challenge.goal) challenge.status = 'success';
  }
  if (challenge.status === 'active' && challenge.elapsed > challenge.timeLimit) challenge.status = 'failed';
  return challenge;
}

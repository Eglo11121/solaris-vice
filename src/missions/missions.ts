import { dominantStyle, type Playstyle, type StyleTag } from "../ai/playstyle";
import { getCity, rampLip, roadSamples, type CityData, type Point } from "../world/city";

export type MissionKind = "courier" | "convoy" | "getaway" | "stunt";
export type StageKind = "reach" | "board" | "deliver" | "intercept" | "stunt" | "evade";

export interface Stage {
  kind: StageKind;
  label: string;
  x: number;
  z: number;
  y: number;
  radius: number;
  needsVehicle: boolean;
}

export interface MissionState {
  id: string;
  kind: MissionKind;
  title: string;
  reason: string;
  dialogue: string[];
  line: number;
  lineTimer: number;
  stages: Stage[];
  stage: number;
  status: "offered" | "active" | "success" | "failed";
  timeLeft: number;
  rewardCash: number;
  rewardRespect: number;
  evadeHold: number;
  finishedFor: number;
}

export interface MissionWorld {
  x: number;
  z: number;
  y: number;
  inVehicle: boolean;
  airborne: boolean;
  vy: number;
  stars: number;
  convoyX: number;
  convoyZ: number;
}

export interface MissionEvent {
  mission: MissionState;
  event: "none" | "accept" | "advance" | "success" | "fail";
  cash: number;
  respect: number;
  line: string | null;
}

const TITLES: Record<MissionKind, string> = {
  courier: "Neon Courier Run",
  convoy: "Armored Convoy Intercept",
  getaway: "VIP Getaway",
  stunt: "Skyline Stunt Showdown",
};

const TIMES: Record<MissionKind, number> = {
  courier: 85,
  convoy: 100,
  getaway: 120,
  stunt: 80,
};

const CASH: Record<MissionKind, number> = {
  courier: 900,
  convoy: 1600,
  getaway: 1400,
  stunt: 1100,
};

const RESPECT: Record<MissionKind, number> = {
  courier: 8,
  convoy: 14,
  getaway: 12,
  stunt: 10,
};

export function missionWeights(profile: Playstyle): Record<MissionKind, number> {
  const tag = dominantStyle(profile);
  const weights: Record<MissionKind, number> = { courier: 1, convoy: 1, getaway: 1, stunt: 1 };
  if (tag === "speed") {
    weights.courier += 3.2;
    weights.stunt += 1.4;
  } else if (tag === "getaway") {
    weights.convoy += 3.2;
    weights.getaway += 2.2;
  } else if (tag === "stealth") {
    weights.getaway += 3.4;
    weights.courier += 1.1;
  } else if (tag === "stunt") {
    weights.stunt += 4;
    weights.courier += 0.4;
  } else {
    weights.courier += 0.8;
  }
  return weights;
}

function pickKind(profile: Playstyle, rng: () => number): MissionKind {
  const weights = missionWeights(profile);
  const entries = Object.entries(weights) as [MissionKind, number][];
  let roll = rng() * entries.reduce((sum, entry) => sum + entry[1], 0);
  for (const [kind, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return kind;
  }
  return "courier";
}

function shuffle(points: Point[], rng: () => number): Point[] {
  const bag = points.slice();
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = bag[i];
    bag[i] = bag[j];
    bag[j] = swap;
  }
  return bag;
}

function spreadPoints(city: CityData, rng: () => number, player: Point, count: number, minSep: number): Point[] {
  const pool = roadSamples(city).filter(
    (p) => p.z < 82 && p.z > -165 && Math.abs(p.x) < 170 && Math.hypot(p.x - player.x, p.z - player.z) > 24,
  );
  const chosen: Point[] = [];
  for (const point of shuffle(pool.length ? pool : roadSamples(city), rng)) {
    if (chosen.every((kept) => Math.hypot(kept.x - point.x, kept.z - point.z) >= minSep)) chosen.push(point);
    if (chosen.length === count) break;
  }
  while (chosen.length < count) chosen.push(pool[chosen.length % Math.max(1, pool.length)] ?? { x: 0, z: 78 });
  return chosen;
}

function dialogueFor(kind: MissionKind, tag: StyleTag): string[] {
  const opener: Record<StyleTag, string> = {
    speed: "Vesper: You treat Solara like a private runway.",
    getaway: "Vesper: Heat follows you, and somehow you look better in it.",
    stealth: "Vesper: You move quiet. The bay notices the people who don't.",
    stunt: "Vesper: The ramps have been lonely. That ends when you turn the key.",
    balanced: "Vesper: Solaris Bay is restless, and so are you.",
  };
  const body: Record<MissionKind, string[]> = {
    courier: [
      "Vesper: Four drops across the lit grid. The parcels do not enjoy sirens.",
      "Vesper: Lumen FM will pretend this is ordinary traffic.",
    ],
    convoy: [
      "Vesper: An armored hauler is crossing midtown. Catch it, then end the route at Dock Nine.",
      "Vesper: Don't fall in love with the chase. The dock is the paycheck.",
    ],
    getaway: [
      "Vesper: A guest at Solara Hotel needs the pier. The SBA is not invited.",
      "Vesper: If the stars come up, drown them before you call it clean.",
    ],
    stunt: [
      "Vesper: Three lips of concrete. Leave the ground and the bay pays for the view.",
      "Vesper: Style is the whole contract. Try not to donate the car to a lobby.",
    ],
  };
  return [opener[tag], ...body[kind]];
}

function stage(partial: Stage): Stage {
  return partial;
}

export function generateMission(opts: {
  profile: Playstyle;
  rng: () => number;
  player: Point;
  city?: CityData;
  now?: number;
}): MissionState {
  const city = opts.city ?? getCity();
  const kind = pickKind(opts.profile, opts.rng);
  const tag = dominantStyle(opts.profile);
  const hotel = city.landmarks.find((mark) => mark.id === "solara")!;
  const marina = city.landmarks.find((mark) => mark.id === "marina")!;
  const docks = city.landmarks.find((mark) => mark.id === "docks")!;
  let stages: Stage[] = [];
  if (kind === "courier") {
    stages = spreadPoints(city, opts.rng, opts.player, 4, 36).map((point, index) =>
      stage({
        kind: "reach",
        label: `Drop ${index + 1} of 4`,
        x: point.x,
        z: point.z,
        y: 1.5,
        radius: 8,
        needsVehicle: true,
      }),
    );
  } else if (kind === "convoy") {
    stages = [
      stage({
        kind: "intercept",
        label: "Intercept the hauler",
        x: 150,
        z: -40,
        y: 2,
        radius: 9,
        needsVehicle: true,
      }),
      stage({
        kind: "deliver",
        label: "Deliver to Dock Nine",
        x: docks.x,
        z: docks.z,
        y: 1.6,
        radius: 12,
        needsVehicle: true,
      }),
    ];
  } else if (kind === "getaway") {
    stages = [
      stage({
        kind: "reach",
        label: "Meet the VIP at Solara",
        x: hotel.x,
        z: hotel.z,
        y: 1.5,
        radius: 10,
        needsVehicle: false,
      }),
      stage({
        kind: "board",
        label: "Get the VIP into a vehicle",
        x: hotel.x,
        z: hotel.z,
        y: 1.5,
        radius: 14,
        needsVehicle: true,
      }),
      stage({
        kind: "deliver",
        label: "Reach Pier Marina",
        x: marina.x,
        z: marina.z,
        y: 2,
        radius: 11,
        needsVehicle: true,
      }),
      stage({
        kind: "evade",
        label: "Lose the SBA at the marina",
        x: marina.x,
        z: marina.z,
        y: 2,
        radius: 18,
        needsVehicle: false,
      }),
    ];
  } else {
    stages = city.ramps.slice(0, 3).map((ramp, index) => {
      const lip = rampLip(ramp);
      return stage({
        kind: "stunt",
        label: `Clear jump ${index + 1} of 3`,
        x: lip.x,
        z: lip.z,
        y: lip.y,
        radius: 8,
        needsVehicle: true,
      });
    });
  }
  return {
    id: `contract-${kind}-${Math.floor(opts.rng() * 9999)}`,
    kind,
    title: TITLES[kind],
    reason: `Mission director read the dominant playstyle as ${tag} and weighted ${kind} highest.`,
    dialogue: dialogueFor(kind, tag),
    line: 0,
    lineTimer: 0,
    stages,
    stage: 0,
    status: "offered",
    timeLeft: TIMES[kind],
    rewardCash: CASH[kind],
    rewardRespect: RESPECT[kind],
    evadeHold: 0,
    finishedFor: 0,
  };
}

function currentLine(mission: MissionState): string | null {
  if (mission.line < 0 || mission.line >= mission.dialogue.length) return null;
  return mission.dialogue[mission.line];
}

export function tickMission(mission: MissionState, dt: number, world: MissionWorld, accept: boolean): MissionEvent {
  const next: MissionState = { ...mission, lineTimer: mission.lineTimer + dt };
  if (next.status === "offered") {
    if (!accept) return { mission: next, event: "none", cash: 0, respect: 0, line: currentLine(next) };
    next.status = "active";
    next.line = 0;
    next.lineTimer = 0;
    return { mission: next, event: "accept", cash: 0, respect: 0, line: currentLine(next) };
  }
  if (next.status === "success" || next.status === "failed") {
    next.finishedFor += dt;
    return { mission: next, event: "none", cash: 0, respect: 0, line: null };
  }

  next.timeLeft -= dt;
  if (next.lineTimer > 4.5 && next.line < next.dialogue.length - 1) {
    next.line += 1;
    next.lineTimer = 0;
  }
  if (next.timeLeft <= 0) {
    next.status = "failed";
    next.finishedFor = 0;
    return { mission: next, event: "fail", cash: 0, respect: 0, line: "Vesper: Clock's dead. The bay keeps the money." };
  }

  const step = next.stages[next.stage];
  const tx = step.kind === "intercept" ? world.convoyX : step.x;
  const tz = step.kind === "intercept" ? world.convoyZ : step.z;
  const dist = Math.hypot(world.x - tx, world.z - tz);
  let done = false;
  if (step.kind === "stunt") {
    done = world.inVehicle && world.airborne && world.y > 1.8 && dist < step.radius;
  } else if (step.kind === "evade") {
    if (dist < step.radius && world.stars === 0) next.evadeHold += dt;
    else next.evadeHold = Math.max(0, next.evadeHold - dt * 0.35);
    done = next.evadeHold >= 3;
  } else if (step.kind === "board") {
    done = world.inVehicle && dist < step.radius;
  } else {
    done = dist < step.radius && (!step.needsVehicle || world.inVehicle);
  }

  if (!done) {
    return { mission: next, event: "none", cash: 0, respect: 0, line: currentLine(next) };
  }
  if (next.stage < next.stages.length - 1) {
    next.stage += 1;
    next.evadeHold = 0;
    next.timeLeft += 6;
    return { mission: next, event: "advance", cash: 0, respect: 0, line: currentLine(next) };
  }
  next.status = "success";
  next.finishedFor = 0;
  return {
    mission: next,
    event: "success",
    cash: next.rewardCash,
    respect: next.rewardRespect,
    line: "Vesper: Clean. The respect is yours — try not to spend it all on nitro.",
  };
}

export function missionMarker(mission: MissionState | null, convoy: Point | null): { x: number; y: number; z: number; label: string } | null {
  if (!mission || (mission.status !== "active" && mission.status !== "offered")) return null;
  const step = mission.stages[mission.stage];
  if (!step) return null;
  if (mission.status === "offered") {
    return { x: step.x, y: step.y, z: step.z, label: mission.title };
  }
  if (step.kind === "intercept" && convoy) return { x: convoy.x, y: 3, z: convoy.z, label: step.label };
  return { x: step.x, y: step.y, z: step.z, label: step.label };
}

export function missionObjective(mission: MissionState | null): string {
  if (!mission) return "Vesper is watching how you drive.";
  if (mission.status === "offered") return `${mission.title} — press G`;
  if (mission.status === "success") return `${mission.title} sealed`;
  if (mission.status === "failed") return `${mission.title} burned`;
  return mission.stages[mission.stage]?.label ?? mission.title;
}

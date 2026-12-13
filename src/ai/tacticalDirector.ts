import { clamp } from "../engine/math";
import { hasLineOfSight, snapToRoad, type CityData, type Point } from "../world/city";
import { type SearchCone } from "./wanted";

export type SquadRole = "patrol" | "pursue" | "flank-left" | "flank-right" | "roadblock" | "search";
export type SquadGoal = "patrol" | "intercept" | "contain" | "search";

export interface DirectorUnit {
  id: string;
  x: number;
  z: number;
  heading: number;
  sees: boolean;
}

export interface UnitOrder {
  id: string;
  role: SquadRole;
  utility: number;
  targetX: number;
  targetZ: number;
  reason: string;
}

export interface DirectorPlan {
  goal: SquadGoal;
  goalScore: number;
  strategy: string;
  orders: UnitOrder[];
  /** Goal-level utility scores, exposed to the inspector HUD. */
  utilities: Record<SquadGoal, number>;
  searchCone: SearchCone | null;
  losCount: number;
}

export interface DirectorInput {
  stars: number;
  anyLos: boolean;
  hasLast: boolean;
  player: { x: number; z: number; vx: number; vz: number; heading: number };
  units: DirectorUnit[];
  city: CityData;
  cone: SearchCone | null;
}

const STRATEGY: Record<SquadGoal, string> = {
  contain:
    "Containment net: a pursuit pins the suspect, flanks seal both sides, and a roadblock drops ahead of the velocity vector.",
  intercept: "Hot intercept: the best-placed unit pursues while a flank cuts the escape lane.",
  search: "Line of sight is broken. Units sweep a decaying search cone along the last known escape heading.",
  patrol: "No active heat. A pair stays on a public patrol so the bay never feels empty.",
};

function forward(player: DirectorInput["player"]): Point {
  const speed = Math.hypot(player.vx, player.vz);
  if (speed > 1) return { x: player.vx / speed, z: player.vz / speed };
  return { x: Math.cos(player.heading), z: Math.sin(player.heading) };
}

export function predictRoadblock(player: DirectorInput["player"], city: CityData): Point {
  const f = forward(player);
  const speed = Math.hypot(player.vx, player.vz);
  const lead = clamp(speed * 2.15, 22, 60);
  return snapToRoad(player.x + f.x * lead, player.z + f.z * lead, city);
}

function flankPoint(player: DirectorInput["player"], sign: 1 | -1, city: CityData): Point {
  const f = forward(player);
  const lx = -f.z * sign;
  const lz = f.x * sign;
  return snapToRoad(player.x + lx * 48 + f.x * 18, player.z + lz * 48 + f.z * 18, city);
}

function searchAnchors(cone: SearchCone, count: number): Point[] {
  const anchors: Point[] = [];
  const n = Math.max(1, count);
  for (let i = 0; i < n; i += 1) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const ang = (t - 0.5) * cone.angle;
    const dist = cone.length * (0.42 + ((i * 3) % 5) * 0.1);
    const dx = cone.dirX * Math.cos(ang) - cone.dirZ * Math.sin(ang);
    const dz = cone.dirX * Math.sin(ang) + cone.dirZ * Math.cos(ang);
    anchors.push({ x: cone.x + dx * dist, z: cone.z + dz * dist });
  }
  return anchors;
}

function sideOf(player: DirectorInput["player"], unit: DirectorUnit): number {
  const f = forward(player);
  return f.x * (unit.z - player.z) - f.z * (unit.x - player.x);
}

function aheadDot(player: DirectorInput["player"], unit: DirectorUnit): number {
  const f = forward(player);
  const dx = unit.x - player.x;
  const dz = unit.z - player.z;
  const d = Math.hypot(dx, dz) || 1;
  return (dx / d) * f.x + (dz / d) * f.z;
}

/**
 * Utility / GOAP squad planner.
 * Goals compete (patrol, intercept, contain, search). The winning goal unlocks
 * a role set, and each unit bids on those roles with a utility score.
 * Roles that would stack (two roadblocks, two left flanks) are claimed once.
 */
export function planSquad(input: DirectorInput): DirectorPlan {
  const utilities: Record<SquadGoal, number> = {
    patrol: input.stars <= 0 ? 0.84 : 0.06,
    search: input.stars > 0 && !input.anyLos ? (input.hasLast ? 0.82 + input.stars * 0.02 : 0.66) : 0,
    intercept: input.stars > 0 && input.anyLos ? 0.5 + input.stars * 0.04 : 0,
    contain: input.stars >= 3 && input.anyLos ? 0.8 + (input.stars - 3) * 0.04 : 0,
  };
  let goal: SquadGoal = "patrol";
  let goalScore = -1;
  const goals: SquadGoal[] = ["contain", "search", "intercept", "patrol"];
  for (const key of goals) {
    if (utilities[key] > goalScore) {
      goal = key;
      goalScore = utilities[key];
    }
  }

  const orders: UnitOrder[] = [];
  const used = new Set<string>();

  const claim = (unit: DirectorUnit, role: SquadRole, utility: number, target: Point, reason: string) => {
    used.add(unit.id);
    orders.push({
      id: unit.id,
      role,
      utility: clamp(utility, 0, 1),
      targetX: target.x,
      targetZ: target.z,
      reason,
    });
  };

  if (goal === "patrol") {
    input.units.forEach((unit, index) => {
      const route = input.city.routes.patrol;
      const wp = route[index % route.length];
      claim(unit, "patrol", 0.52, wp, "Low heat — holding a visible patrol loop.");
    });
  } else if (goal === "search") {
    const cone: SearchCone = input.cone ?? {
      x: input.player.x,
      z: input.player.z,
      dirX: forward(input.player).x,
      dirZ: forward(input.player).z,
      length: 36 + input.stars * 8,
      angle: 0.95,
    };
    const anchors = searchAnchors(cone, input.units.length);
    input.units.forEach((unit, index) => {
      const anchor = anchors[index % anchors.length];
      const target = snapToRoad(anchor.x, anchor.z, input.city);
      const dist = Math.hypot(unit.x - anchor.x, unit.z - anchor.z);
      const utility = 0.5 + (1 - Math.min(1, dist / cone.length)) * 0.45;
      claim(unit, "search", utility, target, `Sweep ${Math.round(cone.angle * 57)}° cone from the last contact.`);
    });
  } else {
    const pursueAt = {
      x: input.player.x + input.player.vx * 0.4,
      z: input.player.z + input.player.vz * 0.4,
    };
    const roadblock = predictRoadblock(input.player, input.city);
    const left = flankPoint(input.player, 1, input.city);
    const right = flankPoint(input.player, -1, input.city);
    const allow = new Set<SquadRole>(["pursue"]);
    if (goal === "contain" || input.stars >= 2) {
      allow.add("flank-left");
      allow.add("flank-right");
      allow.add("roadblock");
    }
    const roleOrder: SquadRole[] =
      goal === "contain"
        ? ["roadblock", "pursue", "flank-left", "flank-right"]
        : ["pursue", "flank-left", "flank-right", "roadblock"];

    type Bid = { unit: DirectorUnit; utility: number };
    const bids = new Map<SquadRole, Bid[]>();
    for (const role of roleOrder) bids.set(role, []);
    for (const unit of input.units) {
      const dist = Math.hypot(unit.x - input.player.x, unit.z - input.player.z);
      const near = 1 - Math.min(1, dist / 100);
      const see = unit.sees ? 1 : 0.4;
      bids.get("pursue")!.push({ unit, utility: see * (0.42 + near * 0.5) });
      const side = sideOf(input.player, unit);
      bids.get("flank-left")!.push({ unit, utility: (side > 0 ? 0.74 : 0.3) * (0.55 + near * 0.4) });
      bids.get("flank-right")!.push({ unit, utility: (side < 0 ? 0.74 : 0.3) * (0.55 + near * 0.4) });
      bids.get("roadblock")!.push({ unit, utility: 0.35 + Math.max(0, aheadDot(input.player, unit)) * 0.55 });
    }
    const reasons: Record<SquadRole, string> = {
      pursue: "Pursuit pressure — leading the suspect along their velocity.",
      "flank-left": "Port flank — this unit is already outside the escape vector.",
      "flank-right": "Starboard flank — cutting across the inside line.",
      roadblock: "Roadblock set ahead of the velocity vector.",
      patrol: "Patrol.",
      search: "Search.",
    };
    const targets: Record<SquadRole, Point> = {
      pursue: pursueAt,
      "flank-left": left,
      "flank-right": right,
      roadblock,
      patrol: pursueAt,
      search: pursueAt,
    };
    for (const role of roleOrder) {
      if (!allow.has(role)) continue;
      const pool = (bids.get(role) ?? []).filter((bid) => !used.has(bid.unit.id));
      pool.sort((a, b) => b.utility - a.utility);
      const best = pool[0];
      if (!best) continue;
      claim(best.unit, role, best.utility, targets[role], reasons[role]);
    }
    for (const unit of input.units) {
      if (used.has(unit.id)) continue;
      claim(unit, "pursue", 0.34, pursueAt, "Extra unit folded into the pursuit.");
    }
  }

  return {
    goal,
    goalScore,
    strategy: STRATEGY[goal],
    orders,
    utilities,
    searchCone: goal === "search" ? input.cone : null,
    losCount: input.units.filter((unit) => unit.sees).length,
  };
}

export function unitSees(
  unit: { x: number; z: number; heading: number },
  player: { x: number; z: number },
  city: CityData,
): boolean {
  const dx = player.x - unit.x;
  const dz = player.z - unit.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 72) return false;
  if (dist > 9) {
    const fwdX = Math.cos(unit.heading);
    const fwdZ = Math.sin(unit.heading);
    const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
    if (dot < Math.cos(Math.PI / 3)) return false;
  }
  return hasLineOfSight(unit.x, unit.z, player.x, player.z, city, 72);
}

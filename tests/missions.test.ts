import { describe, expect, it } from "vitest";
import { ORIGINALITY_BAN, djLine, djPool } from "../src/ai/commentary";
import { choosePedAction } from "../src/ai/pedestrians";
import { dominantStyle, observePlaystyle, type Playstyle } from "../src/ai/playstyle";
import { generateMission, missionWeights, tickMission, type MissionState, type MissionWorld } from "../src/missions/missions";
import { mulberry32 } from "../src/engine/math";
import { buildCity } from "../src/world/city";
import { sampleSky, TIME_PRESETS } from "../src/engine/sky";

const city = buildCity();
const player = { x: 0, z: 78 };

function profile(patch: Partial<Playstyle>): Playstyle {
  return { speed: 0.05, getaway: 0.05, stealth: 0.05, stunt: 0.05, ...patch };
}

function world(patch: Partial<MissionWorld> = {}): MissionWorld {
  return { x: 400, z: 400, y: 0, inVehicle: true, airborne: false, vy: 0, stars: 0, convoyX: 150, convoyZ: -40, ...patch };
}

describe("mission director", () => {
  it("weights contracts toward the dominant playstyle", () => {
    const speedWeights = missionWeights(profile({ speed: 0.95 }));
    expect(speedWeights.courier).toBeGreaterThan(speedWeights.convoy);
    expect(speedWeights.courier + speedWeights.stunt).toBeGreaterThan(speedWeights.getaway + speedWeights.convoy);
    let fast = 0;
    let heat = 0;
    for (let seed = 0; seed < 120; seed += 1) {
      const speedRun = generateMission({ profile: profile({ speed: 0.95 }), rng: mulberry32(seed), player, city });
      const getaway = generateMission({ profile: profile({ getaway: 0.95 }), rng: mulberry32(seed + 400), player, city });
      if (speedRun.kind === "courier" || speedRun.kind === "stunt") fast += 1;
      if (getaway.kind === "convoy" || getaway.kind === "getaway") heat += 1;
    }
    expect(fast).toBeGreaterThan(70);
    expect(heat).toBeGreaterThan(70);
    const weights = missionWeights(profile({ stealth: 0.9 }));
    expect(weights.getaway).toBeGreaterThan(weights.convoy);
    expect(weights.getaway).toBeGreaterThan(weights.stunt);
  });

  it("advances, pays, and fails through pure stage checks", () => {
    let offered = generateMission({ profile: profile({ speed: 1 }), rng: mulberry32(1), player, city });
    for (let seed = 2; offered.kind !== "courier" && seed < 40; seed += 1) {
      offered = generateMission({ profile: profile({ speed: 1 }), rng: mulberry32(seed), player, city });
    }
    expect(offered.kind).toBe("courier");
    expect(offered.status).toBe("offered");
    expect(offered.dialogue.length).toBeGreaterThan(1);
    const accepted = tickMission(offered, 0.2, world(), true);
    expect(accepted.event).toBe("accept");
    expect(accepted.mission.status).toBe("active");
    const stage = accepted.mission.stages[0];
    const moved = tickMission(
      accepted.mission,
      0.2,
      world({ x: stage.x, z: stage.z, inVehicle: !stage.needsVehicle ? false : true }),
      false,
    );
    expect(moved.event === "advance" || moved.event === "success").toBe(true);
    const failed = tickMission(accepted.mission, 500, world(), false);
    expect(failed.event).toBe("fail");
    expect(failed.mission.status).toBe("failed");
  });

  it("requires airtime for stunts and a clean marina for the getaway", () => {
    let stunt: MissionState | null = null;
    let getaway: MissionState | null = null;
    for (let seed = 0; seed < 30 && (!stunt || !getaway); seed += 1) {
      const mission = generateMission({
        profile: profile({ stunt: seed < 15 ? 1 : 0, getaway: seed < 15 ? 0 : 1, stealth: seed < 15 ? 0 : 0.2 }),
        rng: mulberry32(seed + 7),
        player,
        city,
      });
      if (mission.kind === "stunt") stunt = mission;
      if (mission.kind === "getaway") getaway = mission;
    }
    expect(stunt).not.toBeNull();
    const jump = { ...stunt!, status: "active" as const };
    const lip = jump.stages[0];
    const grounded = tickMission(jump, 0.1, world({ x: lip.x, z: lip.z, y: 0.2, airborne: false }), false);
    expect(grounded.event).toBe("none");
    const airborne = tickMission(jump, 0.1, world({ x: lip.x, z: lip.z, y: 3.2, airborne: true, vy: 4 }), false);
    expect(airborne.event).toBe("advance");

    expect(getaway).not.toBeNull();
    const evade = {
      ...getaway!,
      status: "active" as const,
      stage: getaway!.stages.length - 1,
      timeLeft: 80,
    };
    const spot = evade.stages[evade.stage];
    let state: MissionState = evade;
    for (let i = 0; i < 10; i += 1) {
      const ev = tickMission(state, 0.16, world({ x: spot.x, z: spot.z, stars: 2 }), false);
      state = ev.mission;
    }
    expect(state.status).toBe("active");
    for (let i = 0; i < 24; i += 1) {
      const ev = tickMission(state, 0.16, world({ x: spot.x, z: spot.z, stars: 0 }), false);
      state = ev.mission;
    }
    expect(state.status).toBe("success");
    expect(state.rewardCash).toBeGreaterThan(500);
  });

  it("keeps fixer, radio, and contract copy original", () => {
    const blob: string[] = [...djPool()];
    for (let i = 0; i < 6; i += 1) {
      blob.push(djLine({ stars: i, speed: 40, night: i / 5, golden: 0.6, mission: i === 1 ? "Neon Courier Run" : null, index: i }));
    }
    for (let seed = 0; seed < 16; seed += 1) {
      const mission = generateMission({ profile: profile({ speed: seed / 20, stunt: 0.4 }), rng: mulberry32(seed), player, city });
      blob.push(mission.title, mission.reason, ...mission.dialogue, ...mission.stages.map((stage) => stage.label));
    }
    for (const line of blob) expect(line).not.toMatch(ORIGINALITY_BAN);
  });
});

describe("living city utility", () => {
  it("makes pedestrians flee a fast car and ignore a calm street", () => {
    const flee = choosePedAction({ vehicleDist: 4, vehicleSpeed: 16, sirenDist: 80, down: false });
    const calm = choosePedAction({ vehicleDist: 30, vehicleSpeed: 2, sirenDist: 80, down: false });
    expect(flee.action).toBe("flee");
    expect(flee.utility).toBeGreaterThan(calm.utility);
    expect(calm.action).toBe("stroll");
    expect(choosePedAction({ vehicleDist: 20, vehicleSpeed: 0, sirenDist: 8, down: false }).action).toBe("scatter");
  });

  it("learns a speed-demon profile from fast driving", () => {
    let style = { speed: 0.1, getaway: 0.1, stealth: 0.4, stunt: 0.05 };
    for (let i = 0; i < 80; i += 1) {
      style = observePlaystyle(style, { speed: 40, stars: 0, onFoot: false, airborne: false, dt: 1 / 60 });
    }
    expect(dominantStyle(style)).toBe("speed");
  });
});

describe("time of day", () => {
  it("puts the sun overhead at noon, over the ocean at sunset, and down at night", () => {
    const noon = sampleSky(TIME_PRESETS.day);
    const gold = sampleSky(TIME_PRESETS.golden);
    const night = sampleSky(TIME_PRESETS.night);
    expect(noon.sunDir.y).toBeGreaterThan(0.9);
    expect(gold.sunDir.z).toBeGreaterThan(0.7);
    expect(gold.sunDir.y).toBeLessThan(0.55);
    expect(gold.golden).toBeGreaterThan(0.4);
    expect(night.night).toBeGreaterThan(0.75);
    expect(night.sunDir.y).toBeLessThan(0);
  });
});

import { describe, expect, it } from "vitest";
import { planSquad, predictRoadblock, type DirectorUnit } from "../src/ai/tacticalDirector";
import { buildCity } from "../src/world/city";

const city = buildCity();
const player = { x: 0, z: 78, vx: 22, vz: 0, heading: 0 };
const units: DirectorUnit[] = [
  { id: "ahead", x: 36, z: 78, heading: 0, sees: true },
  { id: "left", x: -8, z: 108, heading: 0, sees: true },
  { id: "right", x: -12, z: 40, heading: Math.PI, sees: true },
  { id: "tail", x: -30, z: 78, heading: 0, sees: true },
];

describe("tactical police director", () => {
  it("patrols when the bay is calm", () => {
    const plan = planSquad({
      stars: 0,
      anyLos: false,
      hasLast: false,
      player: { ...player, vx: 0 },
      units,
      city,
      cone: null,
    });
    expect(plan.goal).toBe("patrol");
    expect(plan.orders).toHaveLength(units.length);
    expect(plan.orders.every((order) => order.role === "patrol")).toBe(true);
    expect(plan.utilities.patrol).toBeGreaterThan(plan.utilities.contain);
  });

  it("builds a containment net at high heat with line of sight", () => {
    const plan = planSquad({ stars: 4, anyLos: true, hasLast: true, player, units, city, cone: null });
    expect(plan.goal).toBe("contain");
    const roles = plan.orders.map((order) => order.role);
    expect(roles).toContain("pursue");
    expect(roles).toContain("roadblock");
    expect(roles.filter((role) => role === "roadblock")).toHaveLength(1);
    expect(roles).toContain("flank-left");
    expect(roles).toContain("flank-right");
    expect(new Set(plan.orders.map((order) => order.id)).size).toBe(units.length);
    const block = plan.orders.find((order) => order.role === "roadblock")!;
    expect(block.targetX).toBeGreaterThan(player.x + 12);
    expect(block.reason.toLowerCase()).toContain("velocity");
    for (const order of plan.orders) {
      expect(Number.isFinite(order.utility + order.targetX + order.targetZ)).toBe(true);
      expect(order.utility).toBeGreaterThan(0);
    }
    expect(plan.utilities.contain).toBeGreaterThan(plan.utilities.intercept);
  });

  it("switches to a search cone when line of sight breaks", () => {
    const cone = { x: 10, z: 78, dirX: 1, dirZ: 0, length: 70, angle: 0.9 };
    const blind = units.map((unit) => ({ ...unit, sees: false }));
    const plan = planSquad({ stars: 2, anyLos: false, hasLast: true, player, units: blind, city, cone });
    expect(plan.goal).toBe("search");
    expect(plan.orders.every((order) => order.role === "search")).toBe(true);
    expect(plan.searchCone).toEqual(cone);
    expect(plan.strategy.toLowerCase()).toContain("line of sight");
  });

  it("places the roadblock ahead of the velocity vector", () => {
    const block = predictRoadblock(player, city);
    const dx = block.x - player.x;
    const dz = block.z - player.z;
    const along = dx * player.vx + dz * player.vz;
    expect(along).toBeGreaterThan(0);
    expect(Math.hypot(dx, dz)).toBeGreaterThan(18);
  });
});

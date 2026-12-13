import { describe, expect, it } from "vitest";
import {
  buildCity,
  hasLineOfSight,
  nextWaypoint,
  overlapAmount,
  pointInRect,
  rampLip,
  sampleSurface,
  snapToRoad,
} from "../src/world/city";

const city = buildCity();

describe("solaris bay layout", () => {
  it("keeps solid buildings off the drivable roads", () => {
    expect(city.roads.length).toBeGreaterThan(12);
    expect(city.buildings.filter((b) => b.solid).length).toBeGreaterThan(30);
    for (const building of city.buildings) {
      if (!building.solid) continue;
      for (const road of city.roads) {
        expect(overlapAmount(building, road)).toBe(0);
      }
    }
  });

  it("spawns the player and parked cars in the open", () => {
    const points = [city.playerStart, ...city.spawns];
    for (const point of points) {
      expect(point.z).toBeLessThan(city.waterZ);
      for (const building of city.buildings) {
        if (!building.solid) continue;
        expect(pointInRect(point.x, point.z, building, 0.4)).toBe(false);
      }
    }
  });

  it("plants ramps on roads and gives them a lip above the street", () => {
    for (const ramp of city.ramps) {
      for (let step = 0; step <= 4; step += 1) {
        const x = ramp.x + ramp.dirX * ramp.length * (step / 4);
        const z = ramp.z + ramp.dirZ * ramp.length * (step / 4);
        const onRoad = city.roads.some((road) => pointInRect(x, z, road));
        expect(onRoad).toBe(true);
      }
      const lip = rampLip(ramp);
      const surface = sampleSurface(lip.x - ramp.dirX * 0.2, lip.z - ramp.dirZ * 0.2, city);
      expect(surface.y).toBeGreaterThan(1);
      expect(sampleSurface(0, -120, city).y).toBe(0);
    }
  });

  it("blocks sight through towers and keeps the avenue open", () => {
    const tower = city.buildings.find((b) => b.solid && b.style === "tower")!;
    const cz = (tower.minZ + tower.maxZ) / 2;
    expect(hasLineOfSight(tower.minX - 3, cz, tower.maxX + 3, cz, city, 80)).toBe(false);
    expect(hasLineOfSight(0, 78, 0, 10, city, 120)).toBe(true);
  });

  it("snaps travel onto a road and routes around blocks", () => {
    const snapped = snapToRoad(12, 78, city);
    expect(Math.abs(snapped.z - 78)).toBeLessThan(1);
    expect(Math.abs(snapped.x - 12)).toBeLessThan(1);
    const direct = nextWaypoint({ x: 0, z: 78 }, { x: 0, z: -20 }, city);
    expect(direct.z).toBe(-20);
    const around = nextWaypoint({ x: 0, z: 78 }, { x: 80, z: -80 }, city);
    const clear = !city.buildings.some(
      (b) => b.solid && b.minX < Math.max(0, around.x) && b.maxX > Math.min(0, around.x) && b.minZ < Math.max(78, around.z) && b.maxZ > Math.min(78, around.z) && (around.x !== 80 || around.z !== -80),
    );
    expect(Math.hypot(around.x - 0, around.z - 78)).toBeGreaterThan(5);
    expect(clear || around.x === 80).toBe(true);
    expect(Number.isFinite(around.x + around.z)).toBe(true);
  });
});

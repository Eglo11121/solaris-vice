import { describe, expect, it } from "vitest";
import { addHeat, createWanted, CRIME_HEAT, inSearchCone, makeSearchCone, starsFromHeat, tickBust, tickWanted } from "../src/ai/wanted";

describe("wanted heat and stars", () => {
  it("turns a theft into a star and keeps hysteresis", () => {
    const wanted = createWanted();
    addHeat(wanted, CRIME_HEAT.theft);
    expect(wanted.stars).toBe(1);
    expect(starsFromHeat(1, 5)).toBe(1);
    expect(starsFromHeat(1, 3)).toBe(0);
  });

  it("climbs to five stars and can fall back down", () => {
    expect(starsFromHeat(0, 90)).toBe(5);
    expect(starsFromHeat(5, 50)).toBe(4);
    expect(starsFromHeat(5, 30)).toBe(3);
    expect(starsFromHeat(5, 0)).toBe(0);
  });

  it("opens a search cone only after line of sight breaks", () => {
    const wanted = createWanted();
    addHeat(wanted, 40);
    const watched = tickWanted(wanted, 1 / 60, { x: 4, z: 2, vx: 10, vz: 0, los: true, speeding: false });
    expect(watched).toBeNull();
    expect(wanted.hasLast).toBe(true);
    const hidden = tickWanted(wanted, 1 / 60, { x: 8, z: 2, vx: 10, vz: 0, los: false, speeding: false });
    expect(hidden).not.toBeNull();
    expect(hidden && inSearchCone(12, 2, hidden)).toBe(true);
    expect(hidden && inSearchCone(-30, 40, hidden)).toBe(false);
  });

  it("cools slowly inside the cone and quickly outside it", () => {
    const make = () => {
      const wanted = createWanted();
      wanted.heat = 48;
      wanted.stars = starsFromHeat(0, 48);
      wanted.hasLast = true;
      wanted.lastX = 0;
      wanted.lastZ = 0;
      wanted.lastVx = 12;
      wanted.lastVz = 0;
      return wanted;
    };
    const inside = make();
    const outside = make();
    for (let i = 0; i < 120; i += 1) {
      tickWanted(inside, 1 / 60, { x: 12, z: 0, vx: 8, vz: 0, los: false, speeding: false });
      tickWanted(outside, 1 / 60, { x: -40, z: 30, vx: 8, vz: 0, los: false, speeding: false });
    }
    expect(outside.heat).toBeLessThan(inside.heat - 4);
    expect(makeSearchCone(inside)?.dirX).toBeGreaterThan(0.9);
  });

  it("adds speeding heat only while watched", () => {
    const seen = createWanted();
    const hidden = createWanted();
    addHeat(seen, 10);
    addHeat(hidden, 10);
    for (let i = 0; i < 60; i += 1) {
      tickWanted(seen, 1 / 60, { x: 0, z: 0, vx: 40, vz: 0, los: true, speeding: true });
      tickWanted(hidden, 1 / 60, { x: 0, z: 0, vx: 40, vz: 0, los: false, speeding: true });
    }
    expect(seen.heat).toBeGreaterThan(hidden.heat + 3);
  });

  it("fills the bust meter at five stars with line of sight", () => {
    let bust = 0;
    for (let i = 0; i < 360; i += 1) bust = tickBust(bust, 1 / 60, 5, true);
    expect(bust).toBeGreaterThan(0.4);
    for (let i = 0; i < 240; i += 1) bust = tickBust(bust, 1 / 60, 5, false);
    expect(bust).toBeLessThan(0.4);
  });
});

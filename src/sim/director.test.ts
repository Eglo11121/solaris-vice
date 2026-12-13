import { describe, expect, it } from 'vitest';
import {
  createHelicopter,
  createRoster,
  goalName,
  heatLevel,
  placeRoadblock,
  planGoap,
  predictPlayer,
  scoreTactics,
  stepHelicopter,
  tickDirector,
  updateHeat,
  wantedStars,
} from './director';

const quiet = { collision: false, pedestrian: false, speeding: false, busted: false };

describe('SBA heat', () => {
  it('maps continuous heat onto wanted stars', () => {
    expect(wantedStars(0)).toBe(0);
    expect(wantedStars(0.9)).toBe(0);
    expect(wantedStars(1)).toBe(1);
    expect(wantedStars(3.2)).toBe(3);
    expect(wantedStars(5)).toBe(5);
    expect(heatLevel(4.8)).toBe(4);
  });

  it('raises heat for collisions and pedestrians and clamps at five', () => {
    const hit = updateHeat(0, 0, { ...quiet, collision: true }, true, 0.016);
    expect(hit.heat).toBe(1);
    const ped = updateHeat(4, 0, { ...quiet, pedestrian: true }, true, 0.016);
    expect(ped.heat).toBe(5);
  });

  it('builds heat while speeding past police', () => {
    const next = updateHeat(0, 0, { ...quiet, speeding: true }, true, 0.05);
    expect(next.heat).toBeGreaterThan(0);
    expect(next.hidden).toBe(0);
  });

  it('decays only after the player has stayed hidden', () => {
    const early = updateHeat(2, 2, quiet, false, 0.05);
    expect(early.heat).toBeCloseTo(2, 5);
    const later = updateHeat(2, 8, quiet, false, 1);
    expect(later.heat).toBeLessThan(2);
  });

  it('a bust pins the meter at five stars', () => {
    expect(updateHeat(1, 0, { ...quiet, busted: true }, true, 0.016).heat).toBe(5);
  });
});

describe('GOAP tactical planner', () => {
  it('patrols when the bay is calm', () => {
    const plan = planGoap({ heat: 0, located: true, chasing: false, roadblock: false, helicopter: false });
    expect(plan).toEqual(['patrol']);
    expect(goalName(0)).toMatch(/patrol/i);
  });

  it('pursues at heat 2 without a roadblock or helicopter', () => {
    const plan = planGoap({ heat: 2, located: true, chasing: false, roadblock: false, helicopter: false });
    expect(plan).toEqual(['begin_pursuit']);
    expect(plan).not.toContain('deploy_roadblock');
    expect(plan).not.toContain('call_helicopter');
  });

  it('searches before chasing when the player is not located', () => {
    const plan = planGoap({ heat: 2, located: false, chasing: false, roadblock: false, helicopter: false });
    expect(plan[0]).toBe('search');
    expect(plan).toContain('begin_pursuit');
  });

  it('deploys a roadblock at heat 3 and keeps the helicopter grounded', () => {
    const plan = planGoap({ heat: 3, located: true, chasing: false, roadblock: false, helicopter: false });
    expect(plan).toContain('begin_pursuit');
    expect(plan).toContain('deploy_roadblock');
    expect(plan).not.toContain('call_helicopter');
  });

  it('adds the helicopter on top of the roadblock at heat 5', () => {
    const plan = planGoap({ heat: 5, located: true, chasing: false, roadblock: false, helicopter: false });
    expect(plan).toEqual(['begin_pursuit', 'deploy_roadblock', 'call_helicopter']);
    expect(goalName(5)).toMatch(/air/i);
  });

  it('zeros roadblock utility under heat 3 and helicopter utility under heat 4', () => {
    const low = scoreTactics({
      heat: 2,
      speed: 40,
      distance: 20,
      hidden: 0,
      policeCount: 3,
      roadblock: false,
      helicopter: false,
      located: true,
    });
    expect(low.find((s) => s.action === 'deploy_roadblock')?.score).toBe(0);
    expect(low.find((s) => s.action === 'call_helicopter')?.score).toBe(0);
    const high = scoreTactics({
      heat: 5,
      speed: 42,
      distance: 30,
      hidden: 0,
      policeCount: 4,
      roadblock: false,
      helicopter: false,
      located: true,
    });
    expect(high.find((s) => s.action === 'deploy_roadblock')?.score).toBeGreaterThan(0.2);
    expect(high.find((s) => s.action === 'call_helicopter')?.score).toBeGreaterThan(0.2);
  });
});

describe('prediction, roadblocks, and the helicopter', () => {
  it('projects the player forward along their heading', () => {
    const p = predictPlayer(0, 0, 0, 10, 2);
    expect(p.z).toBeCloseTo(20);
    expect(p.x).toBeCloseTo(0);
  });

  it('places a heat-3 roadblock ahead of the predicted line', () => {
    const block = placeRoadblock(0, 120, -Math.PI / 2, 40, 0);
    const forward = (block.x - 0) * Math.sin(-Math.PI / 2) + (block.z - 120) * Math.cos(-Math.PI / 2);
    expect(forward).toBeGreaterThanOrEqual(22);
  });

  it('ticks a chase that spawns a roadblock and a helicopter at five stars', () => {
    const units = createRoster();
    const out = tickDirector({
      heat: 5,
      hiddenSeconds: 0,
      playerX: 0,
      playerZ: 120,
      playerHeading: -Math.PI / 2,
      playerSpeed: 36,
      units,
      offense: quiet,
      policeNearby: true,
      dt: 0.5,
      time: 1,
      roadblock: null,
      helicopter: false,
    });
    expect(out.stars).toBe(5);
    expect(out.helicopter).toBe(true);
    expect(out.roadblock).not.toBeNull();
    expect(out.plan.join(' ')).toMatch(/roadblock|hold_perimeter/);
    expect(out.inspector.utilities.length).toBeGreaterThan(4);
    expect(out.units.filter((u) => u.active).length).toBe(6);
    const before = out.units[3].x;
    tickDirector({
      heat: out.heat,
      hiddenSeconds: out.hiddenSeconds,
      playerX: -20,
      playerZ: 120,
      playerHeading: -Math.PI / 2,
      playerSpeed: 36,
      units: out.units,
      offense: quiet,
      policeNearby: true,
      dt: 0.5,
      time: 2,
      roadblock: out.roadblock,
      helicopter: true,
    });
    expect(out.units.some((u) => u.role === 'roadblock')).toBe(true);
    expect(out.units[3].x).not.toBe(before);
  });

  it('flies the searchlight ship toward the pursuit and climbs when stood down', () => {
    const heli = createHelicopter(0, 0);
    stepHelicopter(heli, 40, 80, 0, true, 0.05);
    for (let i = 0; i < 40; i++) stepHelicopter(heli, 40, 80, 0, true, 0.05);
    expect(heli.active).toBe(true);
    expect(heli.y).toBeLessThan(40);
    expect(Math.hypot(heli.x - 40, heli.z - 80)).toBeLessThan(Math.hypot(0 - 40, 0 - 80));
    const y = heli.y;
    stepHelicopter(heli, 40, 80, 0, false, 0.05);
    expect(heli.y).toBeGreaterThan(y);
  });
});

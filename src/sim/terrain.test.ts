import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { checkpointTs, createTerrain, densifyTrail, heightAt, pointAlong, sampleTerrain } from './terrain';

describe('terrain height and surface sampling', () => {
  it('densifies every level trail into a continuous path', () => {
    for (const level of LEVELS) {
      const points = densifyTrail(level.trail);
      expect(points.length).toBeGreaterThan(level.trail.length * 3);
      expect(points[0].t).toBe(0);
      expect(points[points.length - 1].t).toBeCloseTo(1, 5);
      for (let i = 1; i < points.length; i++) {
        const step = Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
        expect(step).toBeLessThan(6);
      }
    }
  });

  it('samples trail height near the authored start elevation', () => {
    const level = LEVELS[0];
    const terrain = createTerrain(level);
    const start = level.trail[0];
    const sample = sampleTerrain(terrain, start.x, start.z);
    expect(sample.onTrail).toBe(true);
    expect(sample.height).toBeGreaterThan(start.y - 1.2);
    expect(sample.height).toBeLessThan(start.y + 1.2);
    expect(['dirt', 'wood']).toContain(sample.surface);
  });

  it('raises surrounding alpine terrain above the carved trail', () => {
    const terrain = createTerrain(LEVELS[0]);
    const mid = pointAlong(terrain, 0.35);
    const onTrail = heightAt(terrain, mid.x, mid.z);
    const sideX = mid.x + Math.cos(mid.heading) * 22;
    const sideZ = mid.z - Math.sin(mid.heading) * 22;
    const offTrail = heightAt(terrain, sideX, sideZ);
    expect(offTrail).toBeGreaterThan(onTrail + 0.35);
  });

  it('marks wooden bridge spans and drops a ravine beside them', () => {
    const terrain = createTerrain(LEVELS[0]);
    expect(terrain.bridges.length).toBeGreaterThan(0);
    const bridge = terrain.bridges[0];
    const deck = sampleTerrain(terrain, bridge.x, bridge.z);
    expect(deck.onBridge).toBe(true);
    expect(deck.surface).toBe('wood');
    expect(deck.height).toBeCloseTo(bridge.y, 5);
  });

  it('detects water fords on Storm Creek', () => {
    const terrain = createTerrain(LEVELS[4]);
    expect(terrain.waters.length).toBeGreaterThan(0);
    const water = terrain.waters[0];
    const sample = sampleTerrain(terrain, water.x, water.z);
    expect(sample.inWater).toBe(true);
    expect(sample.surface).toBe('water');
  });

  it('places the requested number of checkpoint parameters', () => {
    for (const level of LEVELS) {
      const ts = checkpointTs(level);
      expect(ts).toHaveLength(level.checkpointCount);
      expect(ts[0]).toBeGreaterThan(0);
      expect(ts[ts.length - 1]).toBeLessThan(1);
    }
  });
});

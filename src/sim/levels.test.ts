import { describe, expect, it } from 'vitest';
import { BIOMES, LEVELS, coinReward, levelById, levelByIndex, starsForTime } from './levels';

describe('level definitions', () => {
  it('ships 10 progressive levels across 4 biomes', () => {
    expect(LEVELS).toHaveLength(10);
    expect(LEVELS.map((l) => l.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(LEVELS.map((l) => l.biome))).toEqual(new Set(['alpine', 'forest', 'canyon', 'snow']));
    expect(LEVELS.slice(0, 3).every((l) => l.biome === 'alpine')).toBe(true);
    expect(LEVELS.slice(3, 5).every((l) => l.biome === 'forest')).toBe(true);
    expect(LEVELS.slice(5, 8).every((l) => l.biome === 'canyon')).toBe(true);
    expect(LEVELS.slice(8, 10).every((l) => l.biome === 'snow')).toBe(true);
  });

  it('gives every level a named trail, checkpoints, par time, and sky', () => {
    for (const level of LEVELS) {
      expect(level.name.length).toBeGreaterThan(3);
      expect(level.trail.length).toBeGreaterThanOrEqual(8);
      expect(level.checkpointCount).toBeGreaterThanOrEqual(3);
      expect(level.checkpointCount).toBeLessThanOrEqual(5);
      expect(level.parTime).toBeGreaterThan(40);
      expect(level.coinCount).toBeGreaterThan(8);
      expect(BIOMES[level.biome].name.length).toBeGreaterThan(3);
      expect(levelById(level.id).id).toBe(level.id);
      expect(levelByIndex(level.index).id).toBe(level.id);
    }
  });

  it('includes signature surfaces for mud, bridges, canyon rock, and snow', () => {
    expect(LEVELS[3].trail.some((p) => p.surface === 'mud')).toBe(true);
    expect(LEVELS[0].trail.some((p) => p.surface === 'wood')).toBe(true);
    expect(LEVELS[4].trail.some((p) => p.surface === 'water')).toBe(true);
    expect(LEVELS[6].trail.some((p) => p.surface === 'rock')).toBe(true);
    expect(LEVELS[8].trail.some((p) => p.surface === 'snow' || p.surface === 'ice')).toBe(true);
    expect(LEVELS[9].trail.some((p) => p.surface === 'mud')).toBe(true);
    expect(LEVELS[9].trail.some((p) => p.surface === 'wood')).toBe(true);
  });

  it('awards 1-3 stars from par time and pays coins', () => {
    const level = LEVELS[0];
    expect(starsForTime(level, level.parTime - 1)).toBe(3);
    expect(starsForTime(level, level.parTime * 1.1)).toBe(2);
    expect(starsForTime(level, level.parTime * 1.5)).toBe(1);
    expect(coinReward(level, 3, 10)).toBeGreaterThan(coinReward(level, 1, 0));
  });
});

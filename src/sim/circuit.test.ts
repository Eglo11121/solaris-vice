import { describe, expect, it } from 'vitest';
import {
  CIRCUIT,
  createLapState,
  formatLap,
  isInInfield,
  isOnTrack,
  sampleCircuit,
  startPose,
  tickLap,
} from './circuit';
import { isOnRoad, surfaceDrag } from './world';
import { collectCoins, createChallenge, createCoins, rankForXp, startChallenge, tickChallenge } from './challenges';

describe('grand prix oval', () => {
  it('closes the centerline and keeps the start pose on asphalt', () => {
    const a = sampleCircuit(0);
    const b = sampleCircuit(1);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.05);
    const start = startPose();
    expect(isOnTrack(start.x, start.z)).toBe(true);
    expect(isOnRoad(start.x, start.z)).toBe(true);
    expect(isInInfield(0, 0)).toBe(true);
    expect(surfaceDrag(start.x, start.z)).toBe(1);
    expect(CIRCUIT.halfWidth).toBeGreaterThan(8);
  });

  it('counts a forward lap after crossing the start line', () => {
    const state = createLapState();
    const start = startPose();
    tickLap(state, start.x, start.z, 0, start.heading);
    for (let i = 1; i <= 90; i++) {
      const pose = sampleCircuit(CIRCUIT.startT + i / 40);
      tickLap(state, pose.x, pose.z, i * 400, pose.heading);
    }
    expect(state.lap).toBeGreaterThanOrEqual(1);
    expect(state.bestMs).toBeGreaterThan(0);
    expect(formatLap(state.bestMs)).toMatch(/^\d:\d\d\.\d\d\d$/);
  });
});

describe('circuit missions and progression', () => {
  it('advances checkpoint gates and pays a driver rank from XP', () => {
    const challenge = startChallenge(createChallenge('checkpoint', 3));
    expect(challenge.gates.length).toBe(8);
    const first = challenge.gates[0];
    tickChallenge(challenge, { x: first.x, z: first.z, speed: 30, drift: 0, heat: 0, stuntScore: 0, escaped: false }, 0.05);
    expect(challenge.nextGate).toBe(1);
    expect(rankForXp(0).rank).toBe('Rookie');
    expect(rankForXp(400).rank).toBe('Street Racer');
    expect(rankForXp(2800).rank).toBe('Vice Legend');
  });

  it('collects coins on the racing line without inventing extras', () => {
    const coins = createCoins(2);
    expect(coins.length).toBeGreaterThan(20);
    const hit = collectCoins(coins, coins[0].x, coins[0].z);
    expect(hit.picked.length).toBe(1);
    expect(hit.coins[0].taken).toBe(true);
  });
});

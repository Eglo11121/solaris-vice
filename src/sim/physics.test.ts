import { describe, expect, it } from 'vitest';
import { buildLoft, profile } from './loft';
import {
  PLAYER_TUNING,
  createVehicle,
  resolveCircleAabb,
  resolveCirclePair,
  stepVehicle,
} from './physics';

function hold(input: Parameters<typeof stepVehicle>[1], seconds: number, body = createVehicle()) {
  const frames = Math.round(seconds / 0.05);
  let last = { driftScore: 0, boosting: false };
  for (let i = 0; i < frames; i++) last = stepVehicle(body, input, PLAYER_TUNING, 0.05);
  return { body, last };
}

describe('vehicle physics', () => {
  it('accelerates under throttle and stays under the top speed', () => {
    const { body } = hold({ throttle: 1, steer: 0, brake: false, handbrake: false, nitro: false }, 8);
    expect(body.speed).toBeGreaterThan(40);
    expect(body.speed).toBeLessThanOrEqual(PLAYER_TUNING.maxSpeed + 0.001);
  });

  it('brakes a fast car to a stop', () => {
    const body = createVehicle();
    body.speed = 40;
    hold({ throttle: 0, steer: 0, brake: true, handbrake: false, nitro: false }, 2, body);
    expect(body.speed).toBe(0);
  });

  it('nitro raises the speed cap and spends fuel', () => {
    const plain = hold({ throttle: 1, steer: 0, brake: false, handbrake: false, nitro: false }, 1.5);
    const boosted = createVehicle();
    const { body, last } = hold({ throttle: 1, steer: 0, brake: false, handbrake: false, nitro: true }, 1.5, boosted);
    expect(last.boosting).toBe(true);
    expect(body.speed).toBeGreaterThan(plain.body.speed);
    expect(body.speed).toBeLessThanOrEqual(PLAYER_TUNING.nitroMax + 0.001);
    expect(body.nitro).toBeLessThan(0.8);
  });

  it('refuses nitro when the tank is empty', () => {
    const body = createVehicle();
    body.nitro = 0;
    body.speed = 30;
    const result = stepVehicle(body, { throttle: 1, steer: 0, brake: false, handbrake: false, nitro: true }, PLAYER_TUNING, 0.05);
    expect(result.boosting).toBe(false);
  });

  it('steers the nose to the right while rolling into the turn', () => {
    const { body } = hold({ throttle: 1, steer: 1, brake: false, handbrake: false, nitro: false }, 1.5);
    expect(body.heading).toBeLessThan(-0.2);
    expect(body.roll).toBeGreaterThan(0);
  });

  it('steers the nose to the left when steer is negative', () => {
    const { body } = hold({ throttle: 1, steer: -1, brake: false, handbrake: false, nitro: false }, 1.5);
    expect(body.heading).toBeGreaterThan(0.2);
    expect(body.x).toBeGreaterThan(0.4);
  });

  it('does not yaw when the car is stopped', () => {
    const { body } = hold({ throttle: 0, steer: 1, brake: false, handbrake: false, nitro: false }, 1);
    expect(Math.abs(body.heading)).toBeLessThan(0.001);
  });

  it('builds drift score on the handbrake at speed', () => {
    const body = createVehicle();
    body.speed = 32;
    let score = 0;
    for (let i = 0; i < 30; i++) {
      score += stepVehicle(body, { throttle: 1, steer: 1, brake: false, handbrake: true, nitro: false }, PLAYER_TUNING, 0.05).driftScore;
    }
    expect(body.drift).toBeGreaterThan(0.45);
    expect(score).toBeGreaterThan(5);
  });

  it('dives the nose under braking', () => {
    const body = createVehicle();
    body.speed = 30;
    stepVehicle(body, { throttle: 0, steer: 0, brake: true, handbrake: false, nitro: false }, PLAYER_TUNING, 0.05);
    expect(body.pitch).toBeGreaterThan(0);
  });

  it('pushes a circle out of a building and sheds speed on a hard hit', () => {
    const hit = resolveCircleAabb(0, 5, 1.2, 28, Math.PI, { minX: -4, maxX: 4, minZ: -4, maxZ: 4 });
    expect(hit.z).toBeGreaterThanOrEqual(4);
    expect(hit.speed).toBeLessThan(28);
    expect(hit.impact).toBeGreaterThan(0.2);
  });

  it('separates overlapping vehicles', () => {
    const hit = resolveCirclePair(0, 0, 1.3, 25, 0, 0, 1.5, 1.3);
    expect(hit.overlap).toBeGreaterThan(0);
    expect(Math.hypot(hit.x - 0, hit.z - 1.5)).toBeGreaterThanOrEqual(2.5);
    expect(hit.impact).toBeGreaterThan(0);
  });
});

describe('sculpted hull loft', () => {
  it('points the widest normal outward', () => {
    const mesh = buildLoft([
      { z: 2, ring: profile(0.3, 0.6, 0.5, 0.5, 0.3, 0.6, 0.7) },
      { z: 0, ring: profile(0.22, 0.98, 0.95, 0.7, 0.6, 1.05, 1.16) },
      { z: -2, ring: profile(0.32, 0.86, 0.8, 0.66, 0.4, 0.75, 0.8) },
    ]);
    let maxX = -Infinity;
    let normalX = 0;
    const stride = mesh.positions.length / 3 / 3;
    const mid = stride;
    for (let i = mid; i < mid + stride; i++) {
      if (mesh.positions[i * 3] > maxX) {
        maxX = mesh.positions[i * 3];
        normalX = mesh.normals[i * 3];
      }
    }
    expect(maxX).toBeGreaterThan(0.5);
    expect(normalX).toBeGreaterThan(0.2);
  });
});

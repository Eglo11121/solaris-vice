import { describe, expect, it } from 'vitest';
import { createTerrain } from './terrain';
import { LEVELS } from './levels';
import { VEHICLES, vehicleById } from './vehicles';
import { addBoost, createVehicleState, stepVehicle } from './physics';

const idle = { throttle: 0, brake: 0, steer: 0, boost: false, fourWd: false };

describe('vehicle physics', () => {
  it('defines five distinct offroad vehicles with the starter unlocked', () => {
    expect(VEHICLES).toHaveLength(5);
    expect(VEHICLES[0].id).toBe('trail-wrangler');
    expect(VEHICLES[0].unlockCost).toBe(0);
    expect(vehicleById('rock-crawler').wheelCount).toBe(6);
    expect(vehicleById('summit-monster').wheelRadius).toBeGreaterThan(vehicleById('trail-wrangler').wheelRadius);
    expect(vehicleById('baja-trophy').maxSpeed).toBeGreaterThan(vehicleById('highland-defender').maxSpeed);
    expect(vehicleById('highland-defender').mud).toBeGreaterThan(vehicleById('baja-trophy').mud);
  });

  it('accelerates forward on dirt and samples all wheel contacts', () => {
    const spec = VEHICLES[0];
    const terrain = createTerrain(LEVELS[0]);
    const start = LEVELS[0].trail[0];
    let state = createVehicleState(start.x, start.y, start.z, 0.4, spec);
    for (let i = 0; i < 45; i++) {
      state = stepVehicle(state, { ...idle, throttle: 1 }, spec, terrain, 1 / 30);
    }
    expect(state.wheels).toHaveLength(4);
    expect(state.speed).toBeGreaterThan(4);
    expect(state.z).toBeGreaterThan(start.z - 1);
    expect(Number.isFinite(state.y)).toBe(true);
    expect(Number.isFinite(state.pitch)).toBe(true);
    expect(Number.isFinite(state.roll)).toBe(true);
  });

  it('uses six wheel contacts for the rock crawler', () => {
    const spec = vehicleById('rock-crawler');
    const terrain = createTerrain(LEVELS[6]);
    const start = LEVELS[6].trail[0];
    let state = createVehicleState(start.x, start.y, start.z, 0.2, spec);
    state = stepVehicle(state, { ...idle, throttle: 1, fourWd: true }, spec, terrain, 1 / 30);
    expect(state.wheels).toHaveLength(6);
  });

  it('makes 4WD faster through mud than 2WD', () => {
    const spec = VEHICLES[0];
    const terrain = createTerrain(LEVELS[3]);
    const mud = LEVELS[3].trail.find((p) => p.surface === 'mud')!;
    const drive = (fourWd: boolean) => {
      let state = createVehicleState(mud.x, mud.y, mud.z, 0.3, spec);
      for (let i = 0; i < 50; i++) {
        state = stepVehicle(state, { throttle: 1, brake: 0, steer: 0, boost: false, fourWd }, spec, terrain, 1 / 30);
      }
      return state.speed;
    };
    expect(drive(true)).toBeGreaterThan(drive(false));
  });

  it('yaws left when steer is negative and right when steer is positive', () => {
    const spec = VEHICLES[0];
    const terrain = createTerrain(LEVELS[0]);
    const start = LEVELS[0].trail[0];
    const drive = (steer: number) => {
      let state = createVehicleState(start.x, start.y, start.z, 0, spec);
      for (let i = 0; i < 40; i++) {
        state = stepVehicle(state, { throttle: 1, brake: 0, steer, boost: false, fourWd: false }, spec, terrain, 1 / 30);
      }
      return state;
    };
    const left = drive(-1);
    const right = drive(1);
    expect(left.heading).toBeGreaterThan(0.04);
    expect(right.heading).toBeLessThan(-0.04);
    expect(left.x).toBeGreaterThan(right.x);
  });

  it('consumes boost while boosting and recharges afterward', () => {
    const spec = VEHICLES[0];
    const terrain = createTerrain(LEVELS[0]);
    const start = LEVELS[0].trail[0];
    let state = createVehicleState(start.x, start.y, start.z, 0.4, spec);
    state = stepVehicle(state, { throttle: 1, brake: 0, steer: 0, boost: true, fourWd: false }, spec, terrain, 0.2);
    expect(state.boost).toBeLessThan(1);
    const drained = state.boost;
    for (let i = 0; i < 20; i++) {
      state = stepVehicle(state, idle, spec, terrain, 1 / 30);
    }
    expect(state.boost).toBeGreaterThan(drained);
    state = addBoost(state, 0.5);
    expect(state.boost).toBeLessThanOrEqual(1);
  });
});

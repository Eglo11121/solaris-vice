import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createTerrain } from '../sim/terrain';
import { LEVELS } from '../sim/levels';
import { createVehicleState, stepVehicle } from '../sim/physics';
import { VEHICLES } from '../sim/vehicles';
import { ChaseCamera, chaseRig, vehicleForward } from './camera';

const idle = { throttle: 0, brake: 0, steer: 0, boost: false, fourWd: false };

function project(camera: PerspectiveCamera, x: number, y: number, z: number): Vector3 {
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return new Vector3(x, y, z).project(camera);
}

function driveFromChaseView(steer: number, steps = 36) {
  const spec = VEHICLES[0];
  const terrain = createTerrain(LEVELS[0]);
  const start = LEVELS[0].trail[0];
  let state = createVehicleState(start.x, start.y, start.z, 0, spec);
  for (let i = 0; i < 18; i++) {
    state = stepVehicle(state, { ...idle, throttle: 1 }, spec, terrain, 1 / 30);
  }
  const camera = new PerspectiveCamera(58, 16 / 9, 0.1, 1200);
  const chase = new ChaseCamera(camera);
  chase.snapBehind(state, spec);
  for (let i = 0; i < steps; i++) {
    state = stepVehicle(state, { ...idle, throttle: 1, steer }, spec, terrain, 1 / 30);
  }
  return { state, view: project(camera, state.x, state.y, state.z) };
}

describe('chase camera and steering', () => {
  it('places the chase camera behind the truck and keeps the body in the lower-center of the view', () => {
    const spec = VEHICLES[0];
    const start = LEVELS[0].trail[0];
    const state = createVehicleState(start.x, start.y, start.z, 0.4, spec);
    const camera = new PerspectiveCamera(58, 16 / 9, 0.1, 1200);
    const chase = new ChaseCamera(camera);
    chase.snapBehind(state, spec);

    const fwd = vehicleForward(state.heading);
    const behind = (camera.position.x - state.x) * fwd.x + (camera.position.z - state.z) * fwd.z;
    expect(behind).toBeLessThan(-4);

    const body = project(camera, state.x, state.y + 0.4, state.z);
    expect(body.z).toBeGreaterThan(-1);
    expect(body.z).toBeLessThan(1);
    expect(Math.abs(body.x)).toBeLessThan(0.2);
    expect(body.y).toBeLessThan(0.2);
    expect(body.y).toBeGreaterThan(-0.72);

    const wheel = project(camera, state.x, state.y - spec.rideHeight, state.z - 1.1);
    expect(wheel.y).toBeGreaterThan(-0.95);
  });

  it('keeps hood and far cameras looking forward along the trail', () => {
    const spec = VEHICLES[0];
    const state = createVehicleState(0, 0, 0, 0, spec);
    const camera = new PerspectiveCamera(58, 16 / 9, 0.1, 1200);
    const chase = new ChaseCamera(camera);
    const fwd = vehicleForward(state.heading);

    chase.mode = 'hood';
    chase.snapBehind(state, spec);
    const hoodLook = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    expect(hoodLook.x * fwd.x + hoodLook.z * fwd.z).toBeGreaterThan(0.7);

    chase.mode = 'far';
    chase.snapBehind(state, spec);
    const farBehind = (camera.position.x - state.x) * fwd.x + (camera.position.z - state.z) * fwd.z;
    expect(farBehind).toBeLessThan(-10);
    const farBody = project(camera, state.x, state.y, state.z);
    expect(farBody.z).toBeGreaterThan(-1);
    expect(farBody.z).toBeLessThan(1);
  });

  it('uses a compact chase rig on wide mobile aspects', () => {
    const spec = VEHICLES[0];
    const desktop = chaseRig('chase', spec, 16 / 9);
    const mobile = chaseRig('chase', spec, 800 / 360);
    expect(mobile.back).toBeGreaterThanOrEqual(desktop.back);
    expect(mobile.lookAhead).toBeLessThanOrEqual(desktop.lookAhead);
  });

  it('moves the truck left of the chase camera forward view when driving forward and steering left', () => {
    const { view } = driveFromChaseView(-1);
    expect(view.x).toBeLessThan(-0.01);
  });

  it('moves the truck right of the chase camera forward view when driving forward and steering right', () => {
    const { view } = driveFromChaseView(1);
    expect(view.x).toBeGreaterThan(0.01);
  });
});

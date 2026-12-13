import { describe, expect, it } from "vitest";
import { CLASSES, stepFoot, stepVehicle, stepVertical, type Body2D } from "../src/entities/motion";

function body(patch: Partial<Body2D> = {}): Body2D {
  return { x: 0, z: 0, heading: 0, vx: 0, vz: 0, nitro: 1, skid: 0, ...patch };
}

const still = { throttle: 0, steer: 0, handbrake: false, nitro: false };

describe("vehicle simulation", () => {
  it("accelerates along its heading and stays finite", () => {
    const car = body();
    for (let i = 0; i < 90; i += 1) {
      stepVehicle(car, { ...still, throttle: 1 }, CLASSES.coupe, 1 / 60);
    }
    expect(car.vx).toBeGreaterThan(18);
    expect(Math.abs(car.vz)).toBeLessThan(1);
    expect(Number.isFinite(car.x + car.z + car.vx)).toBe(true);
  });

  it("does not exceed the boosted top speed", () => {
    const car = body();
    for (let i = 0; i < 100; i += 1) {
      stepVehicle(car, { ...still, throttle: 1, nitro: true }, CLASSES.coupe, 1 / 60);
    }
    const speed = Math.hypot(car.vx, car.vz);
    expect(speed).toBeLessThan(CLASSES.coupe.maxSpeed * 1.22 + 0.5);
    expect(speed).toBeGreaterThan(CLASSES.coupe.maxSpeed);
  });

  it("nitro outruns a stock launch", () => {
    const plain = body();
    const boosted = body();
    for (let i = 0; i < 70; i += 1) {
      stepVehicle(plain, { ...still, throttle: 1 }, CLASSES.coupe, 1 / 60);
      stepVehicle(boosted, { ...still, throttle: 1, nitro: true }, CLASSES.coupe, 1 / 60);
    }
    expect(Math.hypot(boosted.vx, boosted.vz)).toBeGreaterThan(Math.hypot(plain.vx, plain.vz) + 4);
    expect(boosted.nitro).toBeLessThan(plain.nitro);
  });

  it("keeps lateral speed while the handbrake is held", () => {
    const gripped = body({ vz: 14 });
    const sliding = body({ vz: 14 });
    for (let i = 0; i < 40; i += 1) {
      stepVehicle(gripped, still, CLASSES.coupe, 1 / 60);
      stepVehicle(sliding, { ...still, handbrake: true }, CLASSES.coupe, 1 / 60);
    }
    expect(Math.abs(gripped.vz)).toBeLessThan(1);
    expect(Math.abs(sliding.vz)).toBeGreaterThan(6);
    expect(sliding.skid).toBeGreaterThan(0.4);
  });

  it("yaws when steered at speed", () => {
    const car = body({ vx: 16 });
    for (let i = 0; i < 30; i += 1) {
      stepVehicle(car, { ...still, throttle: 1, steer: 1 }, CLASSES.muscle, 1 / 60);
    }
    expect(car.heading).toBeGreaterThan(0.3);
    expect(Number.isFinite(car.heading)).toBe(true);
  });

  it("survives hostile input without NaN", () => {
    const car = body({ nitro: 1, vx: 4, vz: -3 });
    for (let i = 0; i < 200; i += 1) {
      stepVehicle(
        car,
        { throttle: i % 5 === 0 ? -1 : 1, steer: i % 2 === 0 ? 1 : -1, handbrake: i % 7 === 0, nitro: i % 3 === 0 },
        CLASSES.buggy,
        1 / 30,
      );
    }
    expect(Number.isFinite(car.x + car.z + car.vx + car.vz + car.heading)).toBe(true);
  });
});

describe("on-foot and vertical motion", () => {
  it("moves relative to the camera yaw", () => {
    const ped = { x: 0, z: 0, heading: 0, vx: 0, vz: 0 };
    for (let i = 0; i < 60; i += 1) stepFoot(ped, Math.PI / 2, { forward: 1, strafe: 0, sprint: false }, 1 / 60);
    expect(ped.z).toBeGreaterThan(4);
    expect(Math.abs(ped.x)).toBeLessThan(0.5);
  });

  it("applies gravity after a launch", () => {
    const bodyV = { y: 0, vy: 0, airborne: false };
    stepVertical(bodyV, 1 / 60, 0, 8);
    expect(bodyV.y).toBeGreaterThan(0);
    expect(bodyV.airborne).toBe(true);
    for (let i = 0; i < 120; i += 1) stepVertical(bodyV, 1 / 60, 0, 0);
    expect(bodyV.y).toBe(0);
    expect(bodyV.airborne).toBe(false);
  });
});

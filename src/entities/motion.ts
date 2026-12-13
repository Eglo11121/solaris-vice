import { clamp, wrapAngle } from "../engine/math";

export type ClassId = "coupe" | "muscle" | "buggy" | "interceptor" | "hauler";

export interface VehicleTuning {
  id: ClassId;
  name: string;
  maxSpeed: number;
  accel: number;
  brake: number;
  /** Lateral-velocity decay per second while tracking. */
  grip: number;
  /** Lateral-velocity decay per second while the handbrake is held. */
  driftGrip: number;
  steerRate: number;
  drag: number;
  nitroAccel: number;
  radius: number;
  length: number;
  width: number;
  height: number;
  color: number;
  accent: number;
}

export const CLASSES: Record<ClassId, VehicleTuning> = {
  coupe: {
    id: "coupe",
    name: "Neon Sports Coupe",
    maxSpeed: 48,
    accel: 26,
    brake: 38,
    grip: 7.2,
    driftGrip: 0.85,
    steerRate: 2.35,
    drag: 0.42,
    nitroAccel: 24,
    radius: 2.15,
    length: 4.55,
    width: 1.92,
    height: 1.02,
    color: 0xff2bd6,
    accent: 0x3df0ff,
  },
  muscle: {
    id: "muscle",
    name: "Muscle Cruiser",
    maxSpeed: 42,
    accel: 32,
    brake: 30,
    grip: 4.4,
    driftGrip: 0.45,
    steerRate: 1.85,
    drag: 0.38,
    nitroAccel: 20,
    radius: 2.4,
    length: 5.05,
    width: 2.02,
    height: 1.22,
    color: 0xff4d1a,
    accent: 0xffc14d,
  },
  buggy: {
    id: "buggy",
    name: "Coastal Drift Buggy",
    maxSpeed: 36,
    accel: 22,
    brake: 28,
    grip: 5.6,
    driftGrip: 1.15,
    steerRate: 2.5,
    drag: 0.48,
    nitroAccel: 18,
    radius: 2.05,
    length: 3.7,
    width: 1.85,
    height: 1.38,
    color: 0xffd23f,
    accent: 0x16323a,
  },
  interceptor: {
    id: "interceptor",
    name: "SBA Interceptor",
    maxSpeed: 46,
    accel: 28,
    brake: 36,
    grip: 6.6,
    driftGrip: 0.7,
    steerRate: 2.2,
    drag: 0.4,
    nitroAccel: 22,
    radius: 2.3,
    length: 4.85,
    width: 2.0,
    height: 1.32,
    color: 0xf2f6ff,
    accent: 0x2f6bff,
  },
  hauler: {
    id: "hauler",
    name: "Bay Armored Hauler",
    maxSpeed: 22,
    accel: 12,
    brake: 20,
    grip: 6,
    driftGrip: 1.4,
    steerRate: 1.4,
    drag: 0.5,
    nitroAccel: 8,
    radius: 2.7,
    length: 6.2,
    width: 2.35,
    height: 2.4,
    color: 0xb9a48a,
    accent: 0xffb703,
  },
};

export interface DriveInput {
  throttle: number;
  steer: number;
  handbrake: boolean;
  nitro: boolean;
}

export interface Body2D {
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  nitro: number;
  skid: number;
}

/**
 * Arcade drift step. Forward and lateral speeds live in the vehicle frame so a
 * handbrake keeps a slide while the nose yaws. `surfaceGrip` scales lateral decay
 * (sand is lower; the buggy raises it back up at the call site).
 */
export function stepVehicle(
  v: Body2D,
  input: DriveInput,
  tune: VehicleTuning,
  dt: number,
  surfaceGrip = 1,
): void {
  const h = clamp(dt, 0, 0.05);
  const fx = Math.cos(v.heading);
  const fz = Math.sin(v.heading);
  const rx = -fz;
  const rz = fx;
  let speedF = v.vx * fx + v.vz * fz;
  let speedR = v.vx * rx + v.vz * rz;

  const boosting = input.nitro && v.nitro > 0.04 && input.throttle > 0.2;
  if (boosting) {
    speedF += tune.nitroAccel * h;
    v.nitro = Math.max(0, v.nitro - h * 0.33);
  } else {
    v.nitro = Math.min(1, v.nitro + h * 0.14);
  }

  if (input.throttle >= 0) speedF += tune.accel * input.throttle * h;
  else speedF += tune.brake * input.throttle * h;

  speedF *= Math.exp(-tune.drag * h);
  if (input.handbrake) speedF *= Math.exp(-0.85 * h);
  const max = tune.maxSpeed * (boosting ? 1.22 : 1);
  speedF = clamp(speedF, -Math.min(12, tune.maxSpeed * 0.3), max);

  const gripRate = (input.handbrake ? tune.driftGrip : tune.grip) * clamp(surfaceGrip, 0.25, 1.4);
  speedR *= Math.exp(-gripRate * h);

  const steerFactor = clamp(Math.abs(speedF) / 10, 0.2, 1);
  const dir = speedF < -0.4 ? -1 : 1;
  v.heading = wrapAngle(v.heading + input.steer * tune.steerRate * steerFactor * dir * h);

  const fx2 = Math.cos(v.heading);
  const fz2 = Math.sin(v.heading);
  v.vx = fx2 * speedF + -fz2 * speedR;
  v.vz = fz2 * speedF + fx2 * speedR;
  v.x += v.vx * h;
  v.z += v.vz * h;
  v.skid = clamp(Math.abs(speedR) / 10, 0, 1);
}

export function driveToward(
  v: Body2D,
  tune: VehicleTuning,
  targetX: number,
  targetZ: number,
  dt: number,
  opts: { maxSpeed: number; urgency: number; surfaceGrip?: number },
): void {
  const dx = targetX - v.x;
  const dz = targetZ - v.z;
  const desired = Math.atan2(dz, dx);
  const diff = wrapAngle(desired - v.heading);
  const steer = clamp(diff / 0.5, -1, 1);
  const dist = Math.hypot(dx, dz);
  const speed = Math.hypot(v.vx, v.vz);
  let throttle = dist > 3.5 ? 1 : 0;
  if (Math.abs(diff) > 1.15) throttle = 0.15;
  if (dist < 8 && speed > opts.maxSpeed * 0.75) throttle = 0.25;
  const handbrake = Math.abs(diff) > 1.25 && speed > 9;
  const nitro = opts.urgency > 0.8 && dist > 22 && Math.abs(diff) < 0.45 && v.nitro > 0.2;
  stepVehicle(
    v,
    { throttle, steer, handbrake, nitro },
    { ...tune, maxSpeed: Math.min(tune.maxSpeed, opts.maxSpeed) },
    dt,
    opts.surfaceGrip ?? 1,
  );
}

export interface FootBody {
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
}

export function stepFoot(
  p: FootBody,
  cameraYaw: number,
  input: { forward: number; strafe: number; sprint: boolean },
  dt: number,
): void {
  const h = clamp(dt, 0, 0.05);
  const fx = Math.cos(cameraYaw);
  const fz = Math.sin(cameraYaw);
  const rx = -fz;
  const rz = fx;
  let dx = fx * input.forward + rx * input.strafe;
  let dz = fz * input.forward + rz * input.strafe;
  const mag = Math.hypot(dx, dz);
  if (mag > 1e-5) {
    dx /= mag;
    dz /= mag;
    p.heading = Math.atan2(dz, dx);
  } else {
    dx = 0;
    dz = 0;
  }
  const speed = input.sprint ? 9.4 : 5.3;
  p.vx = dx * speed;
  p.vz = dz * speed;
  p.x += p.vx * h;
  p.z += p.vz * h;
}

export interface Vertical {
  y: number;
  vy: number;
  airborne: boolean;
}

export function stepVertical(v: Vertical, dt: number, groundY: number, launchVy: number): void {
  const h = clamp(dt, 0, 0.05);
  if (launchVy > 0) {
    v.vy = Math.max(v.vy, launchVy);
    v.y = Math.max(v.y, groundY + 0.15);
  }
  if (v.y > groundY + 0.04 || v.vy > 0.05) {
    v.vy -= 27 * h;
    v.y += v.vy * h;
    if (v.y <= groundY) {
      v.y = groundY;
      v.vy = 0;
      v.airborne = false;
    } else {
      v.airborne = true;
    }
  } else {
    v.y = groundY;
    v.vy = 0;
    v.airborne = false;
  }
}

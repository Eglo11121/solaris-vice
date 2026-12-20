import { clamp, clampDt, wrapAngle } from './math';

export interface VehicleBody {
  x: number;
  z: number;
  heading: number;
  speed: number;
  steer: number;
  nitro: number;
  boosting: boolean;
  drift: number;
  roll: number;
  pitch: number;
  yawRate: number;
}

export interface VehicleInput {
  throttle: number;
  steer: number;
  brake: boolean;
  handbrake: boolean;
  nitro: boolean;
}

export interface VehicleTuning {
  maxSpeed: number;
  reverseMax: number;
  accel: number;
  brake: number;
  drag: number;
  nitroAccel: number;
  nitroMax: number;
  nitroBurn: number;
  nitroRegen: number;
  yawRate: number;
  rollGain: number;
}

export const PLAYER_TUNING: VehicleTuning = {
  maxSpeed: 54,
  reverseMax: 14,
  accel: 24,
  brake: 40,
  drag: 0.38,
  nitroAccel: 34,
  nitroMax: 74,
  nitroBurn: 0.34,
  nitroRegen: 0.16,
  yawRate: 1.22,
  rollGain: 0.22,
};

export interface StepResult {
  driftScore: number;
  boosting: boolean;
}

export function createVehicle(x = 0, z = 0, heading = 0): VehicleBody {
  return {
    x,
    z,
    heading,
    speed: 0,
    steer: 0,
    nitro: 1,
    boosting: false,
    drift: 0,
    roll: 0,
    pitch: 0,
    yawRate: 0,
  };
}

/**
 * Arcade step. `dragScale` > 1 bleeds speed on sand, sidewalks, and water.
 * Drift score is points-per-step, already scaled by dt.
 */
export function stepVehicle(
  body: VehicleBody,
  input: VehicleInput,
  tuning: VehicleTuning,
  dtIn: number,
  dragScale = 1,
): StepResult {
  const dt = clampDt(dtIn);
  const wantsNitro = input.nitro && input.throttle > 0.2 && body.nitro > 0.02 && body.speed > 7;
  body.boosting = wantsNitro;
  if (wantsNitro) body.nitro = Math.max(0, body.nitro - tuning.nitroBurn * dt);
  else body.nitro = Math.min(1, body.nitro + tuning.nitroRegen * dt);

  const maxSpeed = wantsNitro ? tuning.nitroMax : tuning.maxSpeed;
  let drive = 0;
  if (input.brake) {
    const sign = Math.sign(body.speed) || 1;
    const next = body.speed - sign * tuning.brake * dt;
    body.speed = Math.sign(next) !== sign ? 0 : next;
  } else if (input.throttle > 0) {
    drive = tuning.accel * input.throttle + (wantsNitro ? tuning.nitroAccel : 0);
    body.speed += drive * dt;
  } else if (input.throttle < 0) {
    if (body.speed > 1.5) {
      body.speed = Math.max(0, body.speed - tuning.brake * 0.75 * dt);
    } else {
      drive = input.throttle * tuning.accel * 0.55;
      body.speed += drive * dt;
    }
  }

  body.speed -= body.speed * tuning.drag * dt;
  if (dragScale > 1) {
    const bleed = Math.min(Math.abs(body.speed), (dragScale - 1) * 9 * dt);
    body.speed -= Math.sign(body.speed || 1) * bleed;
  }
  body.speed = clamp(body.speed, -tuning.reverseMax, maxSpeed);

  const steerTarget = clamp(input.steer, -1, 1);
  body.steer += (steerTarget - body.steer) * (1 - Math.exp(-10 * dt));

  const absSpeed = Math.abs(body.speed);
  const speedGate = clamp(absSpeed / 7, 0, 1);
  const highDamp = 1 / (1 + Math.max(0, absSpeed - 16) * 0.028);
  const handbrake = input.handbrake && absSpeed > 9;
  const powerSlide = Math.abs(body.steer) > 0.62 && absSpeed > 20;
  const drifting = handbrake || powerSlide;
  const driftTarget = drifting ? clamp(0.48 + absSpeed / 90 + (handbrake ? 0.2 : 0), 0, 1) : 0;
  body.drift += (driftTarget - body.drift) * (1 - Math.exp(-5.5 * dt));
  const driftBoost = 1 + body.drift * 0.45;
  // Chase camera looking along heading has screen-right opposite +heading,
  // so positive steer (Right) must decrease heading to turn the nose right.
  const yaw = body.steer * speedGate * highDamp * tuning.yawRate * driftBoost * Math.sign(body.speed || 1);
  body.yawRate = -yaw;
  body.heading = wrapAngle(body.heading - yaw * dt);

  body.x += Math.sin(body.heading) * body.speed * dt;
  body.z += Math.cos(body.heading) * body.speed * dt;

  const lean = clamp(absSpeed / 28, 0, 1);
  const targetRoll = body.steer * lean * tuning.rollGain * (1 + body.drift * 0.35);
  const accelNorm = drive / tuning.accel;
  const targetPitch = -accelNorm * 0.04 + (input.brake ? 0.055 : 0) - (wantsNitro ? 0.03 : 0);
  const vis = 1 - Math.exp(-6 * dt);
  body.roll += (targetRoll - body.roll) * vis;
  body.pitch += (targetPitch - body.pitch) * vis;

  const driftScore = body.drift > 0.38 ? body.drift * absSpeed * dt * 2.4 : 0;
  return { driftScore, boosting: wantsNitro };
}

export interface FlyerBody extends VehicleBody {
  y: number;
  vy: number;
}

export function createFlyer(x = 0, z = 0, heading = 0): FlyerBody {
  return { ...createVehicle(x, z, heading), y: 10, vy: 0 };
}

/** Hover saucer: WASD flies, Space climbs, Control descends. */
export function stepFlyer(
  body: FlyerBody,
  input: VehicleInput & { climb: number },
  dtIn: number,
): void {
  const dt = clampDt(dtIn);
  const steerTarget = clamp(input.steer, -1, 1);
  body.steer += (steerTarget - body.steer) * (1 - Math.exp(-8 * dt));
  const yaw = body.steer * 1.55;
  body.yawRate = -yaw;
  body.heading = wrapAngle(body.heading - yaw * dt);

  const thrust = input.throttle * (input.nitro ? 38 : 26);
  body.speed += thrust * dt;
  body.speed -= body.speed * 0.55 * dt;
  body.speed = clamp(body.speed, -16, input.nitro ? 62 : 48);

  body.vy += clamp(input.climb, -1, 1) * 22 * dt;
  body.vy -= body.vy * 2.4 * dt;
  body.vy = clamp(body.vy, -18, 18);
  body.y += body.vy * dt;
  if (body.y < 2.4) {
    body.y = 2.4;
    if (body.vy < 0) body.vy = 0;
  }
  if (body.y > 86) {
    body.y = 86;
    if (body.vy > 0) body.vy = 0;
  }

  body.x += Math.sin(body.heading) * body.speed * dt;
  body.z += Math.cos(body.heading) * body.speed * dt;
  body.roll += (-body.steer * 0.28 - body.roll) * (1 - Math.exp(-6 * dt));
  body.pitch += (-input.throttle * 0.08 - body.pitch) * (1 - Math.exp(-5 * dt));
  body.boosting = input.nitro && input.throttle > 0.2;
}

export interface Aabb {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface CollisionHit {
  x: number;
  z: number;
  speed: number;
  impact: number;
  nx: number;
  nz: number;
}

export function resolveCircleAabb(
  x: number,
  z: number,
  radius: number,
  speed: number,
  heading: number,
  box: Aabb,
): CollisionHit {
  const cx = clamp(x, box.minX, box.maxX);
  const cz = clamp(z, box.minZ, box.maxZ);
  let dx = x - cx;
  let dz = z - cz;
  const r2 = radius * radius;
  if (dx * dx + dz * dz >= r2) {
    return { x, z, speed, impact: 0, nx: 0, nz: 0 };
  }
  let nx = 0;
  let nz = 0;
  const d = Math.hypot(dx, dz);
  if (d < 1e-5) {
    const left = x - box.minX;
    const right = box.maxX - x;
    const south = z - box.minZ;
    const north = box.maxZ - z;
    const m = Math.min(left, right, south, north);
    if (m === left) {
      nx = -1;
      x = box.minX - radius;
    } else if (m === right) {
      nx = 1;
      x = box.maxX + radius;
    } else if (m === south) {
      nz = -1;
      z = box.minZ - radius;
    } else {
      nz = 1;
      z = box.maxZ + radius;
    }
  } else {
    nx = dx / d;
    nz = dz / d;
    const pen = radius - d;
    x += nx * pen;
    z += nz * pen;
  }
  const vn = speed * (Math.sin(heading) * nx + Math.cos(heading) * nz);
  let impact = 0;
  if (vn < -1.5) {
    impact = clamp(-vn / 26, 0, 1);
    speed *= 1 - Math.min(0.9, impact * 0.85 + 0.12);
    if (Math.abs(speed) < 0.35) speed = 0;
  }
  return { x, z, speed, impact, nx, nz };
}

export function resolveCircleAabbs(
  x: number,
  z: number,
  radius: number,
  speed: number,
  heading: number,
  boxes: Aabb[],
): CollisionHit {
  let impact = 0;
  let nx = 0;
  let nz = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const box of boxes) {
      const hit = resolveCircleAabb(x, z, radius, speed, heading, box);
      x = hit.x;
      z = hit.z;
      speed = hit.speed;
      if (hit.impact > impact) {
        impact = hit.impact;
        nx = hit.nx;
        nz = hit.nz;
      }
    }
  }
  return { x, z, speed, impact, nx, nz };
}

export interface PairHit {
  x: number;
  z: number;
  speed: number;
  impact: number;
  nx: number;
  nz: number;
  overlap: number;
}

export function resolveCirclePair(
  ax: number,
  az: number,
  ar: number,
  speed: number,
  heading: number,
  bx: number,
  bz: number,
  br: number,
): PairHit {
  let dx = ax - bx;
  let dz = az - bz;
  const minDist = ar + br;
  const d = Math.hypot(dx, dz);
  if (d >= minDist) {
    return { x: ax, z: az, speed, impact: 0, nx: 0, nz: 0, overlap: 0 };
  }
  let nx: number;
  let nz: number;
  if (d < 1e-5) {
    nx = Math.sin(heading + Math.PI);
    nz = Math.cos(heading + Math.PI);
  } else {
    nx = dx / d;
    nz = dz / d;
  }
  const overlap = minDist - d;
  ax += nx * overlap;
  az += nz * overlap;
  const vn = speed * (Math.sin(heading) * -nx + Math.cos(heading) * -nz);
  let impact = 0;
  if (vn > 2) {
    impact = clamp(vn / 30, 0, 1);
    speed *= 1 - Math.min(0.85, impact * 0.75 + 0.1);
  }
  return { x: ax, z: az, speed, impact, nx, nz, overlap };
}

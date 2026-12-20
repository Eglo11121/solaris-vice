import { clamp, damp, lerp, wrapAngle } from './math';
import { SURFACE_DRAG, SURFACE_GRIP, sampleTerrain, type TerrainData } from './terrain';
import type { VehicleSpec } from './vehicles';

export interface DriveInput {
  throttle: number;
  brake: number;
  steer: number;
  boost: boolean;
  fourWd: boolean;
}

export interface WheelContact {
  x: number;
  z: number;
  ground: number;
  compression: number;
  surface: string;
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  steer: number;
  pitch: number;
  roll: number;
  vy: number;
  wheelSpin: number;
  airborne: boolean;
  fourWd: boolean;
  boosting: boolean;
  boost: number;
  flipped: boolean;
  fallen: boolean;
  hint: number;
  wheels: WheelContact[];
  lastSurface: string;
  rpm: number;
}

export function createVehicleState(x: number, y: number, z: number, heading: number, spec: VehicleSpec): VehicleState {
  return {
    x,
    y: y + spec.rideHeight + spec.wheelRadius,
    z,
    heading,
    speed: 0,
    steer: 0,
    pitch: 0,
    roll: 0,
    vy: 0,
    wheelSpin: 0,
    airborne: false,
    fourWd: false,
    boosting: false,
    boost: 1,
    flipped: false,
    fallen: false,
    hint: 0,
    wheels: [],
    lastSurface: 'dirt',
    rpm: 0.18,
  };
}

function wheelOffsets(spec: VehicleSpec): { x: number; z: number; steer: boolean }[] {
  const hw = spec.track * 0.5;
  const hb = spec.wheelbase * 0.5;
  if (spec.wheelCount === 6) {
    return [
      { x: -hw, z: hb, steer: true },
      { x: hw, z: hb, steer: true },
      { x: -hw, z: 0, steer: false },
      { x: hw, z: 0, steer: false },
      { x: -hw, z: -hb, steer: false },
      { x: hw, z: -hb, steer: false },
    ];
  }
  return [
    { x: -hw, z: hb, steer: true },
    { x: hw, z: hb, steer: true },
    { x: -hw, z: -hb, steer: false },
    { x: hw, z: -hb, steer: false },
  ];
}

export function worldWheel(state: VehicleState, localX: number, localZ: number): { x: number; z: number } {
  const s = Math.sin(state.heading);
  const c = Math.cos(state.heading);
  return {
    x: state.x + localX * c + localZ * s,
    z: state.z - localX * s + localZ * c,
  };
}

export function stepVehicle(
  state: VehicleState,
  input: DriveInput,
  spec: VehicleSpec,
  terrain: TerrainData,
  dt: number,
): VehicleState {
  const next: VehicleState = { ...state, wheels: [] };
  next.fourWd = input.fourWd;
  next.steer = damp(next.steer, input.steer * spec.steerMax, 10, dt);

  const offsets = wheelOffsets(spec);
  const contacts: WheelContact[] = [];
  let gripSum = 0;
  let dragSum = 0;
  let grounded = 0;
  let mud = 0;
  let water = 0;

  for (const off of offsets) {
    const w = worldWheel(next, off.x, off.z);
    const sample = sampleTerrain(terrain, w.x, w.z, next.hint);
    next.hint = Math.round(sample.trailT * (terrain.points.length - 1));
    const rest = sample.height + spec.wheelRadius;
    const compression = clamp((next.y - spec.rideHeight - rest) * -1, 0, spec.travel);
    contacts.push({
      x: w.x,
      z: w.z,
      ground: sample.height,
      compression,
      surface: sample.surface,
    });
    if (next.y - spec.rideHeight - spec.wheelRadius < sample.height + spec.travel + 0.12) {
      grounded++;
      gripSum += SURFACE_GRIP[sample.surface];
      dragSum += SURFACE_DRAG[sample.surface];
      if (sample.surface === 'mud') mud++;
      if (sample.surface === 'water' || sample.inWater) water++;
    }
    next.lastSurface = sample.surface;
  }
  next.wheels = contacts;

  const contactRatio = grounded / offsets.length;
  next.airborne = contactRatio < 0.35;
  const grip = (grounded ? gripSum / grounded : 0.2) * spec.grip;
  const drag = grounded ? dragSum / grounded : 0.35;
  const four = next.fourWd ? 1 : 0;
  const mudPenalty = mud > 0 && !next.fourWd ? 0.42 : 1;
  const mudAssist = mud > 0 && next.fourWd ? 0.55 + spec.mud * 0.5 : 1;
  const waterDrag = water > 0 ? 1.35 : 1;

  let accel = 0;
  if (!next.airborne) {
    if (input.throttle > 0) {
      const torque = spec.accel * (0.72 + spec.torque * 0.5) * (next.fourWd ? 1.12 : 1);
      accel += input.throttle * torque * grip * mudPenalty * mudAssist;
    }
    if (input.brake > 0) {
      if (next.speed > 0.4) accel -= input.brake * spec.brake * (0.55 + grip * 0.45);
      else accel -= input.brake * spec.accel * 0.45;
    }
  } else {
    accel += input.throttle * spec.accel * 0.08;
  }

  const boosting = input.boost && next.boost > 0.04 && input.throttle > 0;
  next.boosting = boosting;
  if (boosting) {
    accel += 14;
    next.boost = Math.max(0, next.boost - dt * 0.38);
  } else {
    next.boost = Math.min(1, next.boost + dt * 0.09);
  }

  next.speed += accel * dt;
  const top = spec.maxSpeed * (next.fourWd ? 0.86 : 1) * (boosting ? 1.22 : 1);
  if (next.speed > top) next.speed = lerp(next.speed, top, 1 - Math.exp(-4 * dt));
  if (next.speed < -spec.reverseSpeed) next.speed = -spec.reverseSpeed;

  const rolling = spec.drag * drag * waterDrag * (next.airborne ? 0.12 : 1);
  next.speed *= Math.exp(-rolling * dt * (Math.abs(input.throttle) < 0.05 && input.brake < 0.05 ? 1.15 : 0.55));

  const slopeSample = sampleTerrain(terrain, next.x, next.z, next.hint);
  if (!next.airborne) {
    const downhill = Math.sin(next.pitch) * 9.5;
    next.speed += downhill * dt * 0.35;
    const climbNeed = Math.max(0, slopeSample.slope - 0.28);
    if (climbNeed > 0 && next.speed > 0) {
      const climbPower = (next.fourWd ? 0.55 + spec.climb * 0.5 : 0.28 + spec.climb * 0.25) + four * 0.1;
      next.speed -= climbNeed * (1.15 - climbPower) * dt * 8;
    }
  }

  const ice = next.lastSurface === 'ice' || next.lastSurface === 'snow' ? 0.72 : 1;
  const turn = next.steer * spec.turnRate * ice * (0.35 + Math.min(1, Math.abs(next.speed) / 10));
  // Chase camera looks along +Z at heading 0, so screen-right is world -X.
  // Positive steer (Right) must decrease heading to yaw toward screen-right.
  next.heading = wrapAngle(next.heading - turn * Math.sign(next.speed || 1) * dt * (next.airborne ? 0.45 : 1));

  next.x += Math.sin(next.heading) * next.speed * dt;
  next.z += Math.cos(next.heading) * next.speed * dt;

  const front = (contacts[0].ground + contacts[1].ground) * 0.5;
  const rear = spec.wheelCount === 6
    ? (contacts[4].ground + contacts[5].ground) * 0.5
    : (contacts[2].ground + contacts[3].ground) * 0.5;
  const left = spec.wheelCount === 6
    ? (contacts[0].ground + contacts[2].ground + contacts[4].ground) / 3
    : (contacts[0].ground + contacts[2].ground) * 0.5;
  const right = spec.wheelCount === 6
    ? (contacts[1].ground + contacts[3].ground + contacts[5].ground) / 3
    : (contacts[1].ground + contacts[3].ground) * 0.5;

  const targetPitch = Math.atan2(front - rear, spec.wheelbase);
  const targetRoll = Math.atan2(left - right, spec.track);
  next.pitch = damp(next.pitch, next.airborne ? next.pitch * 0.98 : targetPitch, 8, dt);
  next.roll = damp(next.roll, next.airborne ? next.roll * 0.98 : targetRoll, 8, dt);

  const avgGround = contacts.reduce((s, w) => s + w.ground, 0) / contacts.length;
  const targetY = avgGround + spec.rideHeight + spec.wheelRadius;
  if (next.airborne) {
    next.vy -= 22 * dt;
    next.y += next.vy * dt;
    if (next.y < targetY) {
      next.y = targetY;
      next.vy = 0;
      next.airborne = false;
    }
  } else {
    const spring = (targetY - next.y) * (18 + spec.suspension * 16);
    next.vy += spring * dt;
    next.vy *= Math.exp(-(8 + spec.suspension * 6) * dt);
    next.y += next.vy * dt;
    if (next.y < avgGround + spec.wheelRadius * 0.55) {
      next.y = avgGround + spec.wheelRadius * 0.55;
      next.vy = Math.max(0, next.vy);
    }
  }

  next.wheelSpin += (next.speed / Math.max(0.2, spec.wheelRadius)) * dt;
  next.rpm = clamp(0.16 + Math.abs(next.speed) / spec.maxSpeed * 0.78 + (boosting ? 0.12 : 0), 0.12, 1.15);
  next.flipped = Math.abs(next.roll) > 1.05 || Math.abs(next.pitch) > 0.95;
  next.fallen = slopeSample.distToTrail > 28 || next.y < avgGround - 6;
  return next;
}

export function resetToPose(
  spec: VehicleSpec,
  x: number,
  y: number,
  z: number,
  heading: number,
  boost: number,
): VehicleState {
  const state = createVehicleState(x, y, z, heading, spec);
  state.boost = boost;
  return state;
}

export function addBoost(state: VehicleState, amount: number): VehicleState {
  return { ...state, boost: clamp(state.boost + amount, 0, 1) };
}

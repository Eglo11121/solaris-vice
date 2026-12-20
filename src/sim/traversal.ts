import { clamp, clampDt, wrapAngle } from './math';
import { Building, generateBuildings } from './world';

export const WALK_SPEED = 5.6;
export const SPRINT_SPEED = 9.4;
export const JUMP_SPEED = 7.4;
export const GRAVITY = 22;
export const CHUTE_GRAVITY = 2.6;
export const CHUTE_TERMINAL = 5.2;
export const GLIDE_ACCEL = 16;
export const GLIDE_MAX = 15;
export const DEPLOY_HEIGHT = 6;
export const ELEVATOR_TIME = 3.4;

export type MoveMode = 'onfoot' | 'falling' | 'parachute' | 'elevator';

export interface ElevatorPad {
  id: string;
  name: string;
  /** Street marker, just outside the tower footprint. */
  entranceX: number;
  entranceZ: number;
  /** Helipad center. */
  x: number;
  z: number;
  roof: number;
  radius: number;
  billboard: string;
}

export interface BodyState {
  mode: MoveMode;
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vy: number;
  vz: number;
  parachute: boolean;
  elevatorId: string | null;
  elevatorFrom: number;
  elevatorTo: number;
  elevatorT: number;
}

export interface TraversalInput {
  forward: number;
  strafe: number;
  sprint: boolean;
  jump: boolean;
  interact: boolean;
}

export function createBody(x = 0, z = 0): BodyState {
  return {
    mode: 'onfoot',
    x,
    y: 0,
    z,
    heading: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    parachute: false,
    elevatorId: null,
    elevatorFrom: 0,
    elevatorTo: 0,
    elevatorT: 0,
  };
}

const ELEVATOR_SOURCES: { billboard: string; id: string; name: string }[] = [
  { billboard: 'SOLARIS BAY', id: 'solaris-tower', name: 'Solaris Tower' },
  { billboard: 'PALM PLAZA', id: 'palm-spire', name: 'Palm Spire' },
  { billboard: 'VESPER', id: 'vesper-plaza', name: 'Vesper Plaza' },
];

export function elevatorPads(buildings: Building[] = generateBuildings()): ElevatorPad[] {
  const pads: ElevatorPad[] = [];
  for (const src of ELEVATOR_SOURCES) {
    const b = buildings.find((item) => item.billboard === src.billboard);
    if (!b) continue;
    pads.push({
      id: src.id,
      name: src.name,
      entranceX: b.x,
      entranceZ: b.z + b.d / 2 + 2.6,
      x: b.x,
      z: b.z,
      roof: b.h,
      radius: Math.min(7.5, Math.max(5, b.w * 0.42)),
      billboard: src.billboard,
    });
  }
  return pads;
}

export function groundHeight(x: number, y: number, z: number, pads: ElevatorPad[]): number {
  for (const pad of pads) {
    const dx = x - pad.x;
    const dz = z - pad.z;
    if (dx * dx + dz * dz <= pad.radius * pad.radius && y >= pad.roof - 1.6) return pad.roof;
  }
  return 0;
}

export interface PadContact {
  pad: ElevatorPad;
  which: 'ground' | 'roof';
}

export function nearestPad(x: number, y: number, z: number, pads: ElevatorPad[], radius = 3.3): PadContact | null {
  let best: PadContact | null = null;
  let bestD = radius;
  for (const pad of pads) {
    const groundD = Math.hypot(x - pad.entranceX, z - pad.entranceZ);
    if (y < 3 && groundD <= bestD) {
      bestD = groundD;
      best = { pad, which: 'ground' };
    }
    const roofD = Math.hypot(x - pad.x, z - pad.z);
    if (y >= pad.roof - 1.5 && roofD <= Math.max(radius, 2.4) && roofD < bestD + 4) {
      if (roofD <= 2.6) best = { pad, which: 'roof' };
    }
  }
  return best;
}

function smooth(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function startElevator(body: BodyState, pad: ElevatorPad, goingUp: boolean): void {
  body.mode = 'elevator';
  body.parachute = false;
  body.vx = 0;
  body.vy = 0;
  body.vz = 0;
  body.elevatorId = pad.id;
  body.elevatorFrom = goingUp ? 0 : pad.roof;
  body.elevatorTo = goingUp ? pad.roof : 0;
  body.elevatorT = 0;
  body.x = goingUp ? pad.entranceX : pad.x;
  body.z = goingUp ? pad.entranceZ : pad.z;
  body.y = body.elevatorFrom;
}

export function stepTraversal(body: BodyState, input: TraversalInput, pads: ElevatorPad[], dtIn: number): BodyState {
  const dt = clampDt(dtIn);
  if (body.mode === 'elevator') {
    body.elevatorT = Math.min(1, body.elevatorT + dt / ELEVATOR_TIME);
    body.y = body.elevatorFrom + (body.elevatorTo - body.elevatorFrom) * smooth(body.elevatorT);
    const pad = pads.find((p) => p.id === body.elevatorId);
    if (pad) {
      const up = body.elevatorTo > body.elevatorFrom;
      body.x = up ? pad.entranceX + (pad.x - pad.entranceX) * smooth(body.elevatorT) : pad.x;
      body.z = up ? pad.entranceZ + (pad.z - pad.entranceZ) * smooth(body.elevatorT) : pad.z;
    }
    if (body.elevatorT >= 1) {
      body.mode = 'onfoot';
      body.y = body.elevatorTo;
      body.vy = 0;
      if (pad && body.elevatorTo >= pad.roof - 0.1) {
        body.x = pad.x;
        body.z = pad.z;
      } else if (pad) {
        body.x = pad.entranceX;
        body.z = pad.entranceZ;
      }
    }
    return body;
  }

  const ground = groundHeight(body.x, body.y, body.z, pads);
  const height = body.y - ground;

  if (body.mode === 'onfoot' && input.jump && height < 0.2) {
    body.vy = JUMP_SPEED;
    body.mode = 'falling';
  }

  if ((body.mode === 'falling' || body.mode === 'onfoot') && input.jump && height >= DEPLOY_HEIGHT && !body.parachute) {
    body.parachute = true;
    body.mode = 'parachute';
    body.vy = Math.max(body.vy, -CHUTE_TERMINAL);
  } else if (body.mode === 'parachute' && input.jump) {
    body.parachute = false;
    body.mode = 'falling';
  }

  const gliding = body.mode === 'parachute' && body.parachute;
  if (gliding) {
    body.vy -= CHUTE_GRAVITY * dt;
    if (body.vy < -CHUTE_TERMINAL) body.vy = -CHUTE_TERMINAL;
    const turn = clamp(input.strafe, -1, 1);
    body.heading = wrapAngle(body.heading - turn * 1.4 * dt);
    const throttle = clamp(input.forward, -1, 1);
    const ax = Math.sin(body.heading) * throttle * GLIDE_ACCEL;
    const az = Math.cos(body.heading) * throttle * GLIDE_ACCEL;
    body.vx += ax * dt;
    body.vz += az * dt;
    const lateral = input.strafe * 6;
    body.vx += -Math.cos(body.heading) * lateral * dt;
    body.vz += Math.sin(body.heading) * lateral * dt;
    const horiz = Math.hypot(body.vx, body.vz);
    if (horiz > GLIDE_MAX) {
      body.vx = (body.vx / horiz) * GLIDE_MAX;
      body.vz = (body.vz / horiz) * GLIDE_MAX;
    }
    body.vx *= 1 - 0.35 * dt;
    body.vz *= 1 - 0.35 * dt;
  } else if (body.mode === 'onfoot' && height < 0.25 && body.vy <= 0) {
    const moving = Math.abs(input.forward) + Math.abs(input.strafe) > 0.1;
    const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
    if (moving) {
      const wishX = Math.sin(body.heading) * input.forward - Math.cos(body.heading) * input.strafe;
      const wishZ = Math.cos(body.heading) * input.forward + Math.sin(body.heading) * input.strafe;
      const len = Math.hypot(wishX, wishZ) || 1;
      body.vx = (wishX / len) * speed;
      body.vz = (wishZ / len) * speed;
      body.heading = wrapAngle(Math.atan2(body.vx, body.vz));
    } else {
      body.vx = 0;
      body.vz = 0;
    }
    body.vy = 0;
    body.y = ground;
  } else {
    body.vy -= GRAVITY * dt;
    body.vx *= 1 - 0.15 * dt;
    body.vz *= 1 - 0.15 * dt;
    if (body.mode === 'onfoot') body.mode = 'falling';
  }

  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.z += body.vz * dt;

  const landedOn = groundHeight(body.x, body.y, body.z, pads);
  if (body.y <= landedOn && body.vy <= 0) {
    body.y = landedOn;
    body.vy = 0;
    body.parachute = false;
    body.mode = 'onfoot';
    if (!gliding) {
      body.vx *= 0.4;
      body.vz *= 0.4;
    } else {
      body.vx = 0;
      body.vz = 0;
    }
  } else if (body.y > landedOn + 0.35 && body.mode === 'onfoot') {
    body.mode = 'falling';
  }
  return body;
}

export interface PromptContext {
  driving: boolean;
  speed: number;
  nearCar: boolean;
  fallingHeight: number;
  parachute: boolean;
  elevator: 'ground' | 'roof' | null;
  elevatorName: string | null;
  nearStation: boolean;
  stationName: string | null;
  onTrain: boolean;
  photo: boolean;
}

export function actionPrompt(ctx: PromptContext): string | null {
  if (ctx.photo) return 'PHOTO MODE — P to resume';
  if (ctx.onTrain) return 'E — DISEMBARK';
  if (ctx.parachute) return 'SPACE — CUT CHUTE';
  if (!ctx.driving && ctx.fallingHeight >= DEPLOY_HEIGHT) return 'SPACE — DEPLOY PARACHUTE';
  if (ctx.elevator === 'roof') return 'E — RETURN TO STREET';
  if (ctx.elevator === 'ground' && ctx.elevatorName) {
    return ctx.driving ? `F — EXIT, THEN E — ${ctx.elevatorName.toUpperCase()}` : `E — ${ctx.elevatorName.toUpperCase()} ELEVATOR`;
  }
  if (ctx.nearStation && ctx.stationName) return `E — BOARD ${ctx.stationName.toUpperCase()}`;
  if (ctx.driving && ctx.speed < 8) return 'F — EXIT CAR';
  if (!ctx.driving && ctx.nearCar) return 'F — ENTER VEHICLE';
  return null;
}

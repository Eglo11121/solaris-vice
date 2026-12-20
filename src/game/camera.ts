import { PerspectiveCamera, Vector3 } from 'three';
import { damp } from '../sim/math';
import type { VehicleState } from '../sim/physics';
import type { VehicleSpec } from '../sim/vehicles';

export type CamMode = 'chase' | 'hood' | 'far';

export interface CameraRig {
  back: number;
  up: number;
  lookAhead: number;
  lookY: number;
}

export function chaseRig(mode: CamMode, spec: VehicleSpec, aspect = 16 / 9): CameraRig {
  const compact = aspect >= 1.9;
  if (mode === 'hood') {
    return {
      back: 3.35,
      up: 2.28,
      lookAhead: 10,
      lookY: 0.22,
    };
  }
  if (mode === 'far') {
    return {
      back: 13,
      up: 5.6,
      lookAhead: 6,
      lookY: 0.7,
    };
  }
  return {
    back: compact ? 7.35 : 7.15,
    up: compact ? 3.05 : 2.92,
    lookAhead: compact ? 2.6 : 3.1,
    lookY: compact ? -0.15 : 0.05,
  };
}

export function vehicleForward(heading: number): { x: number; z: number } {
  return { x: Math.sin(heading), z: Math.cos(heading) };
}

export class ChaseCamera {
  mode: CamMode = 'chase';
  private readonly look = new Vector3();
  private readonly desired = new Vector3();

  constructor(readonly camera: PerspectiveCamera) {}

  cycle(): CamMode {
    this.mode = this.mode === 'chase' ? 'hood' : this.mode === 'hood' ? 'far' : 'chase';
    return this.mode;
  }

  snapBehind(state: VehicleState, spec: VehicleSpec): void {
    this.place(state, spec);
    this.camera.position.copy(this.desired);
    this.camera.lookAt(this.look);
  }

  update(state: VehicleState, spec: VehicleSpec, dt: number): void {
    this.place(state, spec);
    this.camera.position.x = damp(this.camera.position.x, this.desired.x, 6, dt);
    this.camera.position.y = damp(this.camera.position.y, this.desired.y, 5, dt);
    this.camera.position.z = damp(this.camera.position.z, this.desired.z, 6, dt);
    this.camera.lookAt(this.look);
  }

  orbit(target: Vector3, time: number, radius = 9.5, height = 3.4): void {
    const a = time * 0.22;
    this.camera.position.set(target.x + Math.sin(a) * radius, target.y + height, target.z + Math.cos(a) * radius);
    this.camera.lookAt(target.x, target.y + 0.55, target.z);
  }

  private place(state: VehicleState, spec: VehicleSpec): void {
    const rig = chaseRig(this.mode, spec, this.camera.aspect);
    const fwd = vehicleForward(state.heading);
    this.desired.set(state.x - fwd.x * rig.back, state.y + rig.up, state.z - fwd.z * rig.back);
    this.look.set(state.x + fwd.x * rig.lookAhead, state.y + rig.lookY, state.z + fwd.z * rig.lookAhead);
  }
}

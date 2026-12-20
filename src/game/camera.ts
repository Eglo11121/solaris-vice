import { PerspectiveCamera, Vector3 } from 'three';
import { damp } from '../sim/math';
import type { VehicleState } from '../sim/physics';
import type { VehicleSpec } from '../sim/vehicles';

export type CamMode = 'chase' | 'hood' | 'far';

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
    this.place(state, spec, 1);
    this.camera.position.copy(this.desired);
    this.camera.lookAt(this.look);
  }

  update(state: VehicleState, spec: VehicleSpec, dt: number): void {
    this.place(state, spec, dt);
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

  private place(state: VehicleState, spec: VehicleSpec, _dt: number): void {
    const back = this.mode === 'hood' ? -0.4 : this.mode === 'far' ? 13 : 7.1;
    const up = this.mode === 'hood' ? spec.rideHeight + 1.15 : this.mode === 'far' ? 5.6 : 2.65;
    const fx = Math.sin(state.heading);
    const fz = Math.cos(state.heading);
    this.desired.set(state.x - fx * back, state.y + up, state.z - fz * back);
    this.look.set(state.x + fx * (this.mode === 'hood' ? 10 : 6), state.y + 0.7, state.z + fz * (this.mode === 'hood' ? 10 : 6));
  }
}

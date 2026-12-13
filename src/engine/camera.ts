import * as THREE from "three";
import { damp, dampAngle } from "./math";
import type { RawInput } from "./input";

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  onFoot: boolean;
}

export class FollowCamera {
  yaw = -Math.PI / 2;
  offset = 0;
  readonly camera: THREE.PerspectiveCamera;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(64, aspect, 0.12, 700);
    this.camera.position.set(0, 8, 100);
  }

  snap(heading: number): void {
    this.yaw = heading;
    this.offset = 0;
  }

  lookYaw(): number {
    return this.yaw + this.offset;
  }

  applyLook(dt: number, raw: RawInput, target: CameraTarget): number {
    if (target.onFoot) {
      this.yaw -= raw.mouseYaw * 0.0045;
      if (raw.orbitLeft) this.yaw -= dt * 1.45;
      if (raw.orbitRight) this.yaw += dt * 1.45;
      this.offset = 0;
    } else {
      this.offset -= raw.mouseYaw * 0.0042;
      if (raw.orbitLeft) this.offset -= dt * 1.35;
      if (raw.orbitRight) this.offset += dt * 1.35;
      this.offset *= Math.exp(-1.7 * dt);
      this.yaw = dampAngle(this.yaw, target.heading, 4.4, dt);
    }
    return this.lookYaw();
  }

  place(dt: number, target: CameraTarget): void {
    const look = this.lookYaw();
    const dist = (target.onFoot ? 6.4 : 9.8) + Math.min(target.speed, 38) * 0.075;
    const height = (target.onFoot ? 2.5 : 3.45) + Math.min(target.speed, 40) * 0.018;
    const desiredX = target.x - Math.cos(look) * dist;
    const desiredZ = target.z - Math.sin(look) * dist;
    const desiredY = target.y + height;
    this.camera.position.x = damp(this.camera.position.x, desiredX, 7.5, dt);
    this.camera.position.y = damp(this.camera.position.y, desiredY, 7.5, dt);
    this.camera.position.z = damp(this.camera.position.z, desiredZ, 7.5, dt);
    this.camera.lookAt(target.x, target.y + 1.2, target.z);
    const fov = 64 + Math.min(Math.max(target.speed - 8, 0), 34) * 0.5;
    if (Math.abs(this.camera.fov - fov) > 0.08) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  cinematic(time: number): void {
    const angle = time * 0.085;
    this.camera.position.set(Math.sin(angle) * 62, 24 + Math.sin(angle * 0.6) * 3, 88 + Math.cos(angle) * 8);
    this.camera.lookAt(0, 12, -30);
    if (Math.abs(this.camera.fov - 58) > 0.1) {
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
    }
  }
}

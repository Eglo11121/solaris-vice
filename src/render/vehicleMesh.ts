import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type Object3D,
} from 'three';
import type { VehicleState } from '../sim/physics';
import { paintHex, type VehicleSpec } from '../sim/vehicles';

export interface VehicleVisual {
  root: Group;
  body: Group;
  wheels: Group[];
  lights: Mesh[];
}

function mat(color: number, extras: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.22, ...extras });
}

function addWheel(spec: VehicleSpec, rubber: MeshStandardMaterial, rim: MeshStandardMaterial): Group {
  const g = new Group();
  const tire = new Mesh(new CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 16), rubber);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const hub = new Mesh(new CylinderGeometry(spec.wheelRadius * 0.46, spec.wheelRadius * 0.46, spec.wheelWidth + 0.02, 12), rim);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  const knobs = spec.wheelRadius > 0.6 ? 14 : 10;
  for (let i = 0; i < knobs; i++) {
    const a = (i / knobs) * Math.PI * 2;
    const knob = new Mesh(new BoxGeometry(spec.wheelWidth * 0.92, spec.wheelRadius * 0.16, spec.wheelRadius * 0.18), rubber);
    knob.position.set(0, Math.cos(a) * spec.wheelRadius * 0.92, Math.sin(a) * spec.wheelRadius * 0.92);
    knob.rotation.x = a;
    g.add(knob);
  }
  const ring = new Mesh(new TorusGeometry(spec.wheelRadius * 0.72, 0.035, 6, 16), rim);
  ring.rotation.y = Math.PI / 2;
  g.add(ring);
  return g;
}

export function createVehicleVisual(spec: VehicleSpec, paintIndex: number): VehicleVisual {
  const root = new Group();
  const body = new Group();
  root.add(body);

  const paint = mat(paintHex(paintIndex), { roughness: 0.42, metalness: 0.18 });
  const dark = mat(0x2a2c28, { roughness: 0.7, metalness: 0.15 });
  const metal = mat(0x8a9094, { roughness: 0.32, metalness: 0.72 });
  const glass = mat(0x8fb4c8, { roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.55 });
  const rubber = mat(0x1a1a1a, { roughness: 0.92, metalness: 0.04 });
  const light = mat(0xfff1c8, { roughness: 0.2, metalness: 0.1, emissive: 0xffe2a0, emissiveIntensity: 0.55 });
  const tail = mat(0xff3a28, { roughness: 0.28, metalness: 0.18, emissive: 0xff2418, emissiveIntensity: 1.15 });

  const chassis = new Mesh(new BoxGeometry(spec.bodyWidth * 0.92, spec.bodyHeight * 0.28, spec.bodyLength * 0.92), dark);
  chassis.position.y = spec.rideHeight * 0.15;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  body.add(chassis);

  const hull = new Mesh(new BoxGeometry(spec.bodyWidth, spec.bodyHeight * 0.42, spec.bodyLength * 0.78), paint);
  hull.position.set(0, spec.rideHeight * 0.42, -spec.bodyLength * 0.02);
  hull.castShadow = true;
  body.add(hull);

  const hood = new Mesh(new BoxGeometry(spec.bodyWidth * 0.9, spec.bodyHeight * 0.16, spec.bodyLength * 0.28), paint);
  hood.position.set(0, spec.rideHeight * 0.62, spec.bodyLength * 0.28);
  hood.castShadow = true;
  body.add(hood);

  const cabin = new Mesh(new BoxGeometry(spec.bodyWidth * 0.82, spec.bodyHeight * 0.38, spec.bodyLength * 0.32), paint);
  cabin.position.set(0, spec.rideHeight * 0.78, -spec.bodyLength * 0.06);
  cabin.castShadow = true;
  body.add(cabin);

  const windshield = new Mesh(new BoxGeometry(spec.bodyWidth * 0.74, spec.bodyHeight * 0.28, 0.06), glass);
  windshield.position.set(0, spec.rideHeight * 0.82, spec.bodyLength * 0.1);
  windshield.rotation.x = -0.28;
  body.add(windshield);

  const cageR = 0.035;
  const cageH = spec.bodyHeight * 0.42;
  const cageY = spec.rideHeight * 0.95;
  for (const sx of [-1, 1]) {
    const bar = new Mesh(new CylinderGeometry(cageR, cageR, cageH, 8), metal);
    bar.position.set(sx * spec.bodyWidth * 0.36, cageY, -spec.bodyLength * 0.08);
    body.add(bar);
    const rear = new Mesh(new CylinderGeometry(cageR, cageR, cageH * 0.9, 8), metal);
    rear.position.set(sx * spec.bodyWidth * 0.36, cageY - 0.04, -spec.bodyLength * 0.28);
    body.add(rear);
  }
  const hoop = new Mesh(new CylinderGeometry(cageR, cageR, spec.bodyWidth * 0.74, 8), metal);
  hoop.rotation.z = Math.PI / 2;
  hoop.position.set(0, cageY + cageH * 0.42, -spec.bodyLength * 0.08);
  body.add(hoop);

  const rack = new Mesh(new BoxGeometry(spec.bodyWidth * 0.7, 0.05, spec.bodyLength * 0.34), metal);
  rack.position.set(0, cageY + cageH * 0.5, -spec.bodyLength * 0.1);
  body.add(rack);

  const spare = new Mesh(new CylinderGeometry(spec.wheelRadius * 0.72, spec.wheelRadius * 0.72, spec.wheelWidth * 0.7, 14), rubber);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, spec.rideHeight * 0.55, -spec.bodyLength * 0.48);
  spare.castShadow = true;
  body.add(spare);

  for (const sx of [-1, 1]) {
    const fenderF = new Mesh(new BoxGeometry(0.22, 0.16, spec.wheelRadius * 2.1), paint);
    fenderF.position.set(sx * spec.bodyWidth * 0.48, spec.rideHeight * 0.42, spec.wheelbase * 0.5);
    body.add(fenderF);
    const fenderR = fenderF.clone();
    fenderR.position.z = -spec.wheelbase * 0.5;
    body.add(fenderR);
  }

  const bumperF = new Mesh(new BoxGeometry(spec.bodyWidth * 0.96, 0.12, 0.16), metal);
  bumperF.position.set(0, spec.rideHeight * 0.18, spec.bodyLength * 0.46);
  body.add(bumperF);
  const bumperR = bumperF.clone();
  bumperR.position.z = -spec.bodyLength * 0.46;
  body.add(bumperR);

  const lights: Mesh[] = [];
  for (const sx of [-1, 1]) {
    const hl = new Mesh(new SphereGeometry(0.09, 10, 8), light);
    hl.position.set(sx * spec.bodyWidth * 0.32, spec.rideHeight * 0.48, spec.bodyLength * 0.42);
    body.add(hl);
    lights.push(hl);
    const tl = new Mesh(new BoxGeometry(0.2, 0.1, 0.06), tail);
    tl.position.set(sx * spec.bodyWidth * 0.34, spec.rideHeight * 0.42, -spec.bodyLength * 0.45);
    body.add(tl);
    lights.push(tl);
  }

  if (spec.id === 'baja-trophy') {
    hull.scale.set(1.05, 0.85, 1.08);
    const scoop = new Mesh(new BoxGeometry(0.4, 0.12, 0.5), dark);
    scoop.position.set(0, spec.rideHeight * 0.78, spec.bodyLength * 0.22);
    body.add(scoop);
  }
  if (spec.id === 'highland-defender') {
    cabin.scale.set(1.02, 1.12, 1.15);
  }
  if (spec.id === 'summit-monster') {
    hull.scale.set(1.08, 1.05, 1.02);
  }

  const wheels: Group[] = [];
  const hw = spec.track * 0.5;
  const hb = spec.wheelbase * 0.5;
  const locals = spec.wheelCount === 6
    ? [[-hw, hb], [hw, hb], [-hw, 0], [hw, 0], [-hw, -hb], [hw, -hb]]
    : [[-hw, hb], [hw, hb], [-hw, -hb], [hw, -hb]];
  for (const [x, z] of locals) {
    const wheel = addWheel(spec, rubber, metal);
    wheel.position.set(x, spec.wheelRadius, z);
    root.add(wheel);
    wheels.push(wheel);
  }

  return { root, body, wheels, lights };
}

export function syncVehicleVisual(visual: VehicleVisual, state: VehicleState, spec: VehicleSpec, braking = false): void {
  visual.root.position.set(state.x, state.y - spec.rideHeight - spec.wheelRadius, state.z);
  visual.root.rotation.set(0, state.heading, 0);
  visual.body.rotation.set(state.pitch, 0, state.roll);
  visual.body.position.y = 0;
  for (let i = 0; i < visual.wheels.length; i++) {
    const wheel = visual.wheels[i];
    const contact = state.wheels[i];
    const ground = contact ? contact.ground : state.y - spec.rideHeight - spec.wheelRadius;
    const localY = ground + spec.wheelRadius - (state.y - spec.rideHeight - spec.wheelRadius);
    wheel.position.y = localY;
    // Negative yaw turns the wheels toward world -X, which is screen-right in chase view.
    const steer = i < 2 ? -state.steer : 0;
    wheel.rotation.set(state.wheelSpin, steer, 0);
  }
  for (const lamp of visual.lights) {
    const material = lamp.material as MeshStandardMaterial;
    if (material.emissive.r > 0.7 && material.emissive.g < 0.3) {
      material.emissiveIntensity = braking ? 2.4 : 1.15;
    }
  }
}

export function disposeObject(obj: Object3D): void {
  obj.traverse((child) => {
    const mesh = child as Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else if (material) material.dispose();
  });
}

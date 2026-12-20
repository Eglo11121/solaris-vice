import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  AdditiveBlending,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SpotLight,
} from 'three';
import { LoftSection, buildLoft, profile } from '../sim/loft';
import { PaintPreset } from '../sim/garage';

const GLASS = new MeshPhysicalMaterial({
  color: 0x071018,
  metalness: 0.86,
  roughness: 0.06,
  clearcoat: 1,
  clearcoatRoughness: 0.05,
  transparent: true,
  opacity: 0.5,
  envMapIntensity: 1.5,
});

const TIRE = new MeshStandardMaterial({ color: 0x141414, roughness: 0.86, metalness: 0.05 });
const RIM = new MeshStandardMaterial({ color: 0xd5dde6, roughness: 0.28, metalness: 0.9 });

function loftMesh(sections: LoftSection[], material: MeshPhysicalMaterial): Mesh {
  const data = buildLoft(sections);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new BufferAttribute(data.normals, 3));
  geo.setAttribute('uv', new BufferAttribute(data.uvs, 2));
  geo.setIndex(new BufferAttribute(data.indices, 1));
  const mesh = new Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function supercarSections(): LoftSection[] {
  return [
    { z: 2.22, ring: profile(0.34, 0.6, 0.48, 0.48, 0.26, 0.55, 0.58) },
    { z: 1.55, ring: profile(0.24, 0.92, 0.86, 0.5, 0.4, 0.62, 0.66) },
    { z: 0.75, ring: profile(0.22, 0.98, 0.94, 0.56, 0.58, 0.78, 0.86) },
    { z: 0.15, ring: profile(0.22, 1.0, 0.96, 0.64, 0.7, 0.98, 1.08) },
    { z: -0.45, ring: profile(0.24, 1.0, 0.97, 0.7, 0.6, 1.08, 1.16) },
    { z: -1.05, ring: profile(0.26, 0.98, 0.94, 0.68, 0.48, 0.9, 0.96) },
    { z: -2.12, ring: profile(0.32, 0.88, 0.8, 0.64, 0.36, 0.74, 0.78) },
  ];
}

function interceptorSections(): LoftSection[] {
  return [
    { z: 2.15, ring: profile(0.36, 0.78, 0.7, 0.58, 0.4, 0.7, 0.74) },
    { z: 1.2, ring: profile(0.28, 0.98, 0.96, 0.66, 0.72, 0.9, 0.98) },
    { z: 0.3, ring: profile(0.28, 1.02, 1.0, 0.78, 0.86, 1.18, 1.28) },
    { z: -0.55, ring: profile(0.3, 1.02, 1.0, 0.8, 0.84, 1.22, 1.32) },
    { z: -1.4, ring: profile(0.32, 1.0, 0.96, 0.74, 0.6, 0.96, 1.02) },
    { z: -2.15, ring: profile(0.36, 0.94, 0.88, 0.7, 0.48, 0.82, 0.86) },
  ];
}

function sedanSections(): LoftSection[] {
  return [
    { z: 1.9, ring: profile(0.32, 0.72, 0.64, 0.55, 0.36, 0.66, 0.7) },
    { z: 0.8, ring: profile(0.26, 0.9, 0.86, 0.62, 0.62, 0.9, 0.98) },
    { z: -0.2, ring: profile(0.26, 0.92, 0.88, 0.66, 0.6, 0.96, 1.02) },
    { z: -1.15, ring: profile(0.28, 0.9, 0.84, 0.62, 0.46, 0.78, 0.84) },
    { z: -1.9, ring: profile(0.32, 0.82, 0.74, 0.58, 0.34, 0.66, 0.7) },
  ];
}

function wheel(radius = 0.34): { pivot: Group; spin: Group } {
  const pivot = new Group();
  const spin = new Group();
  pivot.add(spin);
  const tire = new Mesh(new CylinderGeometry(radius, radius, 0.26, 16), TIRE);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  const rim = new Mesh(new CylinderGeometry(radius * 0.62, radius * 0.62, 0.28, 12), RIM);
  rim.rotation.z = Math.PI / 2;
  spin.add(tire, rim);
  return { pivot, spin };
}

function glowMat(color: number, intensity: number): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.35,
    metalness: 0.05,
  });
}

export interface CarVisual {
  root: Group;
  chassis: Group;
  paint: MeshPhysicalMaterial;
  underglow: MeshStandardMaterial;
  brake: MeshStandardMaterial;
  head: MeshStandardMaterial;
  spots: SpotLight[];
  nitro: Mesh[];
  kind: 'car' | 'bike';
  setPaint(preset: PaintPreset): void;
  setSteer(angle: number): void;
  addSpin(delta: number): void;
  setBrake(on: boolean): void;
  setLights(on: boolean, spotIntensity: number): void;
  setNitro(amount: number): void;
  setLightbar(time: number, active: boolean): void;
}

function paintMaterial(color: number): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color,
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.2,
  });
}

export function createCar(kind: 'gt-x' | 'interceptor' | 'sedan' | 'bike', withLights = false): CarVisual {
  if (kind === 'bike') return createBike(withLights);
  const paint = paintMaterial(kind === 'interceptor' ? 0x8d96a8 : kind === 'sedan' ? 0xd7dee8 : 0xff3d8a);
  const under = glowMat(0xff4fd8, 2.4);
  const brake = glowMat(0xff1a1a, 2.1);
  const head = glowMat(0xfff4dd, 2.2);
  const root = new Group();
  const chassis = new Group();
  root.add(chassis);
  const sections = kind === 'gt-x' ? supercarSections() : kind === 'interceptor' ? interceptorSections() : sedanSections();
  chassis.add(loftMesh(sections, paint));
  const length = kind === 'sedan' ? 1.85 : 2.15;
  const cabinZ = kind === 'interceptor' ? -0.1 : 0.05;
  const glassH = kind === 'interceptor' ? 0.55 : 0.48;
  const shield = new Mesh(new BoxGeometry(1.15, glassH, 0.06), GLASS);
  shield.position.set(0, kind === 'interceptor' ? 1.05 : 0.92, cabinZ + 0.45);
  shield.rotation.x = kind === 'interceptor' ? -0.42 : -0.58;
  const sideL = new Mesh(new PlaneGeometry(0.9, 0.32), GLASS);
  sideL.position.set(0.78, kind === 'interceptor' ? 1.05 : 0.92, cabinZ);
  sideL.rotation.y = Math.PI / 2;
  const sideR = sideL.clone();
  sideR.position.x = -0.78;
  sideR.rotation.y = -Math.PI / 2;
  chassis.add(shield, sideL, sideR);
  const interior = new Mesh(new BoxGeometry(0.9, 0.28, 0.8), new MeshStandardMaterial({ color: 0x07080c, roughness: 1 }));
  interior.position.set(0, 0.78, cabinZ);
  chassis.add(interior);
  const hlGeo = new BoxGeometry(0.42, 0.07, 0.05);
  const hlL = new Mesh(hlGeo, head);
  hlL.position.set(0.48, 0.5, length);
  const hlR = hlL.clone();
  hlR.position.x = -0.48;
  const tail = new Mesh(new BoxGeometry(1.55, 0.08, 0.05), brake);
  tail.position.set(0, 0.58, -length);
  chassis.add(hlL, hlR, tail);
  const skirt = new Mesh(new BoxGeometry(1.7, 0.06, 0.12), paint);
  skirt.position.set(0, 1.02, -length + 0.05);
  const strutL = new Mesh(new BoxGeometry(0.06, 0.28, 0.08), paint);
  strutL.position.set(-0.45, 0.86, -length + 0.1);
  const strutR = strutL.clone();
  strutR.position.x = 0.45;
  if (kind !== 'sedan') chassis.add(skirt, strutL, strutR);
  const glow = new Mesh(new BoxGeometry(1.5, 0.04, 3.2), under);
  glow.position.set(0, 0.18, 0);
  chassis.add(glow);
  const exL = new Mesh(new CylinderGeometry(0.06, 0.07, 0.2, 8), new MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.3 }));
  exL.rotation.x = Math.PI / 2;
  exL.position.set(-0.28, 0.32, -length - 0.02);
  const exR = exL.clone();
  exR.position.x = 0.28;
  chassis.add(exL, exR);
  const nitroMatL = glowMat(0x3dc7ff, 0);
  const nitroMatR = glowMat(0xff3ec8, 0);
  const nL = new Mesh(new ConeGeometry(0.1, 0.7, 8), nitroMatL);
  nL.rotation.x = -Math.PI / 2;
  nL.position.set(-0.28, 0.32, -length - 0.35);
  const nR = new Mesh(new ConeGeometry(0.1, 0.7, 8), nitroMatR);
  nR.rotation.x = -Math.PI / 2;
  nR.position.set(0.28, 0.32, -length - 0.35);
  nL.visible = false;
  nR.visible = false;
  chassis.add(nL, nR);
  const radius = 0.34;
  const wz = kind === 'sedan' ? 1.15 : 1.32;
  const wx = 0.92;
  const wheels = [wheel(radius), wheel(radius), wheel(radius), wheel(radius)];
  const spots: [number, number, number][] = [
    [wx, radius, wz],
    [-wx, radius, wz],
    [wx, radius, -wz],
    [-wx, radius, -wz],
  ];
  wheels.forEach((w, i) => {
    w.pivot.position.set(spots[i][0], spots[i][1], spots[i][2]);
    chassis.add(w.pivot);
  });
  const lightSpots: SpotLight[] = [];
  if (withLights) {
    const target = new Object3D();
    target.position.set(0, 0.4, 18);
    chassis.add(target);
    for (const x of [0.45, -0.45]) {
      const spot = new SpotLight(0xfff3d6, 0, 58, 0.46, 0.5, 1.4);
      spot.position.set(x, 0.55, length - 0.1);
      spot.target = target;
      spot.castShadow = false;
      chassis.add(spot);
      lightSpots.push(spot);
    }
  }
  let barRed: MeshStandardMaterial | null = null;
  let barBlue: MeshStandardMaterial | null = null;
  if (kind === 'interceptor') {
    barRed = glowMat(0xff2040, 2);
    barBlue = glowMat(0x2f6bff, 2);
    const red = new Mesh(new BoxGeometry(0.42, 0.1, 0.22), barRed);
    red.position.set(-0.28, 1.4, -0.05);
    const blue = new Mesh(new BoxGeometry(0.42, 0.1, 0.22), barBlue);
    blue.position.set(0.28, 1.4, -0.05);
    const housing = new Mesh(new BoxGeometry(1.05, 0.08, 0.28), new MeshStandardMaterial({ color: 0x111111, roughness: 0.4, metalness: 0.6 }));
    housing.position.set(0, 1.34, -0.05);
    chassis.add(housing, red, blue);
    const push = new Mesh(new BoxGeometry(1.3, 0.16, 0.12), new MeshStandardMaterial({ color: 0xcfd6df, metalness: 0.85, roughness: 0.25 }));
    push.position.set(0, 0.42, length + 0.08);
    chassis.add(push);
  }
  return {
    root,
    chassis,
    paint,
    underglow: under,
    brake,
    head,
    spots: lightSpots,
    nitro: [nL, nR],
    kind: 'car',
    setPaint(preset) {
      paint.color.set(preset.paint);
      paint.metalness = preset.metalness;
      paint.roughness = preset.roughness;
      paint.clearcoat = preset.clearcoat;
      under.color.set(preset.underglow);
      under.emissive.set(preset.underglow);
    },
    setSteer(angle) {
      wheels[0].pivot.rotation.y = angle;
      wheels[1].pivot.rotation.y = angle;
    },
    addSpin(delta) {
      for (const w of wheels) w.spin.rotation.x += delta;
    },
    setBrake(on) {
      brake.emissiveIntensity = on ? 7 : 1.6;
    },
    setLights(on, spotIntensity) {
      head.emissiveIntensity = on ? 6.5 : 0.35;
      for (const spot of lightSpots) spot.intensity = on ? spotIntensity : 0;
    },
    setNitro(amount) {
      const show = amount > 0.05;
      nL.visible = show;
      nR.visible = show;
      const len = 0.4 + amount * 1.5;
      nL.scale.set(1, len, 1);
      nR.scale.set(1, len, 1);
      nitroMatL.emissiveIntensity = show ? 8 : 0;
      nitroMatR.emissiveIntensity = show ? 8 : 0;
    },
    setLightbar(time, active) {
      if (!barRed || !barBlue) return;
      if (!active) {
        barRed.emissiveIntensity = 0.2;
        barBlue.emissiveIntensity = 0.2;
        return;
      }
      const phase = Math.sin(time * 18);
      barRed.emissiveIntensity = phase > 0 ? 9 : 0.3;
      barBlue.emissiveIntensity = phase > 0 ? 0.3 : 9;
    },
  };
}

function createBike(withLights: boolean): CarVisual {
  const paint = paintMaterial(0x5ce8ff);
  const under = glowMat(0x22fff0, 2.8);
  const brake = glowMat(0xff2244, 1.4);
  const head = glowMat(0xfff6e4, 1.2);
  const root = new Group();
  const chassis = new Group();
  root.add(chassis);
  const frame = new Mesh(new BoxGeometry(0.28, 0.18, 1.7), paint);
  frame.position.set(0, 0.62, 0);
  frame.castShadow = true;
  const tank = new Mesh(new BoxGeometry(0.32, 0.22, 0.55), paint);
  tank.position.set(0, 0.78, 0.25);
  tank.castShadow = true;
  const seat = new Mesh(new BoxGeometry(0.28, 0.1, 0.5), new MeshStandardMaterial({ color: 0x141414, roughness: 0.8 }));
  seat.position.set(0, 0.78, -0.25);
  chassis.add(frame, tank, seat);
  const glow = new Mesh(new BoxGeometry(0.36, 0.04, 1.5), under);
  glow.position.set(0, 0.28, 0);
  chassis.add(glow);
  const nose = new Mesh(new BoxGeometry(0.16, 0.08, 0.08), head);
  nose.position.set(0, 0.7, 0.95);
  const tail = new Mesh(new BoxGeometry(0.22, 0.06, 0.05), brake);
  tail.position.set(0, 0.7, -0.9);
  chassis.add(nose, tail);
  const rider = new Group();
  const torso = new Mesh(new BoxGeometry(0.32, 0.42, 0.22), new MeshStandardMaterial({ color: 0x1a1230, roughness: 0.6, metalness: 0.2 }));
  torso.position.set(0, 1.05, -0.12);
  torso.rotation.x = 0.5;
  const headMesh = new Mesh(new BoxGeometry(0.18, 0.2, 0.2), new MeshStandardMaterial({ color: 0x0e0e12, roughness: 0.4, metalness: 0.5 }));
  headMesh.position.set(0, 1.32, 0.05);
  const visor = new Mesh(new BoxGeometry(0.16, 0.06, 0.05), glowMat(0x39fff2, 3));
  visor.position.set(0, 1.34, 0.14);
  rider.add(torso, headMesh, visor);
  chassis.add(rider);
  const front = wheel(0.34);
  const rear = wheel(0.34);
  front.pivot.position.set(0, 0.34, 0.78);
  rear.pivot.position.set(0, 0.34, -0.72);
  chassis.add(front.pivot, rear.pivot);
  const fork = new Mesh(new BoxGeometry(0.06, 0.4, 0.06), new MeshStandardMaterial({ color: 0xdddddd, metalness: 0.8, roughness: 0.3 }));
  fork.position.set(0, 0.55, 0.78);
  chassis.add(fork);
  const nitroMat = glowMat(0xff3ec8, 0);
  const flame = new Mesh(new ConeGeometry(0.08, 0.55, 8), nitroMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0.42, -1.15);
  flame.visible = false;
  chassis.add(flame);
  const spots: SpotLight[] = [];
  if (withLights) {
    const target = new Object3D();
    target.position.set(0, 0.4, 14);
    chassis.add(target);
    const spot = new SpotLight(0xfff3d6, 0, 48, 0.4, 0.55, 1.4);
    spot.position.set(0, 0.72, 0.9);
    spot.target = target;
    chassis.add(spot);
    spots.push(spot);
  }
  return {
    root,
    chassis,
    paint,
    underglow: under,
    brake,
    head,
    spots,
    nitro: [flame],
    kind: 'bike',
    setPaint(preset) {
      paint.color.set(preset.paint);
      paint.metalness = preset.metalness;
      paint.roughness = preset.roughness;
      paint.clearcoat = preset.clearcoat;
      under.color.set(preset.underglow);
      under.emissive.set(preset.underglow);
    },
    setSteer(angle) {
      front.pivot.rotation.y = angle * 0.8;
    },
    addSpin(delta) {
      front.spin.rotation.x += delta;
      rear.spin.rotation.x += delta;
    },
    setBrake(on) {
      brake.emissiveIntensity = on ? 6 : 1.2;
    },
    setLights(on, spotIntensity) {
      head.emissiveIntensity = on ? 6 : 0.3;
      for (const spot of spots) spot.intensity = on ? spotIntensity : 0;
    },
    setNitro(amount) {
      flame.visible = amount > 0.05;
      flame.scale.set(1, 0.5 + amount * 1.6, 1);
      nitroMat.emissiveIntensity = amount > 0.05 ? 8 : 0;
    },
    setLightbar() {},
  };
}

export function createAvatar(): { root: Group; chute: Group } {
  const root = new Group();
  const body = new Mesh(new BoxGeometry(0.42, 0.7, 0.26), new MeshStandardMaterial({ color: 0x161222, roughness: 0.55, metalness: 0.25 }));
  body.position.y = 0.85;
  body.castShadow = true;
  const head = new Mesh(new BoxGeometry(0.24, 0.26, 0.24), new MeshStandardMaterial({ color: 0xf2e6d4, roughness: 0.6 }));
  head.position.y = 1.38;
  const visor = new Mesh(new BoxGeometry(0.22, 0.08, 0.06), glowMat(0x39fff2, 2.5));
  visor.position.set(0, 1.4, 0.12);
  const legL = new Mesh(new BoxGeometry(0.14, 0.45, 0.16), new MeshStandardMaterial({ color: 0x111118, roughness: 0.7 }));
  legL.position.set(-0.1, 0.28, 0);
  const legR = legL.clone();
  legR.position.x = 0.1;
  root.add(body, head, visor, legL, legR);
  const chute = new Group();
  const colors = [0xff3d8a, 0x39fff2, 0xf0c14a, 0x7a5cff, 0xff4d4d, 0x2ee59d];
  for (let i = 0; i < 6; i++) {
    const panel = new Mesh(new PlaneGeometry(0.85, 1.15), glowMat(colors[i], 1.4));
    const a = (i / 6) * Math.PI * 2;
    panel.position.set(Math.sin(a) * 0.7, 2.55, Math.cos(a) * 0.55);
    panel.lookAt(Math.sin(a) * 2, 2.2, Math.cos(a) * 2);
    chute.add(panel);
  }
  const canopy = new Mesh(new BoxGeometry(2.6, 0.08, 2.2), new MeshStandardMaterial({ color: 0xff4f9a, emissive: 0xff2f86, emissiveIntensity: 0.8, roughness: 0.35 }));
  canopy.position.y = 3.05;
  chute.add(canopy);
  chute.visible = false;
  root.add(chute);
  return { root, chute };
}

export function createHelicopter(): { root: Group; rotor: Group; tailRotor: Group; cone: Mesh; target: Object3D; spot: SpotLight } {
  const root = new Group();
  const body = new Mesh(new BoxGeometry(1.5, 0.7, 3.4), new MeshStandardMaterial({ color: 0x1b2438, metalness: 0.6, roughness: 0.35 }));
  body.castShadow = true;
  const nose = new Mesh(new BoxGeometry(1.1, 0.5, 0.8), GLASS);
  nose.position.set(0, 0.05, 1.5);
  const boom = new Mesh(new BoxGeometry(0.28, 0.28, 2.4), new MeshStandardMaterial({ color: 0x121826, metalness: 0.5, roughness: 0.4 }));
  boom.position.set(0, 0.15, -2.4);
  const tail = new Mesh(new BoxGeometry(0.15, 0.7, 0.4), new MeshStandardMaterial({ color: 0xd8dee8, metalness: 0.4, roughness: 0.4 }));
  tail.position.set(0, 0.45, -3.5);
  root.add(body, nose, boom, tail);
  const rotor = new Group();
  for (let i = 0; i < 4; i++) {
    const blade = new Mesh(new BoxGeometry(4.6, 0.04, 0.18), new MeshStandardMaterial({ color: 0x222222, roughness: 0.4 }));
    blade.rotation.y = (i / 4) * Math.PI;
    rotor.add(blade);
  }
  const disc = new Mesh(new CylinderGeometry(2.1, 2.1, 0.02, 20), new MeshStandardMaterial({ color: 0x99aabb, transparent: true, opacity: 0.18, depthWrite: false }));
  rotor.add(disc);
  rotor.position.y = 0.55;
  root.add(rotor);
  const tailRotor = new Group();
  const t1 = new Mesh(new BoxGeometry(0.9, 0.04, 0.1), new MeshStandardMaterial({ color: 0x222222 }));
  const t2 = t1.clone();
  t2.rotation.z = Math.PI / 2;
  tailRotor.add(t1, t2);
  tailRotor.position.set(0.2, 0.45, -3.5);
  tailRotor.rotation.z = Math.PI / 2;
  root.add(tailRotor);
  const coneMat = new MeshBasicMaterial({
    color: 0xd7e8ff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const cone = new Mesh(new CylinderGeometry(0.35, 3.2, 18, 16, 1, true), coneMat);
  cone.position.y = -9.2;
  cone.visible = false;
  root.add(cone);
  const target = new Object3D();
  const spot = new SpotLight(0xd6e6ff, 0, 180, 0.22, 0.45, 1.2);
  spot.position.set(0, -0.4, 0.4);
  spot.target = target;
  root.add(spot);
  root.add(target);
  return { root, rotor, tailRotor, cone, target, spot };
}

export function syncPaint(cars: CarVisual[], preset: PaintPreset): void {
  for (const car of cars) car.setPaint(preset);
}

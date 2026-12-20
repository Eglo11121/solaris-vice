import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { VehicleId } from '../sim/garage';
import { CarVisual, createCar } from './vehicles';

function glow(color: number, intensity: number): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.32,
    metalness: 0.08,
  });
}

function paintMat(color: number): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color,
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.2,
  });
}

function wheel(radius: number, width = 0.26): Mesh {
  const tire = new Mesh(
    new CylinderGeometry(radius, radius, width, 14),
    new MeshStandardMaterial({ color: 0x141414, roughness: 0.86 }),
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  return tire;
}

function addWheels(chassis: Group, wx: number, wz: number, radius: number): Mesh[] {
  const spots: [number, number][] = [
    [wx, wz],
    [-wx, wz],
    [wx, -wz],
    [-wx, -wz],
  ];
  return spots.map(([x, z]) => {
    const w = wheel(radius);
    w.position.set(x, radius, z);
    chassis.add(w);
    return w;
  });
}

function baseVisual(
  paint: MeshPhysicalMaterial,
  under: MeshStandardMaterial,
  brake: MeshStandardMaterial,
  head: MeshStandardMaterial,
  extras: Partial<CarVisual> = {},
): CarVisual {
  const root = new Group();
  const chassis = new Group();
  root.add(chassis);
  const visual: CarVisual = {
    root,
    chassis,
    paint,
    underglow: under,
    brake,
    head,
    spots: [],
    nitro: [],
    kind: 'car',
    setPaint(preset) {
      paint.color.set(preset.paint);
      paint.metalness = preset.metalness;
      paint.roughness = preset.roughness;
      paint.clearcoat = preset.clearcoat;
      under.color.set(preset.underglow);
      under.emissive.set(preset.underglow);
    },
    setSteer() {},
    addSpin() {},
    setBrake(on) {
      brake.emissiveIntensity = on ? 7 : 1.5;
    },
    setLights(on) {
      head.emissiveIntensity = on ? 6.2 : 0.4;
    },
    setNitro() {},
    setLightbar() {},
    ...extras,
  };
  return visual;
}

function lamps(chassis: Group, head: MeshStandardMaterial, brake: MeshStandardMaterial, z: number, y: number, x = 0.55): void {
  const hlL = new Mesh(new BoxGeometry(0.38, 0.08, 0.06), head);
  hlL.position.set(x, y, z);
  const hlR = hlL.clone();
  hlR.position.x = -x;
  const tail = new Mesh(new BoxGeometry(x * 2.2, 0.08, 0.05), brake);
  tail.position.set(0, y, -z);
  chassis.add(hlL, hlR, tail);
}

function createVolt(kind: 'volt-sedan' | 'volt-roadster'): CarVisual {
  const paint = paintMat(kind === 'volt-sedan' ? 0xdde4ee : 0xff3355);
  const under = glow(0x7af6ff, 2.2);
  const brake = glow(0xff1a1a, 1.5);
  const head = glow(0xf4fbff, 1.3);
  const vis = baseVisual(paint, under, brake, head);
  const body = new Mesh(new BoxGeometry(1.82, kind === 'volt-sedan' ? 0.52 : 0.42, 4.15), paint);
  body.position.y = 0.52;
  body.castShadow = true;
  const cabin = new Mesh(
    new BoxGeometry(1.5, kind === 'volt-sedan' ? 0.42 : 0.22, kind === 'volt-sedan' ? 1.9 : 1.2),
    new MeshPhysicalMaterial({ color: 0x101820, metalness: 0.7, roughness: 0.08, transparent: true, opacity: 0.55 }),
  );
  cabin.position.set(0, kind === 'volt-sedan' ? 0.92 : 0.78, -0.15);
  const nose = new Mesh(new BoxGeometry(1.7, 0.16, 0.7), paint);
  nose.position.set(0, 0.42, 1.85);
  vis.chassis.add(body, cabin, nose);
  const glowBar = new Mesh(new BoxGeometry(1.55, 0.04, 3.4), under);
  glowBar.position.y = 0.2;
  vis.chassis.add(glowBar);
  lamps(vis.chassis, head, brake, 2.1, 0.5, 0.58);
  addWheels(vis.chassis, 0.86, 1.28, 0.33);
  return vis;
}

function createHauler(): CarVisual {
  const paint = paintMat(0xb8c0c8);
  const under = glow(0x39fff2, 2.4);
  const brake = glow(0xff2244, 1.5);
  const head = glow(0xfff4dd, 1.4);
  const vis = baseVisual(paint, under, brake, head);
  vis.kind = 'car';
  const cab = new Mesh(new BoxGeometry(1.9, 0.85, 1.7), paint);
  cab.position.set(0, 0.95, 0.85);
  cab.castShadow = true;
  const bed = new Mesh(new BoxGeometry(1.95, 0.55, 2.3), paint);
  bed.position.set(0, 0.72, -1.15);
  const wedge = new Mesh(new BoxGeometry(1.85, 0.18, 0.7), paint);
  wedge.position.set(0, 0.62, 1.85);
  wedge.rotation.x = -0.35;
  const bar = new Mesh(new BoxGeometry(1.7, 0.08, 0.18), glow(0x9af7ff, 4));
  bar.position.set(0, 1.42, 0.85);
  vis.chassis.add(cab, bed, wedge, bar);
  lamps(vis.chassis, head, brake, 2.15, 0.62, 0.62);
  addWheels(vis.chassis, 0.95, 1.35, 0.4);
  return vis;
}

function createHyperion(): CarVisual {
  const paint = paintMat(0xffc857);
  const under = glow(0xff4fd8, 2.6);
  const brake = glow(0xff1a1a, 1.6);
  const head = glow(0xffffff, 1.5);
  const vis = baseVisual(paint, under, brake, head);
  const hull = new Mesh(new BoxGeometry(1.95, 0.32, 4.4), paint);
  hull.position.y = 0.4;
  hull.castShadow = true;
  const canopy = new Mesh(new BoxGeometry(1.1, 0.28, 1.3), new MeshPhysicalMaterial({ color: 0x081018, metalness: 0.8, roughness: 0.06, transparent: true, opacity: 0.6 }));
  canopy.position.set(0, 0.68, 0.1);
  const blade = new Mesh(new BoxGeometry(1.9, 0.05, 0.12), glow(0x39fff2, 5));
  blade.position.set(0, 0.38, 2.15);
  vis.chassis.add(hull, canopy, blade);
  lamps(vis.chassis, head, brake, 2.2, 0.4, 0.7);
  addWheels(vis.chassis, 0.92, 1.4, 0.32);
  return vis;
}

function createMagnum(): CarVisual {
  const paint = paintMat(0xff6a1a);
  const under = glow(0xffb703, 2);
  const brake = glow(0xff1a1a, 1.5);
  const head = glow(0xfff1c2, 1.3);
  const vis = baseVisual(paint, under, brake, head);
  const body = new Mesh(new BoxGeometry(1.88, 0.5, 4.5), paint);
  body.position.y = 0.55;
  body.castShadow = true;
  const hood = new Mesh(new BoxGeometry(1.7, 0.16, 1.5), paint);
  hood.position.set(0, 0.82, 1.2);
  const cabin = new Mesh(new BoxGeometry(1.55, 0.42, 1.4), paint);
  cabin.position.set(0, 0.98, -0.35);
  vis.chassis.add(body, hood, cabin);
  lamps(vis.chassis, head, brake, 2.25, 0.55, 0.6);
  addWheels(vis.chassis, 0.9, 1.4, 0.36);
  return vis;
}

function createSuv(): CarVisual {
  const paint = paintMat(0x1c2433);
  const under = glow(0x7a5cff, 2.1);
  const brake = glow(0xff2244, 1.5);
  const head = glow(0xfff6e4, 1.3);
  const vis = baseVisual(paint, under, brake, head);
  const body = new Mesh(new BoxGeometry(1.95, 0.95, 4.3), paint);
  body.position.y = 0.95;
  body.castShadow = true;
  const roof = new Mesh(new BoxGeometry(1.7, 0.08, 0.2), glow(0xf0c15a, 3.2));
  roof.position.set(0, 1.48, 0.2);
  vis.chassis.add(body, roof);
  lamps(vis.chassis, head, brake, 2.15, 0.85, 0.65);
  addWheels(vis.chassis, 0.95, 1.35, 0.42);
  return vis;
}

function createTruck(semi: boolean): CarVisual {
  const paint = paintMat(semi ? 0x2a3344 : 0x3d4a3a);
  const under = glow(0xff8a3c, 1.8);
  const brake = glow(0xff2244, 1.5);
  const head = glow(0xfff4dd, 1.5);
  const vis = baseVisual(paint, under, brake, head);
  const cab = new Mesh(new BoxGeometry(2.05, 1.45, 1.8), paint);
  cab.position.set(0, 1.25, semi ? 2.1 : 1.3);
  cab.castShadow = true;
  const box = new Mesh(new BoxGeometry(2.15, semi ? 1.7 : 1.5, semi ? 5.4 : 3.4), paint);
  box.position.set(0, semi ? 1.45 : 1.3, semi ? -1.5 : -1.1);
  box.castShadow = true;
  vis.chassis.add(cab, box);
  lamps(vis.chassis, head, brake, semi ? 3.05 : 2.2, 1.05, 0.7);
  addWheels(vis.chassis, 1.0, semi ? 2.3 : 1.5, 0.46);
  if (semi) {
    const rear = wheel(0.46, 0.3);
    rear.position.set(1.0, 0.46, -3.3);
    const rear2 = rear.clone();
    rear2.position.x = -1.0;
    vis.chassis.add(rear, rear2);
  }
  return vis;
}

function createSaucer(): CarVisual {
  const paint = paintMat(0xc5d0dc);
  paint.metalness = 0.92;
  paint.roughness = 0.16;
  const under = glow(0x39fff2, 3.4);
  const brake = glow(0xff4fd8, 2);
  const head = glow(0xffffff, 2);
  const vis = baseVisual(paint, under, brake, head);
  vis.kind = 'car';
  const disc = new Mesh(new CylinderGeometry(2.15, 2.35, 0.38, 28), paint);
  disc.position.y = 0.7;
  disc.castShadow = true;
  const dome = new Mesh(new SphereGeometry(0.85, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new MeshPhysicalMaterial({
    color: 0x9af7ff,
    metalness: 0.2,
    roughness: 0.05,
    transparent: true,
    opacity: 0.55,
    emissive: 0x39fff2,
    emissiveIntensity: 0.6,
  }));
  dome.position.y = 0.88;
  const ring = new Mesh(new TorusGeometry(1.7, 0.08, 8, 28), under);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.48;
  vis.chassis.add(disc, dome, ring);
  vis.setNitro = (amount) => {
    under.emissiveIntensity = 3.4 + amount * 4;
  };
  return vis;
}

function createFlyerCar(): CarVisual {
  const paint = paintMat(0x5ce8ff);
  const under = glow(0xff4fd8, 2.8);
  const brake = glow(0xff2244, 1.5);
  const head = glow(0xffffff, 1.6);
  const vis = baseVisual(paint, under, brake, head);
  const hull = new Mesh(new BoxGeometry(1.7, 0.38, 4.1), paint);
  hull.position.y = 0.55;
  hull.castShadow = true;
  const canopy = new Mesh(new BoxGeometry(1.05, 0.32, 1.4), new MeshPhysicalMaterial({ color: 0x071018, metalness: 0.8, roughness: 0.06, transparent: true, opacity: 0.55 }));
  canopy.position.set(0, 0.86, 0.15);
  const wingL = new Mesh(new BoxGeometry(1.5, 0.06, 0.7), paint);
  wingL.position.set(1.35, 0.58, -0.2);
  const wingR = wingL.clone();
  wingR.position.x = -1.35;
  const thrL = new Mesh(new ConeGeometry(0.16, 0.55, 10), glow(0x7af6ff, 4));
  thrL.rotation.x = Math.PI / 2;
  thrL.position.set(0.55, 0.42, -2.15);
  const thrR = thrL.clone();
  thrR.position.x = -0.55;
  vis.chassis.add(hull, canopy, wingL, wingR, thrL, thrR);
  vis.nitro = [thrL, thrR];
  lamps(vis.chassis, head, brake, 2.05, 0.52, 0.52);
  addWheels(vis.chassis, 0.82, 1.25, 0.3);
  vis.setNitro = (amount) => {
    const on = amount > 0.05;
    thrL.scale.setScalar(on ? 1.2 : 1);
    thrR.scale.setScalar(on ? 1.2 : 1);
  };
  return vis;
}

export function createVehicleVisual(id: VehicleId, withLights = false): CarVisual {
  if (id === 'gt-x' || id === 'interceptor' || id === 'cyber-bike') {
    return createCar(id === 'cyber-bike' ? 'bike' : id, withLights);
  }
  if (id === 'volt-sedan' || id === 'volt-roadster') return createVolt(id);
  if (id === 'cyber-hauler') return createHauler();
  if (id === 'hyperion') return createHyperion();
  if (id === 'magnum') return createMagnum();
  if (id === 'lumen-suv') return createSuv();
  if (id === 'harbor-semi') return createTruck(true);
  if (id === 'dock-cargo') return createTruck(false);
  if (id === 'solaris-saucer') return createSaucer();
  return createFlyerCar();
}

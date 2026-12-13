import * as THREE from "three";
import type { Snapshot, VehicleSnap } from "../engine/session";
import { CLASSES } from "./motion";

interface CarRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  fronts: THREE.Object3D[];
  head: THREE.MeshStandardMaterial;
  tail: THREE.MeshStandardMaterial;
  bar: THREE.MeshStandardMaterial | null;
}

interface Walker {
  group: THREE.Group;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
}

export interface ActorView {
  update: (snap: Snapshot, dt: number) => void;
}

export function createActors(scene: THREE.Scene, snap: Snapshot): ActorView {
  const cars = new Map<string, CarRig>();
  for (const vehicle of snap.vehicles) cars.set(vehicle.id, buildCar(scene, vehicle));

  const people = new Map<string, Walker>();
  for (const ped of snap.pedestrians) people.set(ped.id, buildWalker(scene, ped.color, 1));
  const player = buildWalker(scene, 0xff2bd6, 1.05);

  const spot = new THREE.SpotLight(0xfff3cc, 0, 46, 0.48, 0.55, 1.15);
  scene.add(spot, spot.target);
  let spin = 0;

  return {
    update(next, dt) {
      spin += dt;
      for (const vehicle of next.vehicles) {
        const rig = cars.get(vehicle.id);
        if (!rig) continue;
        rig.group.visible = vehicle.active;
        rig.group.position.set(vehicle.x, vehicle.y, vehicle.z);
        rig.group.rotation.y = -vehicle.heading;
        const roll = vehicle.speed * dt * 1.4;
        for (const wheel of rig.wheels) wheel.rotateZ(roll);
        for (const front of rig.fronts) front.rotation.y = vehicle.steer * 0.32;
        const night = next.sky.night;
        rig.head.emissiveIntensity = vehicle.headlights ? 2.2 + night * 2 : 0.35;
        rig.tail.emissiveIntensity = vehicle.throttle < -0.2 || vehicle.skid > 0.45 ? 3.2 : 1.1;
        if (rig.bar) rig.bar.emissiveIntensity = vehicle.siren ? 0.3 + Math.abs(Math.sin(spin * 22)) * 3.4 : 0.15;
      }
      for (const ped of next.pedestrians) {
        const walker = people.get(ped.id);
        if (!walker) continue;
        walker.group.position.set(ped.x, ped.action === "down" ? 0.35 : 0, ped.z);
        walker.group.rotation.set(0, -ped.heading, ped.action === "down" ? 1.25 : 0);
        const swing = ped.action === "down" || ped.action === "idle" ? 0 : Math.sin(ped.walk * 6) * (ped.action === "flee" ? 0.8 : 0.45);
        walker.legs[0].rotation.z = swing;
        walker.legs[1].rotation.z = -swing;
        walker.arms[0].rotation.z = -swing;
        walker.arms[1].rotation.z = swing;
      }
      const body = player;
      body.group.position.set(next.player.x, next.player.onFoot ? next.player.y : next.player.y + 0.15, next.player.z);
      if (!next.player.onFoot) {
        const ride = next.vehicles.find((car) => car.occupied);
        if (ride) {
          body.group.position.set(
            ride.x - Math.cos(ride.heading) * 0.42,
            ride.y + 0.34,
            ride.z - Math.sin(ride.heading) * 0.42,
          );
        }
      }
      body.group.scale.setScalar(next.player.onFoot ? 1 : 0.78);
      body.group.rotation.y = -next.player.heading;
      const stride = next.player.onFoot ? Math.sin(next.player.walk * 7) * 0.55 : 0.15;
      body.legs[0].rotation.z = stride;
      body.legs[1].rotation.z = -stride;
      body.arms[0].rotation.z = -stride;
      body.arms[1].rotation.z = stride;
      body.group.visible = true;

      const ride = next.vehicles.find((car) => car.occupied);
      if (ride && !next.player.onFoot) {
        const hx = Math.cos(ride.heading);
        const hz = Math.sin(ride.heading);
        spot.position.set(ride.x + hx * 2.1, ride.y + 0.85, ride.z + hz * 2.1);
        spot.target.position.set(ride.x + hx * 22, ride.y + 0.4, ride.z + hz * 22);
        spot.intensity = next.sky.night > 0.45 ? 9 : next.sky.golden > 0.35 ? 2.4 : 0.35;
      } else {
        spot.intensity = 0;
      }
    },
  };
}

function buildCar(scene: THREE.Scene, vehicle: VehicleSnap): CarRig {
  const tune = CLASSES[vehicle.classId];
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: vehicle.color, roughness: 0.28, metalness: 0.74 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x07141c,
    roughness: 0.05,
    metalness: 0.9,
    transparent: true,
    opacity: 0.72,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.85, metalness: 0.1 });
  const bodyH = tune.height * (vehicle.classId === "buggy" ? 0.42 : 0.5);
  const body = new THREE.Mesh(new THREE.BoxGeometry(tune.length, bodyH, tune.width), paint);
  body.position.set(0, 0.32 + bodyH / 2, 0);
  body.castShadow = true;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(tune.length * (vehicle.classId === "hauler" ? 0.7 : 0.48), tune.height * 0.42, tune.width * 0.84),
    vehicle.classId === "buggy" ? paint : glass,
  );
  cabin.position.set(vehicle.classId === "hauler" ? -0.2 : -0.15, 0.32 + bodyH + tune.height * 0.16, 0);
  cabin.castShadow = true;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(tune.length * 1.005, bodyH * 0.18, tune.width * 0.16),
    new THREE.MeshStandardMaterial({ color: vehicle.accent, emissive: vehicle.accent, emissiveIntensity: 0.7, roughness: 0.4 }),
  );
  stripe.position.set(0, 0.32 + bodyH * 0.72, 0);
  group.add(body, cabin, stripe);

  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10);
  wheelGeo.rotateX(Math.PI / 2);
  const wheels: THREE.Object3D[] = [];
  const fronts: THREE.Object3D[] = [];
  const x = tune.length * 0.32;
  const z = tune.width * 0.48;
  [[x, z], [x, -z], [-x, z], [-x, -z]].forEach(([px, pz], index) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, 0.34, pz);
    const mesh = new THREE.Mesh(wheelGeo, rubber);
    mesh.castShadow = true;
    pivot.add(mesh);
    group.add(pivot);
    wheels.push(mesh);
    if (index < 2) fronts.push(pivot);
  });

  const head = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c2, emissiveIntensity: 1.5 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xff1133, emissiveIntensity: 1.2 });
  const headGeo = new THREE.BoxGeometry(0.12, 0.16, 0.34);
  const tailGeo = new THREE.BoxGeometry(0.1, 0.14, 0.32);
  for (const side of [1, -1]) {
    const lamp = new THREE.Mesh(headGeo, head);
    lamp.position.set(tune.length / 2, 0.32 + bodyH * 0.45, side * tune.width * 0.32);
    const rear = new THREE.Mesh(tailGeo, tail);
    rear.position.set(-tune.length / 2, 0.32 + bodyH * 0.45, side * tune.width * 0.34);
    group.add(lamp, rear);
  }
  let bar: THREE.MeshStandardMaterial | null = null;
  if (vehicle.kind === "police" || vehicle.classId === "interceptor") {
    bar = new THREE.MeshStandardMaterial({ color: 0x3d7dff, emissive: 0x2f6bff, emissiveIntensity: 0.4 });
    const lightbar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, tune.width * 0.7), bar);
    lightbar.position.set(0, 0.32 + bodyH + tune.height * 0.42, 0);
    group.add(lightbar);
  }
  scene.add(group);
  return { group, wheels, fronts, head, tail, bar };
}

function buildWalker(scene: THREE.Scene, color: number, scale: number): Walker {
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe6b594, roughness: 0.7 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42 * scale, 0.62 * scale, 0.26 * scale), cloth);
  torso.position.y = 1.05 * scale;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 10, 8), skin);
  head.position.y = 1.5 * scale;
  head.castShadow = true;
  const legs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.1 * scale, 0.74 * scale, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12 * scale, 0.7 * scale, 0.12 * scale), new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.8 }));
    leg.position.y = -0.35 * scale;
    leg.castShadow = true;
    legPivot.add(leg);
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.28 * scale, 1.28 * scale, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1 * scale, 0.48 * scale, 0.1 * scale), cloth);
    arm.position.y = -0.22 * scale;
    armPivot.add(arm);
    group.add(legPivot, armPivot);
    legs.push(legPivot);
    arms.push(armPivot);
  }
  group.add(torso, head);
  scene.add(group);
  return { group, legs, arms };
}

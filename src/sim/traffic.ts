import { clampDt, steerToward, wrapAngle } from './math';
import { Waypoint, isOnSidewalk, nearestRoadDistance } from './world';

export interface TrafficCar {
  id: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  route: number;
  waypoint: number;
  lane: number;
  color: number;
}

export interface Pedestrian {
  id: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  path: number;
  waypoint: number;
  scattering: boolean;
  shirt: number;
}

export interface PlayerProbe {
  x: number;
  z: number;
  speed: number;
}

const SHIRTS = [0x47d2ff, 0xff4f93, 0xffc857, 0xf4f1ea, 0x9b6bff];
const PAINTS = [0xf4f7fb, 0xff7a3c, 0x3ad1c5, 0xf0d7a2, 0xcfd6e6, 0xff4f8b, 0x8fd0ff, 0xe7e2d6];

export function createTraffic(count: number, routes: Waypoint[][]): TrafficCar[] {
  const cars: TrafficCar[] = [];
  if (!routes.length) return cars;
  for (let i = 0; i < count; i++) {
    const route = i % routes.length;
    const loop = routes[route];
    const waypoint = (i * 2) % loop.length;
    const wp = loop[waypoint];
    const lane = i % 2 === 0 ? 2.15 : -2.15;
    const next = loop[(waypoint + 1) % loop.length];
    const heading = Math.atan2(next.x - wp.x, next.z - wp.z);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);
    cars.push({
      id: i + 1,
      x: wp.x + rx * lane,
      z: wp.z + rz * lane,
      heading,
      speed: 11 + (i % 4),
      route,
      waypoint,
      lane,
      color: PAINTS[i % PAINTS.length],
    });
  }
  return cars;
}

export function createPedestrians(count: number, paths: Waypoint[][]): Pedestrian[] {
  const peds: Pedestrian[] = [];
  if (!paths.length) return peds;
  for (let i = 0; i < count; i++) {
    const path = i % paths.length;
    const loop = paths[path];
    const waypoint = i % loop.length;
    const wp = loop[waypoint];
    peds.push({
      id: i + 1,
      x: wp.x,
      z: wp.z,
      heading: 0,
      speed: 1.35,
      path,
      waypoint,
      scattering: false,
      shirt: SHIRTS[i % SHIRTS.length],
    });
  }
  return peds;
}

function offsetTarget(prev: Waypoint, next: Waypoint, lane: number): { x: number; z: number; heading: number } {
  const dx = next.x - prev.x;
  const dz = next.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  const dirx = dx / len;
  const dirz = dz / len;
  const rx = dirz;
  const rz = -dirx;
  return {
    x: next.x + rx * lane,
    z: next.z + rz * lane,
    heading: Math.atan2(dirx, dirz),
  };
}

export function stepTraffic(cars: TrafficCar[], routes: Waypoint[][], player: PlayerProbe, dtIn: number): void {
  const dt = clampDt(dtIn);
  for (const car of cars) {
    const route = routes[car.route];
    if (!route?.length) continue;
    const next = route[car.waypoint % route.length];
    const prev = route[(car.waypoint - 1 + route.length) % route.length];
    const target = offsetTarget(prev, next, car.lane);
    const dx = target.x - car.x;
    const dz = target.z - car.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.2) {
      car.waypoint = (car.waypoint + 1) % route.length;
      continue;
    }
    const desired = Math.atan2(dx, dz);
    car.heading = steerToward(car.heading, desired, 3.2 * dt);
    const playerDist = Math.hypot(player.x - car.x, player.z - car.z);
    const ahead = (player.x - car.x) * Math.sin(car.heading) + (player.z - car.z) * Math.cos(car.heading);
    let want = 12 + (car.id % 4);
    if (playerDist < 10 && ahead > 0 && ahead < 14) want = 4;
    car.speed += (want - car.speed) * Math.min(1, dt * 1.6);
    car.x += Math.sin(car.heading) * car.speed * dt;
    car.z += Math.cos(car.heading) * car.speed * dt;
    car.heading = wrapAngle(car.heading);
  }
}

export function stepPedestrians(peds: Pedestrian[], paths: Waypoint[][], player: PlayerProbe, dtIn: number): void {
  const dt = clampDt(dtIn);
  const sidewalkThreat = isOnSidewalk(player.x, player.z);
  for (const ped of peds) {
    const dist = Math.hypot(ped.x - player.x, ped.z - player.z);
    if (sidewalkThreat && dist < 14) {
      ped.scattering = true;
      let away = Math.atan2(ped.x - player.x, ped.z - player.z);
      if (dist < 0.2) away = ped.heading + Math.PI;
      ped.heading = away;
      ped.speed = 6.8;
      ped.x += Math.sin(ped.heading) * ped.speed * dt;
      ped.z += Math.cos(ped.heading) * ped.speed * dt;
      continue;
    }
    ped.scattering = false;
    const path = paths[ped.path];
    if (!path?.length) continue;
    const target = path[ped.waypoint % path.length];
    const dx = target.x - ped.x;
    const dz = target.z - ped.z;
    if (Math.hypot(dx, dz) < 1.2) {
      ped.waypoint = (ped.waypoint + 1) % path.length;
      continue;
    }
    ped.heading = Math.atan2(dx, dz);
    ped.speed = 1.4;
    ped.x += Math.sin(ped.heading) * ped.speed * dt;
    ped.z += Math.cos(ped.heading) * ped.speed * dt;
  }
}

export function trafficNearRoad(cars: TrafficCar[]): number {
  let worst = 0;
  for (const car of cars) worst = Math.max(worst, nearestRoadDistance(car.x, car.z));
  return worst;
}

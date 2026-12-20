import { describe, expect, it } from 'vitest';
import { buildPedPaths, buildTrafficRoutes, generateBuildings, isOnRoad, isOnSidewalk, ROAD_HALF } from './world';
import { createPedestrians, createTraffic, stepPedestrians, stepTraffic, trafficNearRoad } from './traffic';
import { isInInfield, sampleCircuit, startPose } from './circuit';

describe('Solaris Bay traffic and pedestrians', () => {
  it('keeps cruisers on the oval roadway as they follow the circuit', () => {
    const routes = buildTrafficRoutes();
    const cars = createTraffic(12, routes);
    const start = startPose();
    const player = { x: start.x, z: start.z, speed: 10 };
    for (let i = 0; i < 80; i++) stepTraffic(cars, routes, player, 0.05);
    expect(trafficNearRoad(cars)).toBeLessThanOrEqual(ROAD_HALF + 0.6);
    const moved = cars.some((c) => Math.hypot(c.x, c.z) > 1);
    expect(moved).toBe(true);
    for (const car of cars) expect(isOnRoad(car.x, car.z, 1.5)).toBe(true);
  });

  it('slows when the player is directly ahead', () => {
    const routes = buildTrafficRoutes();
    const cars = createTraffic(1, routes);
    const car = cars[0];
    car.x = 0;
    car.z = 0;
    car.heading = 0;
    car.speed = 16;
    car.waypoint = 1;
    stepTraffic(cars, routes, { x: 0, z: 8, speed: 0 }, 0.05);
    expect(car.speed).toBeLessThan(16);
  });

  it('scatters pedestrians off the trackside path and leaves them walking when the car stays on the road', () => {
    const paths = buildPedPaths();
    const peds = createPedestrians(4, paths);
    const ped = peds[0];
    const walk = paths[0][0];
    ped.x = walk.x;
    ped.z = walk.z;
    ped.scattering = false;
    expect(isOnSidewalk(ped.x, ped.z)).toBe(true);
    const player = { x: walk.x + 0.4, z: walk.z + 0.4, speed: 18 };
    expect(isOnSidewalk(player.x, player.z)).toBe(true);
    const start = Math.hypot(ped.x - player.x, ped.z - player.z);
    stepPedestrians(peds, paths, player, 0.05);
    expect(ped.scattering).toBe(true);
    expect(Math.hypot(ped.x - player.x, ped.z - player.z)).toBeGreaterThan(start);

    const calm = createPedestrians(1, paths)[0];
    const road = sampleCircuit(0.1);
    calm.x = paths[0][2].x;
    calm.z = paths[0][2].z;
    const before = { x: calm.x, z: calm.z };
    stepPedestrians([calm], paths, { x: road.x, z: road.z, speed: 20 }, 0.05);
    expect(isOnRoad(road.x, road.z)).toBe(true);
    expect(calm.scattering).toBe(false);
    expect(Math.hypot(calm.x - before.x, calm.z - before.z)).toBeGreaterThan(0);
  });

  it('keeps infield landmark footprints off the drive lanes', () => {
    const buildings = generateBuildings();
    expect(buildings.length).toBeGreaterThan(15);
    const names = buildings.map((b) => b.billboard).filter(Boolean);
    expect(names).toEqual(expect.arrayContaining(['SOLARIS BAY', 'LUMEN FM', 'VESPER', 'APEX', 'PALM PLAZA']));
    for (const b of buildings) {
      if (!isInInfield(b.x, b.z) && Math.hypot(b.x, b.z) > 130) continue;
      const corners = [
        [b.x - b.w / 2, b.z - b.d / 2],
        [b.x + b.w / 2, b.z - b.d / 2],
        [b.x - b.w / 2, b.z + b.d / 2],
        [b.x + b.w / 2, b.z + b.d / 2],
      ];
      for (const [x, z] of corners) expect(isOnRoad(x, z)).toBe(false);
    }
  });
});

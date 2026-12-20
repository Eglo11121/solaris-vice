import { describe, expect, it } from 'vitest';
import { PAINTS, VEHICLES, applyRam, cyclePaint, cycleVehicle, ramClearsBlock, vehicleByIndex } from './garage';
import { METRO, disembark, metroStations, sampleTrack, stepRide, stepTrain, trackLength, tryBoard } from './metro';
import { createPhotoOrbit, photoCameraOffset, stepPhotoOrbit } from './photo';
import { STUNT_COURSES, beginFlight, createAir, detectLaunch, scoreStunt, stepFlight, timeScale } from './stunts';
import {
  DEPLOY_HEIGHT,
  actionPrompt,
  createBody,
  elevatorPads,
  groundHeight,
  startElevator,
  stepTraversal,
} from './traversal';
import { generateBuildings } from './world';

const idleInput = { forward: 0, strafe: 0, sprint: false, jump: false, interact: false };

describe('Solaris Metro', () => {
  it('loops smoothly and wraps the train back to the start', () => {
    const length = trackLength();
    expect(length).toBeGreaterThan(400);
    let prev = sampleTrack(0);
    let maxGap = 0;
    for (let d = 2; d <= length; d += 2) {
      const pose = sampleTrack(d);
      maxGap = Math.max(maxGap, Math.hypot(pose.x - prev.x, pose.z - prev.z));
      expect(pose.y).toBe(METRO.y);
      prev = pose;
    }
    expect(maxGap).toBeLessThan(3);
    const closed = sampleTrack(length);
    const start = sampleTrack(0);
    expect(Math.hypot(closed.x - start.x, closed.z - start.z)).toBeLessThan(0.05);
    expect(stepTrain(length - 1, 2, 1)).toBeCloseTo(1, 4);
  });

  it('boards at a station, rides the loop, and disembarks at street level', () => {
    const stations = metroStations();
    expect(stations).toHaveLength(3);
    const ride = { boarded: false, distance: 0 };
    expect(tryBoard(ride, 0, 0)).toBe(false);
    const stop = stations[0];
    expect(tryBoard(ride, stop.groundX, stop.groundZ)).toBe(true);
    expect(ride.boarded).toBe(true);
    const before = ride.distance;
    const pose = stepRide(ride, 0.5);
    expect(ride.distance).not.toBe(before);
    expect(pose.y).toBe(METRO.y);
    const drop = disembark(ride);
    expect(ride.boarded).toBe(false);
    expect(drop.y).toBe(0);
    expect(drop.station.id).toBeTruthy();
    expect(Math.hypot(drop.x - drop.station.groundX, drop.z - drop.station.groundZ)).toBe(0);
  });
});

describe('rooftop elevators', () => {
  it('marks the three tallest towers and lifts the player onto the helipad', () => {
    const pads = elevatorPads();
    expect(pads.map((p) => p.name)).toEqual(['Solaris Tower', 'Palm Spire', 'Vesper Plaza']);
    const roofs = pads.map((p) => p.roof).sort((a, b) => b - a);
    const heights = generateBuildings().map((b) => b.h).sort((a, b) => b - a);
    expect(roofs[0]).toBe(heights[0]);
    expect(roofs[2]).toBeGreaterThan(heights[3]);
    const tower = pads[0];
    expect(Math.hypot(tower.entranceX - tower.x, tower.entranceZ - tower.z)).toBeGreaterThan(2);
    const body = createBody(tower.entranceX, tower.entranceZ);
    startElevator(body, tower, true);
    expect(body.mode).toBe('elevator');
    for (let i = 0; i < 80; i++) stepTraversal(body, idleInput, pads, 0.05);
    expect(body.mode).toBe('onfoot');
    expect(body.y).toBeCloseTo(tower.roof, 0);
    expect(groundHeight(body.x, body.y, body.z, pads)).toBe(tower.roof);
    startElevator(body, tower, false);
    for (let i = 0; i < 80; i++) stepTraversal(body, idleInput, pads, 0.05);
    expect(body.y).toBeCloseTo(0, 0);
    expect(body.mode).toBe('onfoot');
  });
});

describe('parachute glide', () => {
  it('deploys only in the air, glides, steers, and detaches on landing', () => {
    const grounded = createBody();
    stepTraversal(grounded, { ...idleInput, jump: true }, [], 0.05);
    expect(grounded.parachute).toBe(false);
    expect(grounded.vy).toBeGreaterThan(0);

    const body = createBody();
    body.mode = 'falling';
    body.y = 48;
    body.vy = -12;
    stepTraversal(body, { ...idleInput, jump: true }, [], 0.05);
    expect(body.mode).toBe('parachute');
    expect(body.parachute).toBe(true);
    expect(body.vy).toBeGreaterThan(-12);
    const fall = body.vy;
    stepTraversal(body, { ...idleInput, forward: 1, strafe: 1 }, [], 0.2);
    expect(body.vy).toBeGreaterThan(fall - 3);
    expect(Math.hypot(body.vx, body.vz)).toBeGreaterThan(0.4);
    expect(body.heading).not.toBe(0);

    body.y = 0;
    body.vy = -2;
    stepTraversal(body, idleInput, [], 0.05);
    expect(body.mode).toBe('onfoot');
    expect(body.parachute).toBe(false);
    expect(body.y).toBe(0);
  });

  it('prompts for the chute, the metro, and the elevator', () => {
    expect(
      actionPrompt({
        driving: false,
        speed: 0,
        nearCar: false,
        fallingHeight: DEPLOY_HEIGHT + 2,
        parachute: false,
        elevator: null,
        elevatorName: null,
        nearStation: false,
        stationName: null,
        onTrain: false,
        photo: false,
      }),
    ).toBe('SPACE — DEPLOY PARACHUTE');
    expect(
      actionPrompt({
        driving: false,
        speed: 0,
        nearCar: false,
        fallingHeight: 0,
        parachute: false,
        elevator: null,
        elevatorName: null,
        nearStation: true,
        stationName: 'Bay Terminal',
        onTrain: false,
        photo: false,
      }),
    ).toMatch(/BOARD BAY TERMINAL/);
    expect(
      actionPrompt({
        driving: true,
        speed: 0,
        nearCar: false,
        fallingHeight: 0,
        parachute: false,
        elevator: 'ground',
        elevatorName: 'Solaris Tower',
        nearStation: false,
        stationName: null,
        onTrain: false,
        photo: false,
      }),
    ).toMatch(/EXIT/);
  });
});

describe('stunt ramps', () => {
  it('places five courses and triggers slow-motion only on a fast launch', () => {
    expect(STUNT_COURSES.length).toBeGreaterThanOrEqual(4);
    expect(STUNT_COURSES.length).toBeLessThanOrEqual(5);
    const ramp = STUNT_COURSES[0];
    const at = (forward: number) => ({
      x: ramp.x + Math.sin(ramp.heading) * forward,
      z: ramp.z + Math.cos(ramp.heading) * forward,
    });
    const before = at(ramp.length - 0.4);
    const after = at(ramp.length + 0.8);
    const slow = detectLaunch(before.x, before.z, after.x, after.z, 12, ramp.heading);
    const fast = detectLaunch(before.x, before.z, after.x, after.z, 36, ramp.heading);
    expect(slow?.dramatic).toBe(false);
    expect(fast?.course.id).toBe(ramp.id);
    expect(fast?.dramatic).toBe(true);

    const air = createAir();
    beginFlight(air, ramp.x, ramp.z, ramp.heading, 36, ramp.heightAt(1), true);
    expect(timeScale(air)).toBeCloseTo(0.45);
    for (let i = 0; i < 40; i++) stepFlight(air, 0.05);
    expect(air.slowMo).toBe(0);
    expect(air.active).toBe(true);
    expect(timeScale(air)).toBe(1);

    air.y = 0.05;
    air.vy = -4;
    const award = stepFlight(air, 0.05);
    expect(award).not.toBeNull();
    expect(award!.dramatic).toBe(true);
    expect(award!.cash).toBeGreaterThan(80);
    expect(award!.distance).toBeGreaterThan(0);
    expect(air.active).toBe(false);
    expect(scoreStunt(40, 1.2, true).rep).toBe(2);
  });
});

describe('garage and photo mode', () => {
  it('cycles three handling profiles and six paint presets', () => {
    expect(VEHICLES.slice(0, 3).map((v) => v.name)).toEqual(['Solaris GT-X', 'Vesper Cyber-Bike', 'Apex Interceptor']);
    expect(VEHICLES.every((v) => v.unlocked)).toBe(true);
    expect(cycleVehicle(VEHICLES.length - 1)).toBe(0);
    const bike = vehicleByIndex(1);
    const gt = vehicleByIndex(0);
    const heavy = vehicleByIndex(2);
    expect(bike.tuning.accel).toBeGreaterThan(gt.tuning.accel);
    expect(bike.tuning.yawRate).toBeGreaterThan(gt.tuning.yawRate);
    expect(heavy.tuning.accel).toBeLessThan(gt.tuning.accel);
    expect(heavy.ram).toBe(true);
    expect(gt.ram).toBe(false);
    expect(ramClearsBlock(heavy, 28)).toBe(true);
    expect(ramClearsBlock(gt, 40)).toBe(false);
    const unit = { x: 0, z: 0, heading: 0, speed: 0 };
    applyRam(unit, 0, 30);
    expect(unit.z).toBeGreaterThan(4);
    expect(PAINTS).toHaveLength(6);
    expect(PAINTS.map((p) => p.name)).toEqual([
      'Miami Magenta',
      'Cyber Cyan',
      'Solar Gold',
      'Emerald Pulse',
      'Midnight Violet',
      'Crimson Flare',
    ]);
    for (const paint of PAINTS) {
      expect(paint.metalness).toBeCloseTo(0.78);
      expect(paint.roughness).toBeCloseTo(0.18);
      expect(paint.clearcoat).toBe(1);
    }
    expect(cyclePaint(5)).toBe(0);
  });

  it('orbits the photo camera without leaving a sane frame', () => {
    const orbit = createPhotoOrbit();
    stepPhotoOrbit(orbit, { yaw: 0.4, pitch: 2, zoom: -20 });
    expect(orbit.yaw).toBeCloseTo(1);
    expect(orbit.pitch).toBeLessThan(1.3);
    expect(orbit.distance).toBeGreaterThanOrEqual(3.5);
    const offset = photoCameraOffset(orbit);
    expect(offset.y).toBeGreaterThan(0);
    expect(Math.hypot(offset.x, offset.z)).toBeGreaterThan(1);
  });
});

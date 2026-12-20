import { clamp } from './math';

export const SLOW_MO_SCALE = 0.45;
export const SLOW_MO_SECONDS = 1.5;
export const AIR_GRAVITY = 13.5;

export interface StuntCourse {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Launch direction. 0 faces +Z. */
  heading: number;
  halfW: number;
  length: number;
  launchSpeed: number;
  /** Height in meters at t in 0..1 along the course. */
  heightAt: (t: number) => number;
}

function kicker(height: number): (t: number) => number {
  return (t) => height * t * t;
}

function overpass(t: number): number {
  if (t < 0.45) return (t / 0.45) * 5;
  if (t < 0.78) return 5;
  return 5 + ((t - 0.78) / 0.22) * 1.4;
}

export const STUNT_COURSES: StuntCourse[] = [
  {
    id: 'infield-north',
    name: 'Infield Kicker',
    x: -18,
    z: 22,
    heading: 0,
    halfW: 5,
    length: 16,
    launchSpeed: 22,
    heightAt: kicker(2.6),
  },
  {
    id: 'infield-south',
    name: 'Pit Launch',
    x: 18,
    z: -28,
    heading: Math.PI,
    halfW: 4.6,
    length: 16,
    launchSpeed: 20,
    heightAt: kicker(3.0),
  },
  {
    id: 'infield-east',
    name: 'East Bowl',
    x: 36,
    z: 6,
    heading: Math.PI / 2,
    halfW: 5,
    length: 18,
    launchSpeed: 24,
    heightAt: kicker(2.8),
  },
  {
    id: 'overpass',
    name: 'Infield Overpass',
    x: -8,
    z: -6,
    heading: Math.PI / 2,
    halfW: 5.2,
    length: 42,
    launchSpeed: 23,
    heightAt: overpass,
  },
  {
    id: 'infield-west',
    name: 'West Crest',
    x: -40,
    z: 4,
    heading: -Math.PI / 2,
    halfW: 5,
    length: 18,
    launchSpeed: 22,
    heightAt: kicker(2.7),
  },
];

export interface CourseContact {
  course: StuntCourse;
  /** 0 at the toe, 1 at the lip. */
  t: number;
  y: number;
  forward: number;
  side: number;
}

export function courseLocal(x: number, z: number, course: StuntCourse): { forward: number; side: number } {
  const dx = x - course.x;
  const dz = z - course.z;
  const forward = dx * Math.sin(course.heading) + dz * Math.cos(course.heading);
  const side = dx * Math.cos(course.heading) - dz * Math.sin(course.heading);
  return { forward, side };
}

export function courseContact(x: number, z: number, courses: StuntCourse[] = STUNT_COURSES): CourseContact | null {
  for (const course of courses) {
    const { forward, side } = courseLocal(x, z, course);
    if (forward < -0.5 || forward > course.length || Math.abs(side) > course.halfW) continue;
    const t = clamp(forward / course.length, 0, 1);
    return { course, t, y: course.heightAt(t), forward, side };
  }
  return null;
}

export function alignedWithCourse(heading: number, course: StuntCourse): boolean {
  const d = Math.cos(heading - course.heading);
  return d > 0.45;
}

export interface AirState {
  active: boolean;
  y: number;
  vy: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  slowMo: number;
  airTime: number;
  startX: number;
  startZ: number;
  dramatic: boolean;
}

export function createAir(): AirState {
  return {
    active: false,
    y: 0,
    vy: 0,
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    slowMo: 0,
    airTime: 0,
    startX: 0,
    startZ: 0,
    dramatic: false,
  };
}

export function timeScale(air: AirState): number {
  return air.active && air.dramatic && air.slowMo > 0.02 ? SLOW_MO_SCALE : 1;
}

export interface LaunchResult {
  launched: boolean;
  dramatic: boolean;
}

/** True when the segment crosses the lip going forward, fast and aligned. */
export function detectLaunch(
  prevX: number,
  prevZ: number,
  x: number,
  z: number,
  speed: number,
  heading: number,
  courses: StuntCourse[] = STUNT_COURSES,
): { course: StuntCourse; dramatic: boolean } | null {
  for (const course of courses) {
    const prev = courseLocal(prevX, prevZ, course);
    const next = courseLocal(x, z, course);
    const inside = Math.abs(next.side) <= course.halfW && Math.abs(prev.side) <= course.halfW + 1;
    const crossed = prev.forward <= course.length && next.forward > course.length;
    if (!inside || !crossed) continue;
    if (!alignedWithCourse(heading, course)) continue;
    return { course, dramatic: speed >= course.launchSpeed };
  }
  return null;
}

export function beginFlight(air: AirState, x: number, z: number, heading: number, speed: number, y: number, dramatic: boolean): void {
  air.active = true;
  air.x = x;
  air.z = z;
  air.heading = heading;
  air.speed = speed;
  air.y = y;
  air.vy = dramatic ? Math.min(24, 7 + speed * 0.38) : Math.max(1.5, speed * 0.12);
  air.slowMo = dramatic ? SLOW_MO_SECONDS : 0;
  air.airTime = 0;
  air.startX = x;
  air.startZ = z;
  air.dramatic = dramatic;
}

export interface StuntAward {
  cash: number;
  rep: number;
  distance: number;
  airTime: number;
  dramatic: boolean;
}

export function scoreStunt(distance: number, airTime: number, dramatic: boolean): StuntAward {
  const dist = Math.max(0, distance);
  return {
    cash: Math.round(90 + dist * 14 + airTime * 36),
    rep: dramatic ? (dist > 28 ? 2 : 1) : 0,
    distance: dist,
    airTime,
    dramatic,
  };
}

/**
 * Integrates flight. `realDt` is wall-clock and drains slow-mo.
 * Horizontal motion uses the scaled sim step.
 * Returns an award on the landing frame.
 */
export function stepFlight(air: AirState, realDt: number): StuntAward | null {
  if (!air.active) return null;
  const dt = Math.min(Math.max(realDt, 0), 0.05);
  const sim = dt * timeScale(air);
  air.slowMo = Math.max(0, air.slowMo - dt);
  air.airTime += sim;
  air.vy -= AIR_GRAVITY * sim;
  air.y += air.vy * sim;
  air.x += Math.sin(air.heading) * air.speed * sim;
  air.z += Math.cos(air.heading) * air.speed * sim;
  if (air.y > 0.15) return null;
  air.y = 0;
  air.vy = 0;
  air.active = false;
  const distance = Math.hypot(air.x - air.startX, air.z - air.startZ);
  const award = scoreStunt(distance, air.airTime, air.dramatic);
  air.dramatic = false;
  air.slowMo = 0;
  return award;
}

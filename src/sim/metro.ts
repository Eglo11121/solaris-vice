import { wrapAngle } from './math';

/** Elevated Solaris Metro loop around the bay. Rounded rectangle, constant height. */
export const METRO = {
  y: 22,
  cx: 0,
  cz: 4,
  hx: 136,
  hz: 150,
  radius: 40,
  speed: 18,
  boardRadius: 11,
};

export interface TrackPose {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface MetroStation {
  id: string;
  name: string;
  /** Distance along the loop where the platform sits. */
  distance: number;
  x: number;
  y: number;
  z: number;
  /** Street-level boarding column, safe to stand on. */
  groundX: number;
  groundZ: number;
}

interface Segment {
  length: number;
  sample: (u: number) => { x: number; z: number; heading: number };
}

function buildSegments(): Segment[] {
  const { cx, cz, hx, hz, radius: r } = METRO;
  const sx = hx - r;
  const sz = hz - r;
  // Counter-clockwise: south edge eastbound, then north up the east side.
  const south: Segment = {
    length: sx * 2,
    sample: (u) => ({ x: cx - sx + u * sx * 2, z: cz - hz, heading: Math.PI / 2 }),
  };
  const se: Segment = {
    length: (Math.PI * r) / 2,
    sample: (u) => {
      const a = u * (Math.PI / 2);
      return {
        x: cx + sx + Math.sin(a) * r,
        z: cz - sz - Math.cos(a) * r,
        heading: Math.PI / 2 - a,
      };
    },
  };
  const east: Segment = {
    length: sz * 2,
    sample: (u) => ({ x: cx + hx, z: cz - sz + u * sz * 2, heading: 0 }),
  };
  const ne: Segment = {
    length: (Math.PI * r) / 2,
    sample: (u) => {
      const a = u * (Math.PI / 2);
      return {
        x: cx + sx + Math.cos(a) * r,
        z: cz + sz + Math.sin(a) * r,
        heading: -a,
      };
    },
  };
  const north: Segment = {
    length: sx * 2,
    sample: (u) => ({ x: cx + sx - u * sx * 2, z: cz + hz, heading: -Math.PI / 2 }),
  };
  const nw: Segment = {
    length: (Math.PI * r) / 2,
    sample: (u) => {
      const a = u * (Math.PI / 2);
      return {
        x: cx - sx - Math.sin(a) * r,
        z: cz + sz + Math.cos(a) * r,
        heading: -Math.PI / 2 - a,
      };
    },
  };
  const west: Segment = {
    length: sz * 2,
    sample: (u) => ({ x: cx - hx, z: cz + sz - u * sz * 2, heading: Math.PI }),
  };
  const sw: Segment = {
    length: (Math.PI * r) / 2,
    sample: (u) => {
      const a = u * (Math.PI / 2);
      return {
        x: cx - sx - Math.cos(a) * r,
        z: cz - sz - Math.sin(a) * r,
        heading: Math.PI - a,
      };
    },
  };
  return [south, se, east, ne, north, nw, west, sw];
}

const SEGMENTS = buildSegments();

export function trackLength(): number {
  return SEGMENTS.reduce((sum, seg) => sum + seg.length, 0);
}

export function wrapDistance(distance: number): number {
  const length = trackLength();
  let d = distance % length;
  if (d < 0) d += length;
  return d;
}

export function sampleTrack(distance: number): TrackPose {
  let d = wrapDistance(distance);
  for (const seg of SEGMENTS) {
    if (d <= seg.length || seg === SEGMENTS[SEGMENTS.length - 1]) {
      const u = seg.length <= 0 ? 0 : Math.min(1, d / seg.length);
      const p = seg.sample(u);
      return { x: p.x, y: METRO.y, z: p.z, heading: wrapAngle(p.heading) };
    }
    d -= seg.length;
  }
  const p = SEGMENTS[0].sample(0);
  return { x: p.x, y: METRO.y, z: p.z, heading: p.heading };
}

export function stepTrain(distance: number, dt: number, speed = METRO.speed): number {
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  return wrapDistance(distance + speed * step);
}

function station(id: string, name: string, distance: number): MetroStation {
  const pose = sampleTrack(distance);
  const inward = 12;
  const dx = METRO.cx - pose.x;
  const dz = METRO.cz - pose.z;
  const len = Math.hypot(dx, dz) || 1;
  return {
    id,
    name,
    distance: wrapDistance(distance),
    x: pose.x,
    y: pose.y,
    z: pose.z,
    groundX: pose.x + (dx / len) * inward,
    groundZ: pose.z + (dz / len) * inward,
  };
}

let cachedStations: MetroStation[] | null = null;

export function metroStations(): MetroStation[] {
  if (cachedStations) return cachedStations;
  const length = trackLength();
  // South bay terminal, east harbor, north inland.
  cachedStations = [
    station('bay-terminal', 'Bay Terminal', length * 0.08),
    station('harbor-stop', 'Harbor Stop', length * 0.3),
    station('vesper-heights', 'Vesper Heights', length * 0.62),
  ];
  return cachedStations;
}

export function nearestStation(x: number, z: number, radius = METRO.boardRadius): MetroStation | null {
  let best: MetroStation | null = null;
  let bestD = radius;
  for (const stop of metroStations()) {
    const ground = Math.hypot(x - stop.groundX, z - stop.groundZ);
    const platform = Math.hypot(x - stop.x, z - stop.z);
    const d = Math.min(ground, platform);
    if (d <= bestD) {
      bestD = d;
      best = stop;
    }
  }
  return best;
}

export interface TrainRide {
  boarded: boolean;
  distance: number;
}

export function tryBoard(ride: TrainRide, x: number, z: number): boolean {
  if (ride.boarded) return false;
  const stop = nearestStation(x, z);
  if (!stop) return false;
  ride.boarded = true;
  ride.distance = stop.distance;
  return true;
}

export function ridePose(ride: TrainRide, carOffset = 0): TrackPose {
  return sampleTrack(ride.distance - carOffset);
}

/** Step the train and return the rider pose while boarded. */
export function stepRide(ride: TrainRide, dt: number): TrackPose {
  ride.distance = stepTrain(ride.distance, dt);
  return ridePose(ride, 0);
}

export function disembark(ride: TrainRide): { x: number; y: number; z: number; station: MetroStation } {
  let best = metroStations()[0];
  let bestD = Infinity;
  for (const stop of metroStations()) {
    const d = Math.min(
      Math.abs(wrapDistance(ride.distance - stop.distance)),
      Math.abs(wrapDistance(stop.distance - ride.distance)),
    );
    const along = Math.min(d, trackLength() - d);
    if (along < bestD) {
      bestD = along;
      best = stop;
    }
  }
  ride.boarded = false;
  return { x: best.groundX, y: 0, z: best.groundZ, station: best };
}

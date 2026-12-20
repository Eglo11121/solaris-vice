export type VehicleId =
  | 'trail-wrangler'
  | 'highland-defender'
  | 'baja-trophy'
  | 'rock-crawler'
  | 'summit-monster';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  blurb: string;
  unlockCost: number;
  wheelCount: 4 | 6;
  mass: number;
  wheelbase: number;
  track: number;
  rideHeight: number;
  wheelRadius: number;
  wheelWidth: number;
  maxSpeed: number;
  accel: number;
  brake: number;
  reverseSpeed: number;
  steerMax: number;
  turnRate: number;
  torque: number;
  grip: number;
  mud: number;
  climb: number;
  suspension: number;
  travel: number;
  drag: number;
  bodyLength: number;
  bodyWidth: number;
  bodyHeight: number;
  defaultPaint: number;
}

export const PAINTS = [
  { id: 'forest', name: 'Forest Green', hex: 0x3d5c3a },
  { id: 'sand', name: 'Desert Tan', hex: 0xc4a46a },
  { id: 'arctic', name: 'Arctic White', hex: 0xe8e4d8 },
  { id: 'canyon', name: 'Canyon Red', hex: 0xa33b28 },
  { id: 'navy', name: 'Trail Navy', hex: 0x2a3d55 },
  { id: 'rescue', name: 'Rescue Orange', hex: 0xd4652a },
] as const;

export const VEHICLES: VehicleSpec[] = [
  {
    id: 'trail-wrangler',
    name: 'Trail Wrangler 4x4',
    blurb: 'Balanced agile Jeep. The perfect first rig for alpine dirt.',
    unlockCost: 0,
    wheelCount: 4,
    mass: 1,
    wheelbase: 2.55,
    track: 1.62,
    rideHeight: 0.52,
    wheelRadius: 0.42,
    wheelWidth: 0.32,
    maxSpeed: 28,
    accel: 16,
    brake: 28,
    reverseSpeed: 9,
    steerMax: 0.52,
    turnRate: 1.55,
    torque: 0.72,
    grip: 0.78,
    mud: 0.55,
    climb: 0.7,
    suspension: 0.7,
    travel: 0.28,
    drag: 0.55,
    bodyLength: 4.15,
    bodyWidth: 1.82,
    bodyHeight: 1.55,
    defaultPaint: 0,
  },
  {
    id: 'highland-defender',
    name: 'Highland Defender',
    blurb: 'Heavy torque and a locking diff. Built to churn through deep mud.',
    unlockCost: 180,
    wheelCount: 4,
    mass: 1.25,
    wheelbase: 2.85,
    track: 1.7,
    rideHeight: 0.56,
    wheelRadius: 0.46,
    wheelWidth: 0.34,
    maxSpeed: 25,
    accel: 14,
    brake: 26,
    reverseSpeed: 8,
    steerMax: 0.48,
    turnRate: 1.35,
    torque: 0.92,
    grip: 0.74,
    mud: 0.92,
    climb: 0.84,
    suspension: 0.66,
    travel: 0.3,
    drag: 0.62,
    bodyLength: 4.55,
    bodyWidth: 1.9,
    bodyHeight: 1.72,
    defaultPaint: 4,
  },
  {
    id: 'baja-trophy',
    name: 'Baja Trophy Truck',
    blurb: 'Long-travel suspension and desert speed. Made for jumps and dunes.',
    unlockCost: 320,
    wheelCount: 4,
    mass: 0.92,
    wheelbase: 3.15,
    track: 2.05,
    rideHeight: 0.62,
    wheelRadius: 0.5,
    wheelWidth: 0.4,
    maxSpeed: 36,
    accel: 20,
    brake: 24,
    reverseSpeed: 10,
    steerMax: 0.46,
    turnRate: 1.42,
    torque: 0.68,
    grip: 0.7,
    mud: 0.48,
    climb: 0.58,
    suspension: 0.95,
    travel: 0.48,
    drag: 0.42,
    bodyLength: 5.1,
    bodyWidth: 2.15,
    bodyHeight: 1.48,
    defaultPaint: 5,
  },
  {
    id: 'rock-crawler',
    name: 'Rock Crawler 6x6',
    blurb: 'Six driven wheels and crawl gear. Owns steep rocky spines.',
    unlockCost: 460,
    wheelCount: 6,
    mass: 1.4,
    wheelbase: 3.4,
    track: 1.78,
    rideHeight: 0.6,
    wheelRadius: 0.48,
    wheelWidth: 0.36,
    maxSpeed: 22,
    accel: 13,
    brake: 27,
    reverseSpeed: 7.5,
    steerMax: 0.5,
    turnRate: 1.22,
    torque: 0.98,
    grip: 0.9,
    mud: 0.8,
    climb: 0.98,
    suspension: 0.82,
    travel: 0.4,
    drag: 0.7,
    bodyLength: 5.35,
    bodyWidth: 1.95,
    bodyHeight: 1.68,
    defaultPaint: 3,
  },
  {
    id: 'summit-monster',
    name: 'Summit Monster 4x4',
    blurb: 'Oversized tires that crush ruts, rocks, and snowbanks.',
    unlockCost: 620,
    wheelCount: 4,
    mass: 1.55,
    wheelbase: 2.95,
    track: 2.15,
    rideHeight: 0.95,
    wheelRadius: 0.78,
    wheelWidth: 0.58,
    maxSpeed: 26,
    accel: 15,
    brake: 22,
    reverseSpeed: 8,
    steerMax: 0.42,
    turnRate: 1.18,
    torque: 0.88,
    grip: 0.86,
    mud: 0.86,
    climb: 0.9,
    suspension: 0.78,
    travel: 0.36,
    drag: 0.68,
    bodyLength: 4.7,
    bodyWidth: 2.25,
    bodyHeight: 1.85,
    defaultPaint: 1,
  },
];

export function vehicleById(id: string): VehicleSpec {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
}

export function paintHex(index: number): number {
  const i = ((index % PAINTS.length) + PAINTS.length) % PAINTS.length;
  return PAINTS[i].hex;
}

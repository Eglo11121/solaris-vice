import { PLAYER_TUNING, VehicleTuning } from './physics';

export type VehicleId =
  | 'gt-x'
  | 'cyber-bike'
  | 'interceptor'
  | 'volt-sedan'
  | 'volt-roadster'
  | 'cyber-hauler'
  | 'hyperion'
  | 'magnum'
  | 'lumen-suv'
  | 'harbor-semi'
  | 'dock-cargo'
  | 'solaris-saucer'
  | 'nova-flyer';

export type VehicleKind = 'car' | 'bike' | 'truck' | 'saucer' | 'flyer';

export interface VehicleDef {
  id: VehicleId;
  name: string;
  kind: VehicleKind;
  blurb: string;
  tuning: VehicleTuning;
  /** Apex Interceptor and heavy trucks shove roadblock cruisers aside. */
  ram: boolean;
  flying: boolean;
  mass: number;
  unlocked: true;
}

const truckTune = (maxSpeed: number, accel: number, yaw: number): VehicleTuning => ({
  maxSpeed,
  reverseMax: 9,
  accel,
  brake: 26,
  drag: 0.52,
  nitroAccel: 12,
  nitroMax: maxSpeed + 8,
  nitroBurn: 0.3,
  nitroRegen: 0.12,
  yawRate: yaw,
  rollGain: 0.08,
});

export const VEHICLES: VehicleDef[] = [
  {
    id: 'gt-x',
    name: 'Solaris GT-X',
    kind: 'car',
    blurb: 'Balanced supercar',
    tuning: PLAYER_TUNING,
    ram: false,
    flying: false,
    mass: 1,
    unlocked: true,
  },
  {
    id: 'cyber-bike',
    name: 'Vesper Cyber-Bike',
    kind: 'bike',
    blurb: 'Agile high-acceleration neon motorcycle',
    tuning: {
      maxSpeed: 64,
      reverseMax: 8,
      accel: 38,
      brake: 34,
      drag: 0.3,
      nitroAccel: 42,
      nitroMax: 86,
      nitroBurn: 0.4,
      nitroRegen: 0.18,
      yawRate: 1.85,
      rollGain: 0.42,
    },
    ram: false,
    flying: false,
    mass: 0.7,
    unlocked: true,
  },
  {
    id: 'interceptor',
    name: 'Apex Interceptor',
    kind: 'car',
    blurb: 'Heavy muscle cruiser that smashes roadblocks',
    tuning: {
      maxSpeed: 46,
      reverseMax: 10,
      accel: 15,
      brake: 30,
      drag: 0.5,
      nitroAccel: 18,
      nitroMax: 58,
      nitroBurn: 0.28,
      nitroRegen: 0.14,
      yawRate: 0.78,
      rollGain: 0.1,
    },
    ram: true,
    flying: false,
    mass: 1.25,
    unlocked: true,
  },
  {
    id: 'volt-sedan',
    name: 'Volt Sedan',
    kind: 'car',
    blurb: 'Quiet electric fastback with a glass roof',
    tuning: { ...PLAYER_TUNING, maxSpeed: 52, accel: 28, drag: 0.32, yawRate: 1.18, nitroAccel: 22, nitroMax: 70 },
    ram: false,
    flying: false,
    mass: 1.05,
    unlocked: true,
  },
  {
    id: 'volt-roadster',
    name: 'Volt Roadster',
    kind: 'car',
    blurb: 'Open electric roadster, sharp turn-in',
    tuning: { ...PLAYER_TUNING, maxSpeed: 58, accel: 32, yawRate: 1.42, rollGain: 0.26, nitroMax: 76 },
    ram: false,
    flying: false,
    mass: 0.9,
    unlocked: true,
  },
  {
    id: 'cyber-hauler',
    name: 'Cyber Hauler',
    kind: 'truck',
    blurb: 'Angular electric pickup with a neon lightbar',
    tuning: truckTune(44, 16, 0.82),
    ram: true,
    flying: false,
    mass: 1.45,
    unlocked: true,
  },
  {
    id: 'hyperion',
    name: 'Hyperion X',
    kind: 'car',
    blurb: 'Low hypercar with a full-width light blade',
    tuning: { ...PLAYER_TUNING, maxSpeed: 68, accel: 34, yawRate: 1.36, nitroMax: 88, nitroAccel: 40 },
    ram: false,
    flying: false,
    mass: 0.92,
    unlocked: true,
  },
  {
    id: 'magnum',
    name: 'Magnum V8',
    kind: 'car',
    blurb: 'Long-nose muscle car, heavy rear squat',
    tuning: { ...PLAYER_TUNING, maxSpeed: 56, accel: 26, yawRate: 1.05, drag: 0.4, rollGain: 0.18 },
    ram: false,
    flying: false,
    mass: 1.15,
    unlocked: true,
  },
  {
    id: 'lumen-suv',
    name: 'Lumen SUV',
    kind: 'car',
    blurb: 'Tall luxury SUV with a lightbar roof',
    tuning: truckTune(48, 18, 0.9),
    ram: true,
    flying: false,
    mass: 1.35,
    unlocked: true,
  },
  {
    id: 'harbor-semi',
    name: 'Harbor Semi',
    kind: 'truck',
    blurb: 'Tall cab and cargo trailer, slow but unstoppable',
    tuning: truckTune(38, 11, 0.58),
    ram: true,
    flying: false,
    mass: 1.9,
    unlocked: true,
  },
  {
    id: 'dock-cargo',
    name: 'Dock Cargo',
    kind: 'truck',
    blurb: 'Box truck for harbor runs',
    tuning: truckTune(40, 13, 0.66),
    ram: true,
    flying: false,
    mass: 1.6,
    unlocked: true,
  },
  {
    id: 'solaris-saucer',
    name: 'Solaris Saucer',
    kind: 'saucer',
    blurb: 'Hovering UFO — climb, dive, and fly the bay',
    tuning: { ...PLAYER_TUNING, maxSpeed: 48, accel: 26, yawRate: 1.55, nitroMax: 62 },
    ram: false,
    flying: true,
    mass: 0.8,
    unlocked: true,
  },
  {
    id: 'nova-flyer',
    name: 'Nova Flyer',
    kind: 'flyer',
    blurb: 'Hover sports car — drive the streets or take off',
    tuning: { ...PLAYER_TUNING, maxSpeed: 60, accel: 30, yawRate: 1.4, nitroMax: 80 },
    ram: false,
    flying: true,
    mass: 0.95,
    unlocked: true,
  },
];

export interface PaintPreset {
  id: string;
  name: string;
  paint: string;
  underglow: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export const PAINTS: PaintPreset[] = [
  { id: 'miami-magenta', name: 'Miami Magenta', paint: '#ff3d8a', underglow: '#ff4fd8', metalness: 0.78, roughness: 0.18, clearcoat: 1 },
  { id: 'cyber-cyan', name: 'Cyber Cyan', paint: '#5ce8ff', underglow: '#22fff0', metalness: 0.78, roughness: 0.18, clearcoat: 1 },
  { id: 'solar-gold', name: 'Solar Gold', paint: '#f0c14a', underglow: '#ffb703', metalness: 0.78, roughness: 0.18, clearcoat: 1 },
  { id: 'emerald-pulse', name: 'Emerald Pulse', paint: '#2ee59d', underglow: '#39ffb0', metalness: 0.78, roughness: 0.18, clearcoat: 1 },
  { id: 'midnight-violet', name: 'Midnight Violet', paint: '#7a5cff', underglow: '#b388ff', metalness: 0.78, roughness: 0.18, clearcoat: 1 },
  { id: 'crimson-flare', name: 'Crimson Flare', paint: '#ff2d2d', underglow: '#ff3355', metalness: 0.78, roughness: 0.18, clearcoat: 1 },
];

export function cycleVehicle(index: number, direction = 1): number {
  const n = VEHICLES.length;
  return ((index + direction) % n + n) % n;
}

export function cyclePaint(index: number, direction = 1): number {
  const n = PAINTS.length;
  return ((index + direction) % n + n) % n;
}

export function vehicleByIndex(index: number): VehicleDef {
  return VEHICLES[cycleVehicle(index, 0)];
}

export function vehicleById(id: string): VehicleDef {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];
}

export function paintByIndex(index: number): PaintPreset {
  return PAINTS[cyclePaint(index, 0)];
}

export function ramClearsBlock(vehicle: VehicleDef, speed: number): boolean {
  return vehicle.ram && speed > 16;
}

export function applyRam(
  unit: { x: number; z: number; heading: number; speed: number },
  playerHeading: number,
  playerSpeed: number,
): void {
  unit.x += Math.sin(playerHeading) * 6;
  unit.z += Math.cos(playerHeading) * 6;
  unit.heading = playerHeading;
  unit.speed = Math.max(unit.speed, playerSpeed * 0.45);
}

export const PARKED_FLEET: { id: VehicleId; x: number; z: number; heading: number }[] = [
  { id: 'volt-sedan', x: -18, z: -92, heading: Math.PI / 2 },
  { id: 'volt-roadster', x: 18, z: -92, heading: Math.PI / 2 },
  { id: 'cyber-hauler', x: -36, z: -90, heading: Math.PI / 2 },
  { id: 'hyperion', x: 36, z: -90, heading: Math.PI / 2 },
  { id: 'magnum', x: 8, z: 18, heading: 0 },
  { id: 'lumen-suv', x: -10, z: 16, heading: Math.PI },
  { id: 'harbor-semi', x: -48, z: -88, heading: Math.PI / 2 },
  { id: 'dock-cargo', x: 48, z: -88, heading: Math.PI / 2 },
  { id: 'solaris-saucer', x: 0, z: -8, heading: 0 },
  { id: 'nova-flyer', x: 22, z: 8, heading: -Math.PI / 2 },
];

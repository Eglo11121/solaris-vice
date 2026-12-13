import { PLAYER_TUNING, VehicleTuning } from './physics';

export type VehicleId = 'gt-x' | 'cyber-bike' | 'interceptor';

export interface VehicleDef {
  id: VehicleId;
  name: string;
  kind: 'car' | 'bike';
  blurb: string;
  tuning: VehicleTuning;
  /** Apex Interceptor shoves roadblock cruisers aside instead of stopping. */
  ram: boolean;
}

export const VEHICLES: VehicleDef[] = [
  {
    id: 'gt-x',
    name: 'Solaris GT-X',
    kind: 'car',
    blurb: 'Balanced supercar',
    tuning: PLAYER_TUNING,
    ram: false,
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

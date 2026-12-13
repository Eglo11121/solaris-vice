import { clamp } from './math';

export interface PhotoOrbit {
  yaw: number;
  pitch: number;
  distance: number;
}

export interface PhotoInput {
  /** Radians to add this frame (mouse dx or arrow keys, already scaled). */
  yaw: number;
  pitch: number;
  zoom: number;
}

export function createPhotoOrbit(): PhotoOrbit {
  return { yaw: 0.6, pitch: 0.28, distance: 9 };
}

export function stepPhotoOrbit(orbit: PhotoOrbit, input: PhotoInput): PhotoOrbit {
  orbit.yaw += input.yaw;
  orbit.pitch = clamp(orbit.pitch + input.pitch, 0.08, 1.25);
  orbit.distance = clamp(orbit.distance + input.zoom, 3.5, 28);
  return orbit;
}

export function photoCameraOffset(orbit: PhotoOrbit): { x: number; y: number; z: number } {
  const cp = Math.cos(orbit.pitch);
  return {
    x: Math.sin(orbit.yaw) * cp * orbit.distance,
    y: Math.sin(orbit.pitch) * orbit.distance + 1.2,
    z: Math.cos(orbit.yaw) * cp * orbit.distance,
  };
}

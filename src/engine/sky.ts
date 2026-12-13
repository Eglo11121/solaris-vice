import { clamp, hexColor, lerpColor, smoothstep, type Color } from "./math";

export const TIME_PRESETS = {
  sunrise: 0.18,
  day: 0.4,
  golden: 0.62,
  night: 0.9,
} as const;

export const PRESET_ORDER = [
  TIME_PRESETS.sunrise,
  TIME_PRESETS.day,
  TIME_PRESETS.golden,
  TIME_PRESETS.night,
] as const;

export interface SkyParams {
  time: number;
  sunDir: { x: number; y: number; z: number };
  night: number;
  golden: number;
  sunrise: number;
  sunColor: Color;
  ambient: Color;
  fog: Color;
  hemiSky: Color;
  hemiGround: Color;
  skyTop: Color;
  skyHorizon: Color;
  skyBottom: Color;
  exposure: number;
  starAlpha: number;
  fogNear: number;
  fogFar: number;
}

function normalize(x: number, y: number, z: number): { x: number; y: number; z: number } {
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}

/** Day/sunset/night lighting sampled from a 0..1 clock. Noon sits at 0.40; sunset faces the ocean (+Z). */
export function sampleSky(time: number): SkyParams {
  const t = ((time % 1) + 1) % 1;
  const phase = (t - TIME_PRESETS.day) * Math.PI * 2;
  const sunDir = normalize(0, Math.cos(phase), Math.sin(phase));
  const night = 1 - smoothstep(-0.42, 0.16, sunDir.y);
  const golden = clamp(1 - Math.abs(sunDir.y - 0.2) / 0.38, 0, 1) * (1 - night);
  const sunrise = clamp(1 - Math.abs(t - TIME_PRESETS.sunrise) / 0.1, 0, 1);

  const dayTop = hexColor(0x2a6ec8);
  const dayHorizon = hexColor(0xffd7b0);
  const dayBottom = hexColor(0xf2b48a);
  const goldTop = hexColor(0x3a2370);
  const goldHorizon = hexColor(0xff8a3d);
  const goldBottom = hexColor(0xffc07a);
  const nightTop = hexColor(0x070018);
  const nightHorizon = hexColor(0x2a0a48);
  const nightBottom = hexColor(0x140820);
  const riseHorizon = hexColor(0xff7d6a);

  let skyTop = lerpColor(dayTop, goldTop, Math.max(golden, sunrise * 0.65));
  let skyHorizon = lerpColor(dayHorizon, goldHorizon, golden);
  skyHorizon = lerpColor(skyHorizon, riseHorizon, sunrise * 0.85);
  let skyBottom = lerpColor(dayBottom, goldBottom, golden);
  skyTop = lerpColor(skyTop, nightTop, night);
  skyHorizon = lerpColor(skyHorizon, nightHorizon, night);
  skyBottom = lerpColor(skyBottom, nightBottom, night);

  const sunDay = hexColor(0xfff4dd);
  const sunGold = hexColor(0xff7a32);
  const sunNight = hexColor(0x9bb4ff);
  let sunColor = lerpColor(sunDay, sunGold, Math.max(golden, sunrise * 0.7));
  sunColor = lerpColor(sunColor, sunNight, night);

  const ambDay = hexColor(0xc5d8ea);
  const ambGold = hexColor(0xffb48a);
  const ambNight = hexColor(0x2a2048);
  let ambient = lerpColor(ambDay, ambGold, golden);
  ambient = lerpColor(ambient, ambNight, night);

  return {
    time: t,
    sunDir,
    night,
    golden,
    sunrise,
    sunColor,
    ambient,
    fog: skyHorizon,
    hemiSky: skyTop,
    hemiGround: lerpColor(hexColor(0x3a2a18), hexColor(0x120814), night),
    skyTop,
    skyHorizon,
    skyBottom,
    exposure: 1.02 + golden * 0.04 - night * 0.28,
    starAlpha: night,
    fogNear: 80 + night * 20,
    fogFar: 340 - night * 40,
  };
}

export function nextPreset(time: number): number {
  const t = ((time % 1) + 1) % 1;
  for (const p of PRESET_ORDER) {
    if (p > t + 0.02) return p;
  }
  return PRESET_ORDER[0];
}

export type TimeOfDayId = 'neon-sunset' | 'midnight-neon' | 'tropical-noon' | 'golden-dawn';

export const TIME_CYCLE: TimeOfDayId[] = ['neon-sunset', 'midnight-neon', 'tropical-noon', 'golden-dawn'];

export interface TimeOfDay {
  id: TimeOfDayId;
  label: string;
  /** Direction from the city toward the sun/moon, used for sky disc and shadow light. */
  sunDir: { x: number; y: number; z: number };
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fog: string;
  fogDensity: number;
  exposure: number;
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  /** 0 dry asphalt, 1 mirror-wet midnight pavement. */
  wetness: number;
  headlights: boolean;
  /** Multiplier for signs, windows, lamps, and trim. */
  neon: number;
  waterShallow: string;
  waterDeep: string;
  waterSun: string;
  night: number;
}

export const TIMES: Record<TimeOfDayId, TimeOfDay> = {
  'neon-sunset': {
    id: 'neon-sunset',
    label: 'Neon Sunset',
    sunDir: { x: -0.92, y: 0.3, z: 0.12 },
    sunColor: '#ffb07a',
    sunIntensity: 3.35,
    hemiSky: '#ff8ec8',
    hemiGround: '#2a1438',
    hemiIntensity: 0.48,
    fog: '#3a1844',
    fogDensity: 0.0042,
    exposure: 1.04,
    skyTop: '#1b0638',
    skyHorizon: '#ff4d8d',
    skyBottom: '#ffb15a',
    wetness: 0.22,
    headlights: true,
    neon: 1.35,
    waterShallow: '#ff7a9c',
    waterDeep: '#1a3d78',
    waterSun: '#ffe1b0',
    night: 0.35,
  },
  'midnight-neon': {
    id: 'midnight-neon',
    label: 'Midnight Neon',
    sunDir: { x: -0.25, y: 0.55, z: -0.35 },
    sunColor: '#9eb6ff',
    sunIntensity: 0.22,
    hemiSky: '#1a1c48',
    hemiGround: '#07060f',
    hemiIntensity: 0.1,
    fog: '#070612',
    fogDensity: 0.0054,
    exposure: 1.0,
    skyTop: '#05040f',
    skyHorizon: '#241242',
    skyBottom: '#0a0618',
    wetness: 1,
    headlights: true,
    neon: 2.5,
    waterShallow: '#12325c',
    waterDeep: '#04060f',
    waterSun: '#d7e4ff',
    night: 1,
  },
  'tropical-noon': {
    id: 'tropical-noon',
    label: 'Tropical Noon',
    sunDir: { x: 0.18, y: 0.96, z: 0.12 },
    sunColor: '#fff4d2',
    sunIntensity: 4.4,
    hemiSky: '#9fd8ff',
    hemiGround: '#c6a36a',
    hemiIntensity: 0.72,
    fog: '#b9e7ff',
    fogDensity: 0.0024,
    exposure: 1.06,
    skyTop: '#3aa4ef',
    skyHorizon: '#d9f6ff',
    skyBottom: '#ffe9b0',
    wetness: 0,
    headlights: false,
    neon: 0.22,
    waterShallow: '#3ed0c8',
    waterDeep: '#0b5ea8',
    waterSun: '#fff6d0',
    night: 0,
  },
  'golden-dawn': {
    id: 'golden-dawn',
    label: 'Golden Dawn',
    sunDir: { x: 0.9, y: 0.28, z: 0.08 },
    sunColor: '#ffc48a',
    sunIntensity: 2.5,
    hemiSky: '#ffd0ea',
    hemiGround: '#6a4a38',
    hemiIntensity: 0.42,
    fog: '#f0c2a4',
    fogDensity: 0.0036,
    exposure: 1.03,
    skyTop: '#6ea4e0',
    skyHorizon: '#ffb07a',
    skyBottom: '#ffe1c2',
    wetness: 0.12,
    headlights: false,
    neon: 0.48,
    waterShallow: '#efb48a',
    waterDeep: '#3a6ea5',
    waterSun: '#ffe0b8',
    night: 0.12,
  },
};

export const DEFAULT_TIME: TimeOfDayId = 'neon-sunset';

export function timeById(id: TimeOfDayId): TimeOfDay {
  return TIMES[id];
}

export function nextTime(id: TimeOfDayId): TimeOfDayId {
  const i = TIME_CYCLE.indexOf(id);
  return TIME_CYCLE[(i + 1) % TIME_CYCLE.length];
}

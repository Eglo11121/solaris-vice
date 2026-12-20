export type BiomeId = 'alpine' | 'forest' | 'canyon' | 'snow';
export type Surface = 'dirt' | 'mud' | 'rock' | 'wood' | 'snow' | 'grass' | 'water' | 'sand' | 'ice';

export interface TrailControl {
  x: number;
  z: number;
  y: number;
  width: number;
  surface: Surface;
}

export interface LevelDef {
  id: string;
  index: number;
  name: string;
  biome: BiomeId;
  difficulty: 1 | 2 | 3 | 4 | 5;
  parTime: number;
  checkpointCount: number;
  seed: number;
  trail: TrailControl[];
  coinCount: number;
  boostCount: number;
  sky: {
    zenith: number;
    horizon: number;
    fog: number;
    sun: number;
    sunIntensity: number;
  };
}

export const BIOMES: Record<BiomeId, { name: string; badge: string; color: string }> = {
  alpine: { name: 'Alpine Valley', badge: 'ALPINE', color: '#6f9a62' },
  forest: { name: 'Muddy Forest Gorge', badge: 'FOREST', color: '#4d6b45' },
  canyon: { name: 'Red Rock Canyon', badge: 'CANYON', color: '#c46a3a' },
  snow: { name: 'Snowy Peak Pass', badge: 'SNOW', color: '#8eafc4' },
};

function wp(
  x: number,
  z: number,
  y: number,
  width: number,
  surface: Surface,
): TrailControl {
  return { x, z, y, width, surface };
}

export const LEVELS: LevelDef[] = [
  {
    id: 'pine-ridge',
    index: 1,
    name: 'Pine Ridge Trail',
    biome: 'alpine',
    difficulty: 1,
    parTime: 72,
    checkpointCount: 3,
    seed: 11,
    coinCount: 18,
    boostCount: 3,
    sky: { zenith: 0x4d86c4, horizon: 0xf0d2a0, fog: 0xc9d6c0, sun: 0xffe2b0, sunIntensity: 1.35 },
    trail: [
      wp(0, 0, 7.2, 8.4, 'dirt'),
      wp(36, 22, 8.0, 8.2, 'dirt'),
      wp(78, 34, 9.4, 8.0, 'dirt'),
      wp(118, 18, 11.0, 7.8, 'dirt'),
      wp(152, -4, 12.2, 7.2, 'dirt'),
      wp(176, -10, 12.6, 6.4, 'wood'),
      wp(204, -6, 12.8, 6.4, 'wood'),
      wp(236, 14, 14.0, 7.6, 'dirt'),
      wp(274, 38, 16.2, 7.8, 'dirt'),
      wp(318, 46, 17.6, 7.6, 'dirt'),
      wp(358, 28, 19.0, 7.8, 'dirt'),
      wp(396, 8, 20.4, 8.2, 'dirt'),
      wp(438, 16, 21.6, 8.4, 'dirt'),
    ],
  },
  {
    id: 'timber-crossing',
    index: 2,
    name: 'Timber Crossing',
    biome: 'alpine',
    difficulty: 2,
    parTime: 84,
    checkpointCount: 4,
    seed: 23,
    coinCount: 20,
    boostCount: 3,
    sky: { zenith: 0x4a7fb8, horizon: 0xedd0a4, fog: 0xc5d2bc, sun: 0xffddb0, sunIntensity: 1.28 },
    trail: [
      wp(0, 0, 8.0, 7.8, 'dirt'),
      wp(32, -18, 10.2, 7.4, 'dirt'),
      wp(70, -36, 13.4, 7.2, 'dirt'),
      wp(112, -28, 16.0, 7.0, 'rock'),
      wp(148, -6, 18.2, 6.8, 'dirt'),
      wp(176, 18, 17.4, 5.6, 'wood'),
      wp(206, 28, 17.2, 5.6, 'wood'),
      wp(242, 16, 19.6, 6.8, 'rock'),
      wp(278, -8, 22.4, 6.6, 'dirt'),
      wp(312, -32, 25.0, 6.8, 'dirt'),
      wp(352, -40, 27.2, 7.0, 'dirt'),
      wp(394, -22, 29.4, 7.2, 'rock'),
      wp(432, 6, 31.0, 7.4, 'dirt'),
      wp(470, 28, 32.2, 7.8, 'dirt'),
    ],
  },
  {
    id: 'eagle-pass',
    index: 3,
    name: 'Eagle Pass',
    biome: 'alpine',
    difficulty: 3,
    parTime: 96,
    checkpointCount: 4,
    seed: 37,
    coinCount: 22,
    boostCount: 4,
    sky: { zenith: 0x3f74b0, horizon: 0xe8c898, fog: 0xb9c8b4, sun: 0xffd6a0, sunIntensity: 1.22 },
    trail: [
      wp(0, 0, 10.0, 7.4, 'dirt'),
      wp(28, 24, 13.5, 7.0, 'dirt'),
      wp(18, 58, 17.2, 6.6, 'rock'),
      wp(-16, 82, 21.0, 6.4, 'rock'),
      wp(-8, 118, 24.6, 6.2, 'dirt'),
      wp(28, 142, 28.0, 6.2, 'rock'),
      wp(64, 128, 31.4, 6.0, 'rock'),
      wp(78, 92, 34.6, 5.8, 'dirt'),
      wp(52, 62, 37.8, 5.8, 'rock'),
      wp(24, 78, 41.0, 5.8, 'dirt'),
      wp(18, 118, 44.2, 5.6, 'rock'),
      wp(48, 152, 47.0, 5.8, 'dirt'),
      wp(92, 168, 49.4, 6.2, 'dirt'),
      wp(136, 154, 51.2, 6.6, 'dirt'),
      wp(172, 128, 52.6, 7.0, 'dirt'),
    ],
  },
  {
    id: 'swamp-hollow',
    index: 4,
    name: 'Swamp Hollow',
    biome: 'forest',
    difficulty: 3,
    parTime: 100,
    checkpointCount: 4,
    seed: 41,
    coinCount: 22,
    boostCount: 4,
    sky: { zenith: 0x5a7a78, horizon: 0xc8c09a, fog: 0x8a9a78, sun: 0xe8d2a0, sunIntensity: 0.95 },
    trail: [
      wp(0, 0, 4.4, 8.0, 'dirt'),
      wp(34, 16, 4.0, 7.8, 'mud'),
      wp(72, 28, 3.6, 7.6, 'mud'),
      wp(112, 18, 3.8, 7.4, 'dirt'),
      wp(148, -6, 4.2, 7.2, 'mud'),
      wp(186, -22, 3.7, 7.6, 'mud'),
      wp(226, -10, 4.0, 7.4, 'mud'),
      wp(262, 16, 4.6, 7.2, 'dirt'),
      wp(298, 36, 4.2, 7.4, 'mud'),
      wp(338, 28, 4.8, 7.2, 'dirt'),
      wp(376, 6, 5.4, 7.0, 'mud'),
      wp(414, -16, 5.8, 7.2, 'dirt'),
      wp(454, -8, 6.4, 7.6, 'dirt'),
      wp(492, 14, 7.0, 8.0, 'dirt'),
    ],
  },
  {
    id: 'storm-creek',
    index: 5,
    name: 'Storm Creek',
    biome: 'forest',
    difficulty: 3,
    parTime: 108,
    checkpointCount: 4,
    seed: 53,
    coinCount: 24,
    boostCount: 4,
    sky: { zenith: 0x4e6e78, horizon: 0xb8b49a, fog: 0x7e8e78, sun: 0xdcc898, sunIntensity: 0.88 },
    trail: [
      wp(0, 0, 6.2, 7.6, 'dirt'),
      wp(30, 20, 5.4, 7.4, 'mud'),
      wp(64, 38, 4.6, 7.2, 'mud'),
      wp(102, 32, 3.8, 7.0, 'water'),
      wp(138, 18, 3.6, 7.0, 'water'),
      wp(172, 4, 4.4, 7.0, 'rock'),
      wp(208, 16, 6.2, 6.8, 'rock'),
      wp(242, 40, 8.0, 6.8, 'mud'),
      wp(278, 52, 7.2, 6.6, 'rock'),
      wp(316, 38, 6.0, 6.8, 'water'),
      wp(352, 16, 5.4, 7.0, 'water'),
      wp(388, 2, 6.8, 7.0, 'rock'),
      wp(426, 14, 8.4, 7.2, 'dirt'),
      wp(466, 32, 9.6, 7.4, 'mud'),
      wp(506, 22, 10.4, 7.8, 'dirt'),
    ],
  },
  {
    id: 'canyon-run',
    index: 6,
    name: 'Canyon Run',
    biome: 'canyon',
    difficulty: 3,
    parTime: 90,
    checkpointCount: 4,
    seed: 67,
    coinCount: 24,
    boostCount: 5,
    sky: { zenith: 0x4a7eb8, horizon: 0xf0c48a, fog: 0xd8b48a, sun: 0xffd090, sunIntensity: 1.45 },
    trail: [
      wp(0, 0, 12.0, 9.0, 'sand'),
      wp(42, 8, 12.6, 8.8, 'sand'),
      wp(86, -6, 13.4, 8.6, 'dirt'),
      wp(128, -18, 15.2, 8.2, 'sand'),
      wp(168, -8, 18.0, 7.6, 'sand'),
      wp(198, 10, 14.4, 7.4, 'sand'),
      wp(236, 28, 13.6, 8.0, 'dirt'),
      wp(280, 22, 14.8, 8.2, 'sand'),
      wp(322, 4, 16.4, 8.0, 'sand'),
      wp(360, -16, 19.2, 7.4, 'sand'),
      wp(392, -6, 15.0, 7.6, 'sand'),
      wp(430, 16, 14.2, 8.2, 'dirt'),
      wp(474, 28, 15.6, 8.4, 'sand'),
      wp(518, 12, 16.8, 8.6, 'sand'),
      wp(560, -8, 17.4, 8.8, 'dirt'),
    ],
  },
  {
    id: 'devils-spine',
    index: 7,
    name: "Devil's Spine",
    biome: 'canyon',
    difficulty: 4,
    parTime: 112,
    checkpointCount: 5,
    seed: 79,
    coinCount: 26,
    boostCount: 4,
    sky: { zenith: 0x3f6ea8, horizon: 0xe8b078, fog: 0xc89870, sun: 0xffc888, sunIntensity: 1.38 },
    trail: [
      wp(0, 0, 14.0, 7.0, 'rock'),
      wp(28, 18, 17.2, 6.4, 'rock'),
      wp(52, 42, 21.0, 5.8, 'rock'),
      wp(78, 58, 24.6, 5.4, 'rock'),
      wp(112, 52, 26.8, 5.2, 'rock'),
      wp(142, 32, 25.4, 5.0, 'wood'),
      wp(172, 22, 25.2, 5.0, 'wood'),
      wp(204, 36, 27.6, 5.4, 'rock'),
      wp(232, 62, 30.4, 5.4, 'rock'),
      wp(258, 88, 33.2, 5.2, 'rock'),
      wp(292, 96, 35.6, 5.4, 'rock'),
      wp(328, 78, 37.4, 5.6, 'rock'),
      wp(356, 48, 39.0, 5.6, 'rock'),
      wp(384, 22, 40.4, 5.8, 'rock'),
      wp(418, 8, 41.6, 6.2, 'dirt'),
      wp(456, 18, 42.4, 6.6, 'rock'),
    ],
  },
  {
    id: 'sunset-mesa',
    index: 8,
    name: 'Sunset Mesa',
    biome: 'canyon',
    difficulty: 4,
    parTime: 118,
    checkpointCount: 5,
    seed: 83,
    coinCount: 26,
    boostCount: 4,
    sky: { zenith: 0x3a4e88, horizon: 0xf0a060, fog: 0xd09068, sun: 0xffb060, sunIntensity: 1.15 },
    trail: [
      wp(0, 0, 16.0, 7.4, 'dirt'),
      wp(34, -16, 18.4, 7.0, 'rock'),
      wp(68, -8, 22.0, 6.6, 'rock'),
      wp(98, 18, 25.6, 6.4, 'dirt'),
      wp(128, 42, 28.8, 6.2, 'rock'),
      wp(164, 50, 26.2, 6.2, 'dirt'),
      wp(198, 32, 23.4, 6.4, 'rock'),
      wp(228, 8, 27.0, 6.2, 'rock'),
      wp(258, -16, 31.2, 6.0, 'rock'),
      wp(294, -28, 34.6, 6.0, 'dirt'),
      wp(332, -12, 32.0, 6.2, 'rock'),
      wp(364, 16, 29.4, 6.4, 'dirt'),
      wp(398, 40, 33.2, 6.2, 'rock'),
      wp(436, 48, 36.8, 6.4, 'rock'),
      wp(476, 28, 39.4, 6.6, 'dirt'),
      wp(516, 6, 41.2, 7.0, 'dirt'),
    ],
  },
  {
    id: 'glacier-ridge',
    index: 9,
    name: 'Glacier Ridge',
    biome: 'snow',
    difficulty: 4,
    parTime: 120,
    checkpointCount: 5,
    seed: 97,
    coinCount: 28,
    boostCount: 4,
    sky: { zenith: 0x6a90b8, horizon: 0xd8e4ee, fog: 0xc5d4de, sun: 0xf2f0e4, sunIntensity: 1.05 },
    trail: [
      wp(0, 0, 22.0, 7.6, 'snow'),
      wp(32, 20, 24.4, 7.2, 'snow'),
      wp(68, 36, 27.2, 7.0, 'ice'),
      wp(108, 28, 30.0, 6.8, 'snow'),
      wp(144, 8, 33.2, 6.6, 'ice'),
      wp(176, -16, 36.0, 6.4, 'snow'),
      wp(210, -28, 38.6, 6.4, 'snow'),
      wp(248, -14, 41.2, 6.2, 'ice'),
      wp(282, 12, 43.8, 6.2, 'snow'),
      wp(316, 36, 46.0, 6.2, 'snow'),
      wp(354, 44, 48.2, 6.4, 'ice'),
      wp(392, 26, 50.4, 6.4, 'snow'),
      wp(428, 4, 52.2, 6.6, 'snow'),
      wp(466, -8, 53.8, 6.8, 'snow'),
      wp(506, 10, 55.0, 7.2, 'snow'),
    ],
  },
  {
    id: 'summit-expedition',
    index: 10,
    name: 'Summit Expedition',
    biome: 'snow',
    difficulty: 5,
    parTime: 150,
    checkpointCount: 5,
    seed: 109,
    coinCount: 32,
    boostCount: 6,
    sky: { zenith: 0x5a84b0, horizon: 0xe4d8c4, fog: 0xc8d0d4, sun: 0xffe8c8, sunIntensity: 1.18 },
    trail: [
      wp(0, 0, 12.0, 7.8, 'dirt'),
      wp(34, 18, 13.4, 7.4, 'mud'),
      wp(70, 32, 14.2, 7.2, 'mud'),
      wp(108, 22, 15.6, 6.4, 'wood'),
      wp(140, 8, 16.0, 6.4, 'wood'),
      wp(176, 16, 18.4, 6.8, 'rock'),
      wp(210, 40, 22.0, 6.4, 'rock'),
      wp(244, 58, 26.2, 6.2, 'rock'),
      wp(282, 48, 30.0, 6.2, 'snow'),
      wp(318, 22, 34.0, 6.0, 'ice'),
      wp(350, -4, 37.6, 6.0, 'snow'),
      wp(384, -18, 41.2, 6.0, 'snow'),
      wp(420, -4, 45.0, 5.8, 'ice'),
      wp(454, 22, 48.6, 5.8, 'snow'),
      wp(488, 48, 52.0, 6.0, 'snow'),
      wp(526, 58, 55.2, 6.2, 'rock'),
      wp(564, 40, 58.0, 6.6, 'snow'),
      wp(602, 18, 60.4, 7.2, 'snow'),
    ],
  },
];

export function levelById(id: string): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

export function levelByIndex(index: number): LevelDef {
  return LEVELS.find((l) => l.index === index) ?? LEVELS[0];
}

export function starsForTime(level: LevelDef, time: number): 1 | 2 | 3 {
  if (time <= level.parTime) return 3;
  if (time <= level.parTime * 1.28) return 2;
  return 1;
}

export function coinReward(level: LevelDef, stars: number, pickups: number): number {
  return 110 + level.index * 22 + stars * 45 + pickups * 5;
}

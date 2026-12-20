import { LEVELS, coinReward, starsForTime, type LevelDef } from './levels';
import { VEHICLES, type VehicleId } from './vehicles';

export const SAVE_KEY = 'solaris-offroad-4x4-v1';

export interface LevelProgress {
  stars: number;
  bestTime: number | null;
  completed: boolean;
}

export interface SaveData {
  coins: number;
  unlockAll: boolean;
  selectedVehicle: VehicleId;
  paints: Record<string, number>;
  unlockedVehicles: VehicleId[];
  levels: Record<string, LevelProgress>;
  muted: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function defaultSave(): SaveData {
  const levels: Record<string, LevelProgress> = {};
  for (const level of LEVELS) {
    levels[level.id] = { stars: 0, bestTime: null, completed: false };
  }
  const paints: Record<string, number> = {};
  for (const v of VEHICLES) paints[v.id] = v.defaultPaint;
  return {
    coins: 220,
    unlockAll: false,
    selectedVehicle: 'trail-wrangler',
    paints,
    unlockedVehicles: ['trail-wrangler'],
    levels,
    muted: false,
  };
}

export function loadSave(storage: StorageLike | null): SaveData {
  const fallback = defaultSave();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const merged = defaultSave();
    merged.coins = Math.max(0, Number(parsed.coins ?? merged.coins) || 0);
    merged.unlockAll = Boolean(parsed.unlockAll);
    merged.selectedVehicle = (parsed.selectedVehicle as VehicleId) || merged.selectedVehicle;
    merged.muted = Boolean(parsed.muted);
    merged.paints = { ...merged.paints, ...(parsed.paints ?? {}) };
    const unlocked = new Set<VehicleId>(['trail-wrangler', ...((parsed.unlockedVehicles as VehicleId[]) ?? [])]);
    merged.unlockedVehicles = [...unlocked];
    for (const level of LEVELS) {
      const src = parsed.levels?.[level.id];
      if (!src) continue;
      merged.levels[level.id] = {
        stars: Math.max(0, Math.min(3, Number(src.stars) || 0)),
        bestTime: src.bestTime == null ? null : Number(src.bestTime),
        completed: Boolean(src.completed),
      };
    }
    if (!isVehicleUnlocked(merged, merged.selectedVehicle)) merged.selectedVehicle = 'trail-wrangler';
    return merged;
  } catch {
    return fallback;
  }
}

export function writeSave(storage: StorageLike | null, save: SaveData): void {
  if (!storage) return;
  storage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function isLevelUnlocked(save: SaveData, index: number): boolean {
  if (index <= 1) return true;
  const prev = LEVELS.find((l) => l.index === index - 1);
  if (!prev) return false;
  return Boolean(save.levels[prev.id]?.completed);
}

export function isVehicleUnlocked(save: SaveData, id: VehicleId): boolean {
  if (save.unlockAll) return true;
  return save.unlockedVehicles.includes(id);
}

export function unlockVehicle(save: SaveData, id: VehicleId): SaveData {
  const spec = VEHICLES.find((v) => v.id === id);
  if (!spec) return save;
  if (isVehicleUnlocked(save, id)) return { ...save, selectedVehicle: id };
  if (save.coins < spec.unlockCost) return save;
  return {
    ...save,
    coins: save.coins - spec.unlockCost,
    unlockedVehicles: [...save.unlockedVehicles, id],
    selectedVehicle: id,
  };
}

export function applyLevelResult(
  save: SaveData,
  level: LevelDef,
  time: number,
  pickups: number,
): { save: SaveData; stars: 1 | 2 | 3; coins: number } {
  const stars = starsForTime(level, time);
  const coins = coinReward(level, stars, pickups);
  const prev = save.levels[level.id] ?? { stars: 0, bestTime: null, completed: false };
  const bestTime = prev.bestTime == null ? time : Math.min(prev.bestTime, time);
  return {
    stars,
    coins,
    save: {
      ...save,
      coins: save.coins + coins,
      levels: {
        ...save.levels,
        [level.id]: {
          stars: Math.max(prev.stars, stars),
          bestTime,
          completed: true,
        },
      },
    },
  };
}

export function setUnlockAll(save: SaveData, on: boolean): SaveData {
  return { ...save, unlockAll: on };
}

export function totalStars(save: SaveData): number {
  return LEVELS.reduce((sum, level) => sum + (save.levels[level.id]?.stars ?? 0), 0);
}

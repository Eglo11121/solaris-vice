import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import {
  applyLevelResult,
  defaultSave,
  isLevelUnlocked,
  isVehicleUnlocked,
  loadSave,
  setUnlockAll,
  totalStars,
  unlockVehicle,
  writeSave,
  type StorageLike,
} from './progression';

function memoryStore(init: Record<string, string> = {}): StorageLike {
  const data = { ...init };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe('progression', () => {
  it('starts with level 1 and the Trail Wrangler unlocked', () => {
    const save = defaultSave();
    expect(isLevelUnlocked(save, 1)).toBe(true);
    expect(isLevelUnlocked(save, 2)).toBe(false);
    expect(isVehicleUnlocked(save, 'trail-wrangler')).toBe(true);
    expect(isVehicleUnlocked(save, 'summit-monster')).toBe(false);
    expect(save.coins).toBeGreaterThan(0);
  });

  it('unlocks the next level and stores stars after a finish', () => {
    let save = defaultSave();
    const result = applyLevelResult(save, LEVELS[0], LEVELS[0].parTime - 2, 8);
    save = result.save;
    expect(result.stars).toBe(3);
    expect(save.levels[LEVELS[0].id].completed).toBe(true);
    expect(save.levels[LEVELS[0].id].stars).toBe(3);
    expect(isLevelUnlocked(save, 2)).toBe(true);
    expect(totalStars(save)).toBe(3);
    expect(save.coins).toBeGreaterThan(defaultSave().coins);
  });

  it('spends coins to unlock vehicles and honors unlock-all', () => {
    let save = defaultSave();
    save = { ...save, coins: 2000 };
    save = unlockVehicle(save, 'highland-defender');
    expect(isVehicleUnlocked(save, 'highland-defender')).toBe(true);
    expect(save.selectedVehicle).toBe('highland-defender');
    save = { ...save, coins: 0 };
    save = unlockVehicle(save, 'summit-monster');
    expect(isVehicleUnlocked(save, 'summit-monster')).toBe(false);
    save = setUnlockAll(save, true);
    expect(isVehicleUnlocked(save, 'summit-monster')).toBe(true);
  });

  it('round-trips save data through storage', () => {
    const storage = memoryStore();
    let save = defaultSave();
    save = applyLevelResult(save, LEVELS[0], 70, 4).save;
    save = { ...save, muted: true, selectedVehicle: 'trail-wrangler' };
    writeSave(storage, save);
    const loaded = loadSave(storage);
    expect(loaded.levels[LEVELS[0].id].completed).toBe(true);
    expect(loaded.muted).toBe(true);
    expect(loaded.coins).toBe(save.coins);
  });
});

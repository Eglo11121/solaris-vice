import { clamp } from './math';

export const MAX_HEALTH = 100;
export const WRECK_RESPAWN_DELAY = 1.65;

export interface Integrity {
  health: number;
  wrecked: boolean;
  wreckT: number;
  lastHit: number;
}

export function createIntegrity(): Integrity {
  return { health: MAX_HEALTH, wrecked: false, wreckT: 0, lastHit: 0 };
}

export function resetIntegrity(state: Integrity): void {
  state.health = MAX_HEALTH;
  state.wrecked = false;
  state.wreckT = 0;
  state.lastHit = 0;
}

/** Impact 0..1 from physics, speed in m/s. Heavier hits chew more integrity. */
export function applyImpact(state: Integrity, impact: number, speed: number, mass = 1): number {
  if (state.wrecked || impact <= 0.12) return 0;
  const closing = Math.abs(speed);
  if (closing < 7 && impact < 0.35) return 0;
  const raw = (impact * 18 + Math.max(0, closing - 8) * 0.85) * mass;
  const dmg = clamp(raw, 0, 46);
  state.health = clamp(state.health - dmg, 0, MAX_HEALTH);
  state.lastHit = 0.35;
  if (state.health <= 0) {
    state.health = 0;
    state.wrecked = true;
    state.wreckT = WRECK_RESPAWN_DELAY;
  }
  return dmg;
}

export function tickIntegrity(state: Integrity, dt: number): boolean {
  state.lastHit = Math.max(0, state.lastHit - dt);
  if (!state.wrecked) return false;
  state.wreckT -= dt;
  return state.wreckT <= 0;
}

export function damageStage(health: number): 'ok' | 'hurt' | 'critical' | 'wrecked' {
  if (health <= 0) return 'wrecked';
  if (health < 28) return 'critical';
  if (health < 62) return 'hurt';
  return 'ok';
}

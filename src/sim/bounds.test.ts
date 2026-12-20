import { describe, expect, it } from 'vitest';
import { WORLD, clampToWorld, insideWorld, nearBoundary } from './bounds';
import { applyImpact, createIntegrity, damageStage, tickIntegrity } from './damage';
import { RateLimiter, escapeHtml, sanitizeChat, sanitizeName } from './chat';
import { VEHICLES } from './garage';
import { createFlyer, stepFlyer } from './physics';

describe('world dome', () => {
  it('clamps a car that tries to leave the map and bounces it inward', () => {
    const hit = clampToWorld(WORLD.maxX + 12, 0, 0, 20, 0);
    expect(hit.hit).toBe(true);
    expect(hit.x).toBe(WORLD.maxX);
    expect(hit.vx).toBeLessThan(0);
    expect(insideWorld(hit.x, hit.z)).toBe(true);
  });

  it('caps altitude at the dome ceiling', () => {
    const hit = clampToWorld(0, WORLD.maxY + 20, 0);
    expect(hit.ceiling).toBe(true);
    expect(hit.y).toBe(WORLD.maxY);
    expect(nearBoundary(0, WORLD.maxY - 2, 0)).toBe(true);
  });
});

describe('vehicle integrity', () => {
  it('chips health on a fast crash and wrecks at zero', () => {
    const hull = createIntegrity();
    applyImpact(hull, 0.8, 32, 1);
    expect(hull.health).toBeLessThan(100);
    for (let i = 0; i < 8; i++) applyImpact(hull, 1, 40, 1.2);
    expect(hull.wrecked).toBe(true);
    expect(damageStage(hull.health)).toBe('wrecked');
    hull.wreckT = 0.01;
    expect(tickIntegrity(hull, 0.02)).toBe(true);
  });
});

describe('chat sanitizing', () => {
  it('strips markup and limits length', () => {
    expect(sanitizeChat('  <script>alert(1)</script> hi  ')).toContain('script');
    expect(sanitizeChat('a'.repeat(400)).length).toBe(160);
    expect(sanitizeName('<b>Neo</b>')).toBe('bNeo/b');
    expect(escapeHtml('<x>')).toBe('&lt;x&gt;');
  });

  it('rate-limits a noisy sender', () => {
    const limit = new RateLimiter();
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) expect(limit.allow('p1', now + i)).toBe(true);
    expect(limit.allow('p1', now + 10)).toBe(false);
    expect(limit.allow('p2', now + 10)).toBe(true);
  });
});

describe('free fleet and saucer flight', () => {
  it('unlocks every vehicle from the start, including flyers', () => {
    expect(VEHICLES.length).toBeGreaterThanOrEqual(12);
    expect(VEHICLES.every((v) => v.unlocked)).toBe(true);
    expect(VEHICLES.some((v) => v.id === 'solaris-saucer' && v.flying)).toBe(true);
    expect(VEHICLES.some((v) => v.id === 'nova-flyer' && v.flying)).toBe(true);
    expect(VEHICLES.some((v) => v.id === 'volt-sedan')).toBe(true);
    expect(VEHICLES.some((v) => v.id === 'harbor-semi')).toBe(true);
  });

  it('lets a saucer climb and yaw right without leaving a sane pose', () => {
    const body = createFlyer(0, 0, 0);
    const y0 = body.y;
    for (let i = 0; i < 20; i++) {
      stepFlyer(body, { throttle: 1, steer: 1, brake: false, handbrake: false, nitro: false, climb: 1 }, 0.05);
    }
    expect(body.y).toBeGreaterThan(y0);
    expect(body.heading).toBeLessThan(0);
    expect(Number.isFinite(body.x + body.z + body.y)).toBe(true);
  });
});

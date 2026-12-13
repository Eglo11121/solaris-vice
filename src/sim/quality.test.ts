import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUALITY,
  QUALITY_PRESETS,
  cycleQuality,
  postProcessingSupported,
  shouldUsePostProcessing,
} from './quality';
import { DEFAULT_TIME, TIME_CYCLE, nextTime, timeById } from './time';

describe('graphics quality and post-processing', () => {
  it('defaults to High with a 2048 shadow map and selective bloom', () => {
    expect(DEFAULT_QUALITY).toBe('high');
    const high = QUALITY_PRESETS.high;
    expect(high.label).toBe('High');
    expect(high.shadowMapSize).toBe(2048);
    expect(high.bloom).toBe(true);
    expect(high.bloomThreshold).toBeGreaterThanOrEqual(1);
    expect(high.bloomStrength).toBeLessThanOrEqual(0.85);
  });

  it('keeps Ultra sharp and turns bloom off for Performance', () => {
    expect(QUALITY_PRESETS.ultra.shadowMapSize).toBe(2048);
    expect(QUALITY_PRESETS.ultra.bloomStrength).toBeGreaterThan(QUALITY_PRESETS.high.bloomStrength);
    expect(QUALITY_PRESETS.ultra.bloomThreshold).toBeGreaterThan(0.9);
    expect(QUALITY_PRESETS.performance.bloom).toBe(false);
    expect(QUALITY_PRESETS.performance.shadowMapSize).toBe(1024);
    expect(QUALITY_PRESETS.performance.pixelRatioCap).toBe(1);
  });

  it('cycles quality without leaving the three presets', () => {
    expect(cycleQuality('high')).toBe('ultra');
    expect(cycleQuality('ultra')).toBe('performance');
    expect(cycleQuality('performance')).toBe('high');
  });

  it('falls back when the context cannot render float targets', () => {
    const missing = { floatColorBuffer: false, halfFloatColorBuffer: false, framebufferFloatOk: false };
    expect(postProcessingSupported(missing)).toBe(false);
    expect(shouldUsePostProcessing('high', missing)).toBe(false);
    expect(shouldUsePostProcessing('ultra', { ...missing, framebufferFloatOk: true })).toBe(true);
    expect(shouldUsePostProcessing('performance', { ...missing, floatColorBuffer: true })).toBe(false);
  });
});

describe('time of day', () => {
  it('starts at neon sunset and cycles through the four looks', () => {
    expect(DEFAULT_TIME).toBe('neon-sunset');
    expect(TIME_CYCLE[0]).toBe('neon-sunset');
    expect(nextTime('neon-sunset')).toBe('midnight-neon');
    expect(nextTime('midnight-neon')).toBe('tropical-noon');
    expect(nextTime('tropical-noon')).toBe('golden-dawn');
    expect(nextTime('golden-dawn')).toBe('neon-sunset');
  });

  it('turns headlights and wet roads on at sunset and midnight', () => {
    const sunset = timeById('neon-sunset');
    const midnight = timeById('midnight-neon');
    const noon = timeById('tropical-noon');
    const dawn = timeById('golden-dawn');
    expect(sunset.headlights).toBe(true);
    expect(midnight.headlights).toBe(true);
    expect(midnight.wetness).toBe(1);
    expect(midnight.neon).toBeGreaterThan(sunset.neon);
    expect(noon.headlights).toBe(false);
    expect(noon.wetness).toBe(0);
    expect(dawn.headlights).toBe(false);
    expect(noon.sunIntensity).toBeGreaterThan(sunset.sunIntensity);
  });
});

export type GraphicsQuality = 'ultra' | 'high' | 'performance';

export interface GraphicsSettings {
  id: GraphicsQuality;
  label: string;
  shadowMapSize: 2048 | 1024 | 0;
  shadows: boolean;
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  pixelRatioCap: number;
  traffic: number;
  pedestrians: number;
  particles: number;
}

/**
 * Bloom thresholds are in linear HDR (composer renders before ACES).
 * Values above ~1 keep neon, headlights, and the sun disc glowing
 * without lifting midtones into a washed-out veil.
 */
export const QUALITY_PRESETS: Record<GraphicsQuality, GraphicsSettings> = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    shadowMapSize: 2048,
    shadows: true,
    bloom: true,
    bloomStrength: 0.58,
    bloomRadius: 0.46,
    bloomThreshold: 1.12,
    pixelRatioCap: 1.75,
    traffic: 16,
    pedestrians: 28,
    particles: 360,
  },
  high: {
    id: 'high',
    label: 'High',
    shadowMapSize: 2048,
    shadows: true,
    bloom: true,
    bloomStrength: 0.42,
    bloomRadius: 0.4,
    bloomThreshold: 1.2,
    pixelRatioCap: 1.35,
    traffic: 12,
    pedestrians: 20,
    particles: 240,
  },
  performance: {
    id: 'performance',
    label: 'Performance',
    shadowMapSize: 1024,
    shadows: true,
    bloom: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 2,
    pixelRatioCap: 1,
    traffic: 8,
    pedestrians: 10,
    particles: 80,
  },
};

export const DEFAULT_QUALITY: GraphicsQuality = 'high';

export const QUALITY_ORDER: GraphicsQuality[] = ['performance', 'high', 'ultra'];

export function cycleQuality(current: GraphicsQuality): GraphicsQuality {
  const i = QUALITY_ORDER.indexOf(current);
  return QUALITY_ORDER[(i + 1) % QUALITY_ORDER.length];
}

export interface FloatTargetCaps {
  floatColorBuffer: boolean;
  halfFloatColorBuffer: boolean;
  framebufferFloatOk: boolean;
}

/** True when HDR bloom targets are safe to allocate. */
export function postProcessingSupported(caps: FloatTargetCaps): boolean {
  return caps.framebufferFloatOk || caps.floatColorBuffer || caps.halfFloatColorBuffer;
}

export function shouldUsePostProcessing(quality: GraphicsQuality, caps: FloatTargetCaps): boolean {
  if (!QUALITY_PRESETS[quality].bloom) return false;
  return postProcessingSupported(caps);
}

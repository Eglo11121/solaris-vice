import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  LinearMipmapLinearFilter,
  LinearFilter,
  type Texture,
} from 'three';
import type { BiomeId, Surface } from '../sim/levels';
import { fbm, hash2 } from '../sim/math';

function canvas(size: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas unsupported');
  return { c, ctx };
}

function finish(c: HTMLCanvasElement, repeat: number, srgb = true): CanvasTexture {
  const tex = new CanvasTexture(c);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  if (srgb) tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function paintNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  base: [number, number, number],
  variance: number,
  seed: number,
  speck = 18,
): void {
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x / 28, y / 28, seed, 5);
      const n2 = fbm(x / 9, y / 9, seed + 3, 3);
      const pebble = hash2(x, y, seed) > 0.985 ? speck : 0;
      const i = (y * size + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, base[0] + (n - 0.5) * variance + (n2 - 0.5) * variance * 0.45 + pebble));
      img.data[i + 1] = Math.max(0, Math.min(255, base[1] + (n - 0.5) * variance * 0.85 + (n2 - 0.5) * 12 + pebble * 0.7));
      img.data[i + 2] = Math.max(0, Math.min(255, base[2] + (n - 0.5) * variance * 0.6 + pebble * 0.4));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function makeAlbedo(kind: Surface | 'bark' | 'foliage' | 'plank' | 'banner', seed = 1): CanvasTexture {
  const size = 256;
  const { c, ctx } = canvas(size);
  switch (kind) {
    case 'dirt':
      paintNoise(ctx, size, [122, 92, 58], 46, seed, 22);
      break;
    case 'mud':
      paintNoise(ctx, size, [62, 48, 32], 28, seed, 8);
      break;
    case 'rock':
      paintNoise(ctx, size, [118, 108, 96], 40, seed, 16);
      break;
    case 'grass':
      paintNoise(ctx, size, [74, 112, 52], 38, seed, 10);
      break;
    case 'sand':
      paintNoise(ctx, size, [186, 142, 86], 32, seed, 12);
      break;
    case 'snow':
      paintNoise(ctx, size, [226, 232, 236], 18, seed, 6);
      break;
    case 'ice':
      paintNoise(ctx, size, [186, 210, 222], 16, seed, 4);
      break;
    case 'water':
      paintNoise(ctx, size, [46, 92, 108], 22, seed, 4);
      break;
    case 'wood':
    case 'plank':
      paintNoise(ctx, size, [132, 92, 52], 24, seed, 6);
      ctx.strokeStyle = 'rgba(70, 42, 22, 0.35)';
      for (let y = 0; y < size; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + 2);
        ctx.stroke();
      }
      break;
    case 'bark':
      paintNoise(ctx, size, [86, 58, 36], 30, seed, 8);
      break;
    case 'foliage':
      paintNoise(ctx, size, [46, 92, 42], 36, seed, 8);
      break;
    case 'banner':
      ctx.fillStyle = '#d4652a';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#f0d2a0';
      ctx.fillRect(0, size * 0.42, size, size * 0.16);
      break;
    default:
      paintNoise(ctx, size, [120, 100, 70], 30, seed);
  }
  return finish(c, 1);
}

export function makeNormal(seed = 2, strength = 2.4): CanvasTexture {
  const size = 256;
  const { c, ctx } = canvas(size);
  const img = ctx.createImageData(size, size);
  const h = (x: number, y: number) => fbm(x / 18, y / 18, seed, 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const i = (y * size + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, 128 + dx * 127));
      img.data[i + 1] = Math.max(0, Math.min(255, 128 + dy * 127));
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(c, 1, false);
}

export function makeRoughness(kind: Surface, seed = 4): CanvasTexture {
  const size = 128;
  const { c, ctx } = canvas(size);
  const base = kind === 'ice' || kind === 'water' ? 40 : kind === 'mud' ? 90 : kind === 'wood' ? 150 : 190;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(x / 12, y / 12, seed, 3);
      const v = Math.max(0, Math.min(255, base + (n - 0.5) * 50));
      const i = (y * size + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(c, 1, false);
}

export interface TerrainMaps {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
}

const cache = new Map<string, TerrainMaps>();

export function biomeGroundMaps(biome: BiomeId): TerrainMaps {
  const key = `ground-${biome}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const surface: Surface = biome === 'canyon' ? 'sand' : biome === 'snow' ? 'snow' : biome === 'forest' ? 'grass' : 'grass';
  const maps = {
    map: makeAlbedo(surface, biome.length * 11),
    normalMap: makeNormal(biome.length * 5, biome === 'canyon' ? 3.2 : 2.2),
    roughnessMap: makeRoughness(surface, 7),
  };
  maps.map.repeat.set(18, 18);
  maps.normalMap.repeat.set(18, 18);
  maps.roughnessMap.repeat.set(18, 18);
  cache.set(key, maps);
  return maps;
}

export function trailMaps(surface: Surface): TerrainMaps {
  const key = `trail-${surface}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const maps = {
    map: makeAlbedo(surface, surface.length * 13),
    normalMap: makeNormal(surface.length * 3, surface === 'rock' ? 3.6 : 2.0),
    roughnessMap: makeRoughness(surface, 9),
  };
  cache.set(key, maps);
  return maps;
}

import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Texture } from 'three';

function canvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const ctx = el.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return { canvas: el, ctx };
}

function tex(el: HTMLCanvasElement, repeat = false): CanvasTexture {
  const texture = new CanvasTexture(el);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  texture.needsUpdate = true;
  return texture;
}

function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function asphaltTexture(): Texture {
  const { canvas: el, ctx } = canvas(1024, 1024);
  ctx.fillStyle = '#1a1d22';
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) {
    const x = (hash(i, 1) * 1024) | 0;
    const y = (hash(i, 2) * 1024) | 0;
    const shade = 18 + ((hash(i, 3) * 28) | 0);
    ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(8,8,10,0.28)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(280, 0);
  ctx.bezierCurveTo(300, 260, 250, 620, 310, 1024);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(740, 0);
  ctx.bezierCurveTo(710, 300, 770, 640, 720, 1024);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillRect(180, 0, 220, 1024);
  ctx.fillRect(620, 0, 220, 1024);
  return tex(el, true);
}

export function racingLineTexture(): Texture {
  const { canvas: el, ctx } = canvas(256, 1024);
  ctx.clearRect(0, 0, 256, 1024);
  ctx.fillStyle = 'rgba(245,248,252,0.92)';
  ctx.fillRect(18, 0, 14, 1024);
  ctx.fillRect(224, 0, 14, 1024);
  ctx.fillStyle = '#f4d15a';
  for (let y = 24; y < 1024; y += 96) ctx.fillRect(116, y, 24, 52);
  return tex(el, true);
}

export function curbTexture(): Texture {
  const { canvas: el, ctx } = canvas(256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#d7263d' : '#f4f1ea';
    ctx.fillRect(0, y, 256, 32);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 0, 256, 8);
  return tex(el, true);
}

export function grassTexture(): Texture {
  const { canvas: el, ctx } = canvas(512, 512);
  ctx.fillStyle = '#3d6b3a';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2400; i++) {
    const g = 70 + ((hash(i, 8) * 70) | 0);
    ctx.fillStyle = `rgb(${28 + (i % 18)},${g},${32})`;
    ctx.fillRect(hash(i, 9) * 512, hash(i, 10) * 512, 2, 3);
  }
  return tex(el, true);
}

export function gravelTexture(): Texture {
  const { canvas: el, ctx } = canvas(512, 512);
  ctx.fillStyle = '#8a8174';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    const s = 90 + ((hash(i, 11) * 70) | 0);
    ctx.fillStyle = `rgb(${s},${s - 8},${s - 18})`;
    ctx.fillRect(hash(i, 12) * 512, hash(i, 13) * 512, 3, 2);
  }
  return tex(el, true);
}

export function grandstandTexture(): Texture {
  const { canvas: el, ctx } = canvas(512, 256);
  ctx.fillStyle = '#8d8680';
  ctx.fillRect(0, 0, 512, 256);
  const seats = ['#d7263d', '#f0c14a', '#2f6fed', '#f4f1ea', '#1f8a45'];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 32; col++) {
      ctx.fillStyle = seats[(row * 3 + col) % seats.length];
      ctx.fillRect(8 + col * 16, 12 + row * 28, 12, 18);
    }
  }
  return tex(el, true);
}

export function checkeredTexture(): Texture {
  const { canvas: el, ctx } = canvas(256, 64);
  const s = 16;
  for (let y = 0; y < 64; y += s) {
    for (let x = 0; x < 256; x += s) {
      ctx.fillStyle = ((x + y) / s) % 2 === 0 ? '#111' : '#f4f1ea';
      ctx.fillRect(x, y, s, s);
    }
  }
  return tex(el, false);
}

export function crosswalkTexture(): Texture {
  const { canvas: el, ctx } = canvas(512, 512);
  ctx.fillStyle = '#262a30';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#f2f4f7';
  for (let i = 0; i < 6; i++) {
    const o = 36 + i * 28;
    ctx.fillRect(o, 8, 16, 70);
    ctx.fillRect(o, 434, 16, 70);
    ctx.fillRect(8, o, 70, 16);
    ctx.fillRect(434, o, 70, 16);
  }
  return tex(el, false);
}

export function concreteTexture(): Texture {
  const { canvas: el, ctx } = canvas(256, 256);
  ctx.fillStyle = '#8d8680';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(60,54,50,0.45)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  return tex(el, true);
}

export function sandTexture(): Texture {
  const { canvas: el, ctx } = canvas(256, 256);
  ctx.fillStyle = '#e4c48a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = `rgba(160,110,50,${hash(i, 4) * 0.25})`;
    ctx.fillRect(hash(i, 5) * 256, hash(i, 6) * 256, 2, 2);
  }
  return tex(el, true);
}

export function woodTexture(): Texture {
  const { canvas: el, ctx } = canvas(256, 256);
  for (let x = 0; x < 256; x += 16) {
    const g = 92 + (hash(x, 2) * 40);
    ctx.fillStyle = `rgb(${g + 40},${g - 10},${g - 40})`;
    ctx.fillRect(x, 0, 15, 256);
    ctx.fillStyle = 'rgba(40,20,8,0.25)';
    ctx.fillRect(x + 14, 0, 2, 256);
  }
  return tex(el, true);
}

export interface FacadeMaps {
  albedo: Texture;
  emissive: Texture;
}

function facade(style: 'deco' | 'tower' | 'plaza'): FacadeMaps {
  const { canvas: albedo, ctx } = canvas(256, 512);
  const { canvas: glow, ctx: g } = canvas(256, 512);
  const base = style === 'tower' ? '#121826' : style === 'plaza' ? '#241820' : '#1a1722';
  const trim = style === 'tower' ? '#39f0ff' : style === 'plaza' ? '#ff4f9a' : '#f0c15a';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 512);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 512);
  const floors = 16;
  const cols = 6;
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const x = 18 + c * 40;
      const y = 16 + f * 31;
      const lit = hash(f + style.length, c + 3) > (style === 'tower' ? 0.25 : 0.4);
      const cool = hash(c, f) > 0.72;
      ctx.fillStyle = lit ? (cool ? '#b7fff6' : '#ffe0b0') : '#0c0d14';
      ctx.fillRect(x, y, 26, 18);
      if (lit) {
        g.fillStyle = cool ? '#7dfff0' : '#ffd2a1';
        g.fillRect(x, y, 26, 18);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, 12 + f * 31 + 20, 256, 3);
  }
  ctx.fillStyle = trim;
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 0, 8, 512);
  ctx.fillRect(248, 0, 8, 512);
  g.fillStyle = trim;
  g.fillRect(0, 0, 256, 10);
  g.fillRect(0, 0, 8, 512);
  g.fillRect(248, 0, 8, 512);
  if (style === 'deco') {
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 40, 200, 420);
  }
  return { albedo: tex(albedo, true), emissive: tex(glow, true) };
}

const facadeCache: Partial<Record<'deco' | 'tower' | 'plaza', FacadeMaps>> = {};

export function facadeTextures(style: 'deco' | 'tower' | 'plaza'): FacadeMaps {
  facadeCache[style] ??= facade(style);
  return facadeCache[style]!;
}

export function billboardTexture(label: string, accent: string): Texture {
  const { canvas: el, ctx } = canvas(512, 128);
  ctx.fillStyle = '#07060d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;
  ctx.fillStyle = accent;
  ctx.font = '700 54px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 68);
  return tex(el, false);
}

export function leafTexture(): Texture {
  const { canvas: el, ctx } = canvas(128, 64);
  ctx.clearRect(0, 0, 128, 64);
  ctx.fillStyle = '#1f8a45';
  ctx.beginPath();
  ctx.ellipse(64, 32, 58, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#39d16a';
  ctx.beginPath();
  ctx.ellipse(70, 30, 36, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  return tex(el, false);
}

export function haloTexture(): Texture {
  const { canvas: el, ctx } = canvas(128, 128);
  const grd = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,244,220,0.95)');
  grd.addColorStop(0.25, 'rgba(255,210,140,0.45)');
  grd.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  return tex(el, false);
}

export function softParticleTexture(): Texture {
  const { canvas: el, ctx } = canvas(64, 64);
  const grd = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  return tex(el, false);
}

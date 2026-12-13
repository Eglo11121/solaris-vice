import { clamp } from "../engine/math";

export interface Playstyle {
  speed: number;
  getaway: number;
  stealth: number;
  stunt: number;
}

export type StyleTag = "speed" | "getaway" | "stealth" | "stunt" | "balanced";

export function emptyPlaystyle(): Playstyle {
  return { speed: 0.12, getaway: 0.08, stealth: 0.18, stunt: 0.06 };
}

export function observePlaystyle(
  p: Playstyle,
  sample: { speed: number; stars: number; onFoot: boolean; airborne: boolean; dt: number },
): Playstyle {
  const k = 1 - Math.exp(-clamp(sample.dt, 0, 0.05) * 0.45);
  const speedSig = sample.onFoot ? 0 : clamp(sample.speed / 42, 0, 1);
  const getawaySig = !sample.onFoot && sample.stars > 0 ? clamp(0.4 + sample.stars * 0.12, 0, 1) : 0;
  const stealthSig = sample.onFoot && sample.stars === 0 ? 0.72 : sample.stars === 0 && sample.speed < 18 ? 0.32 : 0.04;
  const stuntSig = sample.airborne ? 1 : 0;
  return {
    speed: p.speed + (speedSig - p.speed) * k,
    getaway: p.getaway + (getawaySig - p.getaway) * k,
    stealth: p.stealth + (stealthSig - p.stealth) * k,
    stunt: p.stunt + (stuntSig - p.stunt) * k,
  };
}

export function dominantStyle(p: Playstyle): StyleTag {
  const ranked: [StyleTag, number][] = [
    ["speed", p.speed],
    ["getaway", p.getaway],
    ["stealth", p.stealth],
    ["stunt", p.stunt],
  ];
  ranked.sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] < 0.22) return "balanced";
  return ranked[0][0];
}

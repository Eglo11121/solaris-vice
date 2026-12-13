/** Original-fiction filter. The bay, the fixer, and the radio stay off any other franchise's names. */
export const ORIGINALITY_BAN =
  /\b(gta|grand theft|rockstar|vice city|los santos|liberty city|san andreas|leonida|lucia|jason duval|niko bellic)\b/i;

const DJ_POOL = [
  "DJ Sol: Lumen FM, live from the Solara roof. The tide is neon and the lanes are open.",
  "DJ Sol: Midtown glass is throwing the sun back. If you're driving, you're the show.",
  "DJ Sol: Dock Nine reports a quiet crane and a loud ocean. We prefer the ocean.",
  "DJ Sol: This next stretch is for anyone who takes the boulevard like it was built for them.",
  "DJ Sol: Apogee Safehouse sends no mail and excellent rumors. Baywave does not confirm either.",
  "DJ Sol: Palms, pier lights, and a city that refuses to sit down. You're in Solaris Bay.",
];

export interface DjContext {
  stars: number;
  speed: number;
  night: number;
  golden: number;
  mission: string | null;
  index: number;
}

export function djLine(ctx: DjContext): string {
  if (ctx.stars >= 4) {
    return "DJ Sol: SBA has the whole bay lit. Someone out there is collecting constellations.";
  }
  if (ctx.stars >= 2) {
    return "DJ Sol: Patrol bands just spiked across Solara. Ease through midtown, or don't.";
  }
  if (ctx.stars === 1) {
    return "DJ Sol: One star on the wire. The boulevard is still yours if you stay smooth.";
  }
  if (ctx.mission) return `DJ Sol: Contract chatter on Lumen FM — ${ctx.mission}.`;
  if (ctx.speed > 36) return "DJ Sol: That engine note is doing numbers. Baywave stays with you.";
  if (ctx.night > 0.65) return "DJ Sol: Neon tide is in. Lumen FM riding shotgun until sunrise.";
  if (ctx.golden > 0.45) return "DJ Sol: Golden hour on Solara Boulevard. Windows down, city glowing.";
  return DJ_POOL[Math.abs(ctx.index) % DJ_POOL.length];
}

export function djPool(): readonly string[] {
  return DJ_POOL;
}

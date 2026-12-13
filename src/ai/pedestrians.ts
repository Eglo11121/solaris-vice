export type PedAction = "stroll" | "idle" | "flee" | "scatter" | "down";

export interface PedChoice {
  action: PedAction;
  utility: number;
  reason: string;
}

/** Utility pick for ambient walkers. Flee and sirens outrank a stroll. */
export function choosePedAction(input: {
  vehicleDist: number;
  vehicleSpeed: number;
  sirenDist: number;
  down: boolean;
}): PedChoice {
  if (input.down) {
    return { action: "down", utility: 1, reason: "Down after a collision." };
  }
  const flee = input.vehicleDist < 7 && input.vehicleSpeed > 9 ? 0.93 : input.vehicleDist < 4.2 ? 0.58 : 0;
  const scatter = input.sirenDist < 16 ? 0.8 : 0;
  const options: PedChoice[] = [
    { action: "flee", utility: flee, reason: "Fast vehicle inside personal space — sprint clear." },
    { action: "scatter", utility: scatter, reason: "Siren nearby — step off the roadway." },
    { action: "stroll", utility: 0.46, reason: "Following the promenade." },
    { action: "idle", utility: 0.2, reason: "Watching the water." },
  ];
  options.sort((a, b) => b.utility - a.utility);
  return options[0];
}

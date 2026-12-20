# Solaris Offroad 4x4

A sunlit 3D offroad trail game. Drive a lifted 4x4 across alpine valleys, muddy forest gorges, red rock canyons, and snowy peak passes. Hit checkpoints, collect coins, and unlock heavier rigs.

No external API keys. Terrain, vehicles, audio, and UI all run in the browser.

## Play

```bash
npm install
npm run dev
```

Production:

```bash
npm test
npm run build
npm start
```

## Drive

| Key | Action |
| --- | --- |
| WASD / arrows | Steer and throttle |
| Space | Brake / reverse |
| Shift | Nitro boost |
| Q | Toggle 4WD / diff lock |
| R | Reset to last checkpoint |
| C | Cycle chase / hood / far camera |
| Esc | Pause |

Touch: left/right pads, gas, brake, 4WD, and boost.

Ten handcrafted levels, five vehicles, stars and coins saved in `localStorage`. **Free Test Drive / Unlock All** is on the garage screen.

## Tests

Vitest covers terrain height and surface sampling, level definitions, vehicle physics, and progression.

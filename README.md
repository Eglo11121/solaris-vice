# Solaris Vice

Original neon-coastal open-world driving game set in **Solaris Bay**. Steal the sunset in a sculpted supercar, outrun the Solaris Bay Authority, and take the long way home: elevated metro, rooftop elevators, and a parachute over the pier.

No external API keys. Everything — city, audio, traffic, and the police director — runs in the browser.

## Play

```bash
npm install
npm run dev
```

Production build:

```bash
npm test
npm run build
npm run preview
```

## Drive

| Key | Action |
| --- | --- |
| WASD / arrows | Drive, walk, or glide |
| Space | Handbrake in a car · jump on foot · deploy or cut the parachute |
| Shift | Nitro in a car · sprint on foot |
| F | Enter or exit the vehicle |
| E | Board the Solaris Metro, ride an elevator, or disembark |
| V | Open the free garage — every car, truck, flyer, and saucer is unlocked |
| C | Cycle paint and matching underglow |
| P | Photo mode — orbit with the mouse or arrow keys |
| G | Vesper contracts |
| I | SBA tactical director |
| T | Neon Sunset, Midnight Neon, Tropical Noon, Golden Dawn |
| M | Mute Lumen FM, the engine, and the siren |
| N | Next Lumen FM track |
| Esc | Pause and graphics quality |

Graphics quality (**Ultra / High / Performance**, default **High**) lives on the title screen, the pause menu, and the API. High and Ultra use a 2048² shadow map that follows the player, ACES filmic tone mapping, and a bloom pass on the neon. If the WebGL context cannot allocate float render targets, the game renders directly.

Android / touch: on-screen **LEFT / RIGHT / GAS / BRAKE / NITRO** with multi-touch. Flying cars and the Solaris Saucer climb with **Space** and descend with **Ctrl**. A neon dome keeps every vehicle inside the bay. Hull damage shows on the HUD; a wreck opens **Restart / New Car**, which asks an Android ad bridge when one is present and otherwise respawns immediately.

**Multiplayer** is optional from the title screen. Chat is XSS-safe, length-limited, and rate-limited. Single-player works with no server connection.

## What's in the bay

- **Solaris GT-X**, **Vesper Cyber-Bike**, and **Apex Interceptor** — physical paint (`metalness 0.78`, `roughness 0.18`, `clearcoat 1`), glass, headlights, brake lights, underglow, and nitro. The Interceptor shoves SBA roadblocks aside.
- Six paints: Miami Magenta, Cyber Cyan, Solar Gold, Emerald Pulse, Midnight Violet, Crimson Flare.
- **Solaris Metro** — elevated loop, three stations on the minimap, cinematic ride, hop off with E.
- **Solaris Tower**, **Palm Spire**, and **Vesper Plaza** — street elevators up to helipads. Walk off the roof and press Space to deploy the chute. WASD glides; Space cuts the canopy; landing detaches it.
- Five chevron stunt ramps (boardwalk, pier, downtown, harbor overpass, causeway). A fast launch drops the world to 0.45× speed for about 1.5s and pays a **STUNT JUMP!** bonus.
- SBA utility AI / GOAP director: pursuit, flanks, heat 3+ roadblocks on your predicted line, heat 4–5 helicopter with a searchlight. The inspector (`I`) shows the live scores and plan.
- Vesper contracts (`G`): drift score, neon checkpoints, courier runs, and evasion bounties, paid in cash and rep with a combo multiplier.
- Living traffic and pedestrians. Sidewalk driving makes people scatter.
- Procedural Lumen FM (three synthwave beds), engine, tire screech, siren, and wind.

## Tests

Vitest covers vehicle physics, the police director, contracts, traffic, graphics/post-processing config, the metro loop, elevator ascent, parachute glide, stunt slow-motion, the garage, and photo orbit.

```bash
npm test
```

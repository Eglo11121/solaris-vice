# Solaris Vice

**Play live:** https://solaris-vice-production.up.railway.app

Solaris Vice is an original neon-coastal open-world driving game set in **Solaris Bay**. Palm-lined Solara Boulevard runs between a downtown of glass towers, a neon nightlife strip, a beach boardwalk, a pier, and the industrial cranes of Dock Nine. You explore on foot or in a stolen car while an AI police director and an AI mission director react to how you play.

The game is self-contained. Geometry, textures, lighting, and audio are generated in code. There are no paid asset packs, no remote texture URLs, and **no API keys**.

## Features

- On-foot movement and four driveable originals: Neon Sports Coupe, Muscle Cruiser, Coastal Drift Buggy, and the SBA Interceptor, plus a mission hauler.
- Arcade drift: nitro, handbrake slides, surface grip (sand is loose; the buggy keeps more of it), ramps, and a speed-based camera FOV kick.
- A drivable city grid, animated ocean, beach, palms, emissive signage, ambient traffic, and pedestrians with a small utility AI.
- A full sunrise / day / golden hour / neon night cycle, plus a key that jumps straight to the next preset.
- A five-star wanted system. Heat decays slowly in view and faster once you break line of sight. Hidden suspects are hunted inside a search cone.
- An AI tactical director that assigns patrol, pursuit, flank, roadblock, and search roles from utility scores instead of rubber-banding every unit onto the player.
- An adaptive mission director that reads your playstyle and offers Neon Courier Run, Armored Convoy Intercept, VIP Getaway, or Skyline Stunt Showdown, with fixer dialogue and Lumen FM commentary.
- A Tab/I **AI Director** panel that shows the live goal, utility bars, squad orders, and the reason each unit was given its job.
- Procedural synthwave radio and synthesized engine, tire, siren, and contract stingers via the Web Audio API.
- Minimap with roads, the player, contracts, traffic, police vision cones, and the search cone.

## Controls

| Input | On foot | In a vehicle |
| --- | --- | --- |
| WASD / arrows | Move | Throttle and steer |
| Shift | Sprint | Nitro |
| Space | Jump | Handbrake |
| E or F | Enter the nearest car | Exit |
| Q / C or mouse drag | Orbit the camera | Orbit, then recenter |
| T | Cycle sunrise, day, golden hour, neon night | same |
| G | Accept the offered contract, or ask Vesper for one | same |
| Tab or I | AI Director inspector | same |
| R | Toggle Lumen FM | same |
| M | Mute | same |
| H | Controls overlay | same |

Stealing a car, ramming traffic, or hitting a pedestrian raises heat. Speeding only adds heat while a patrol unit can see you. Break line of sight and leave the search cone to cool off. Five stars with continuous line of sight fills a bust meter.

## Run and build

Requirements: Node.js 22+.

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`) and press **PLAY**.

```bash
npm test
npm run build
npm run preview
```

`npm test` runs Vitest. `npm run build` typechecks with `tsc --noEmit` and emits a static `dist/` folder. That folder is the deployable site for GitHub Pages or any static host. `railway.json` builds the same bundle and serves it for Railway.

## Architecture

```
src/engine/     loop, input, camera, renderer, sky, and the session that ticks the world
src/world/      Solaris Bay layout (roads, blocks, ramps) and the Three.js view
src/entities/   arcade vehicle and on-foot motion, plus meshes
src/ai/         wanted heat, tactical director, playstyle, pedestrians, radio copy
src/missions/   contract generator and stage machine
src/audio/      Web Audio synthwave radio and SFX
src/ui/         title screen, HUD, minimap, AI inspector
```

Simulation code does not import Three.js, so the AI and physics tests run in Node.

### AI Tactical Police Director

`src/ai/tacticalDirector.ts` is a small utility / GOAP planner.

1. Four goals score the situation: **patrol** (no heat), **intercept** (a unit can see you), **contain** (three or more stars and line of sight), and **search** (heat, but line of sight is broken).
2. The winning goal unlocks a role set. Containment wants a pursuit, a port flank, a starboard flank, and a roadblock. A one-star intercept only pursues. Search fans units through a cone.
3. Each active SBA car bids on the open roles. Pursuit utility favors units that can see you and are close. Flank utility favors the unit already on that side of your velocity. Roadblock utility favors the unit ahead of you.
4. Roles that would stack are claimed once. Leftover cars fold into the pursuit.
5. The roadblock target is a point ahead of your velocity, snapped onto the road network. Flanks snap onto a parallel road so they are not simply glued to your bumper.
6. Movement uses `nextWaypoint`: if the straight line crosses a building, the unit drives to an intersection on its current road first.

Line of sight is a 120° vision cone out to 72 meters, blocked by solid buildings. `src/ai/wanted.ts` turns crimes into heat, maps heat to stars with hysteresis so stars do not flicker, and opens the search cone from your last seen position and velocity. Inside the cone, heat falls slowly. Outside it, heat falls several times faster.

### Adaptive Mission Director

`src/ai/playstyle.ts` keeps an exponential moving average of four signals: high speed in a car, driving while wanted, quiet time on foot, and airtime. `src/missions/missions.ts` turns the dominant tag into contract weights:

- speed demon → Neon Courier Run, with some stunt work
- getaway driver → Armored Convoy Intercept and VIP Getaway
- stealth → VIP Getaway
- stunt → Skyline Stunt Showdown

Contracts are multi-stage (reach, board, intercept, deliver, evade, stunt). Vesper's lines change with the tag the director actually read. The inspector shows that sentence, the goal utilities, and each squad order.

### NPC utility

Pedestrians pick stroll, idle, flee, or scatter from utilities. A fast car in personal space outranks a promenade stroll. A nearby siren outranks idling. The same helper is what the tests assert.

## AI Tools & Models Used

This repository was architected, implemented, and tested with **Cursor Grok 4.7**, a coding agent in Cursor. The agent used that model to:

- Split the game into a pure simulation (wanted system, GOAP-style tactical director, mission generator, arcade vehicle step) and a Three.js view, so the AI could be tested without a GPU.
- Implement the police director, heat model, playstyle observer, contract generator, procedural city, shaders, and Web Audio radio.
- Write the Vitest suite that locks goal selection, search-cone decay, contract weighting, drift grip, and a short full-session drive.
- Run `npm test`, `npm run build`, and a headless Chrome pass against the running game.

No generative-image API, no music API, and no LLM call runs inside the game. The in-game "AI" is the deterministic director code above. It works with the repository cloned and nothing else configured. There are no secrets, tokens, or `.env` files.

## License

Original project code. All in-game names (Solaris Bay, Solara Boulevard, Vesper, DJ Sol, Lumen FM, SBA) are original fiction for this game.

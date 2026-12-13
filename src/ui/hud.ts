import type { Snapshot } from "../engine/session";

export interface Hud {
  setMode: (mode: "title" | "play") => void;
  toggleInspector: () => boolean;
  toggleHelp: () => void;
  setAudio: (state: { muted: boolean; radio: boolean }) => void;
  update: (snap: Snapshot) => void;
}

export function mountHud(host: HTMLElement, onPlay: () => void): Hud {
  host.insertAdjacentHTML(
    "beforeend",
    `
    <div id="ui">
      <div id="title">
        <div class="title-card">
          <p class="eyebrow">Solaris Bay</p>
          <h1><span>SOLARIS</span><span>VICE</span></h1>
          <p class="tag">Neon-coastal open world. Drive the boulevard, lose the patrol, take the contract.</p>
          <button id="play" type="button">PLAY</button>
          <div class="controls">
            <div><b>WASD / Arrows</b><span>Move and drive</span></div>
            <div><b>Shift</b><span>Sprint / nitro</span></div>
            <div><b>Space</b><span>Jump / handbrake</span></div>
            <div><b>E / F</b><span>Enter or exit a car</span></div>
            <div><b>Q / C or drag</b><span>Orbit camera</span></div>
            <div><b>T</b><span>Cycle time of day</span></div>
            <div><b>G</b><span>Take a contract</span></div>
            <div><b>Tab / I</b><span>AI director</span></div>
            <div><b>R / M</b><span>Radio / mute</span></div>
            <div><b>H</b><span>Controls</span></div>
          </div>
          <p class="fine">Original fiction, code, geometry, and audio. No accounts and no API keys.</p>
        </div>
      </div>
      <div id="hud" class="hidden">
        <div class="top-left">
          <div class="cash" id="cash">$250</div>
          <div class="respect">RESPECT <b id="respect">0</b></div>
          <div class="clock" id="clock">Golden Hour</div>
        </div>
        <div class="stars" id="stars"></div>
        <canvas id="radar" width="210" height="210"></canvas>
        <div class="mission" id="mission"></div>
        <div class="speedo">
          <div class="speed" id="speed">0</div>
          <div class="unit">KM/H</div>
          <div class="veh" id="veh">On foot</div>
          <div class="nitro"><span id="nitro"></span></div>
        </div>
        <div class="hint" id="hint">WASD drive · E enter · Shift nitro · Space brake · T time · G contract · I AI · M mute</div>
        <div class="subtitle" id="subtitle"></div>
        <div class="toast" id="toast"></div>
        <div id="help" class="hidden">
          <div>
            <h2>Controls</h2>
            <p>On foot: WASD or arrows, Shift sprint, Space jump. In a car: W throttle, S brake, A/D steer, Space handbrake, Shift nitro.</p>
            <p>E or F enters the nearest car. Stealing one raises heat. T cycles sunrise, day, golden hour, and neon night. G asks Vesper for a contract. Tab or I opens the AI director. R toggles Lumen FM. M mutes. H closes this.</p>
          </div>
        </div>
      </div>
      <aside id="inspector" class="hidden">
        <header>AI DIRECTOR</header>
        <pre id="brain"></pre>
      </aside>
    </div>
    `,
  );

  const title = host.querySelector<HTMLElement>("#title")!;
  const hud = host.querySelector<HTMLElement>("#hud")!;
  const inspector = host.querySelector<HTMLElement>("#inspector")!;
  const help = host.querySelector<HTMLElement>("#help")!;
  const brain = host.querySelector<HTMLElement>("#brain")!;
  const radar = host.querySelector<HTMLCanvasElement>("#radar")!;
  const ctx = radar.getContext("2d")!;
  host.querySelector<HTMLButtonElement>("#play")!.addEventListener("click", onPlay);

  let inspectorOn = false;

  const bar = (label: string, value: number) => {
    const width = Math.round(Math.max(0, Math.min(1, value)) * 12);
    return `${label.padEnd(9)} ${"█".repeat(width)}${"░".repeat(12 - width)} ${value.toFixed(2)}`;
  };

  return {
    setMode(mode) {
      title.classList.toggle("hidden", mode === "play");
      hud.classList.toggle("hidden", mode !== "play");
    },
    toggleInspector() {
      inspectorOn = !inspectorOn;
      inspector.classList.toggle("hidden", !inspectorOn);
      return inspectorOn;
    },
    toggleHelp() {
      help.classList.toggle("hidden");
    },
    setAudio(state) {
      const hint = host.querySelector<HTMLElement>("#hint")!;
      hint.dataset.muted = state.muted ? "1" : "0";
      hint.dataset.radio = state.radio ? "1" : "0";
    },
    update(snap) {
      host.querySelector("#cash")!.textContent = `$${Math.floor(snap.cash).toLocaleString("en-US")}`;
      host.querySelector("#respect")!.textContent = String(snap.respect);
      host.querySelector("#clock")!.textContent = phaseName(snap);
      host.querySelector("#speed")!.textContent = String(Math.round(snap.player.speed * 3.6));
      host.querySelector("#veh")!.textContent = snap.player.vehicleName ?? "On foot";
      const nitro = host.querySelector<HTMLElement>("#nitro")!;
      nitro.style.width = `${Math.round(snap.nitro * 100)}%`;
      const stars = host.querySelector("#stars")!;
      stars.innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < snap.wanted.stars ? "on" : ""}"></i>`).join("");
      const mission = host.querySelector("#mission")!;
      const contract = snap.mission;
      mission.innerHTML = contract
        ? `<p class="kicker">${contract.status}</p><h3>${escapeHtml(contract.title)}</h3><p>${escapeHtml(snap.objective)}</p><p class="time">${Math.max(0, Math.ceil(contract.timeLeft))}s</p>`
        : `<p class="kicker">open air</p><h3>No contract</h3><p>${escapeHtml(snap.objective)}</p>`;
      const toast = host.querySelector<HTMLElement>("#toast")!;
      toast.textContent = snap.toast;
      toast.style.opacity = String(snap.toast ? snap.toastAlpha : 0);
      host.querySelector("#subtitle")!.textContent = snap.radio;
      if (inspectorOn) brain.textContent = brainText(snap, bar);
      drawRadar(ctx, snap);
    },
  };
}

function phaseName(snap: Snapshot): string {
  if (snap.sky.night > 0.62) return "Neon Night";
  if (snap.sky.golden > 0.45) return "Golden Hour";
  if (snap.sky.sunrise > 0.35) return "Sunrise";
  if (snap.sky.sunDir.y > 0.75) return "High Noon";
  return "Daylight";
}

function brainText(snap: Snapshot, bar: (label: string, value: number) => string): string {
  const director = snap.director;
  const lines = [
    `GOAL   ${director.goal.toUpperCase()}   ${director.goalScore.toFixed(2)}`,
    director.strategy,
    "",
    "GOAL UTILITIES",
    bar("patrol", director.utilities.patrol),
    bar("intercept", director.utilities.intercept),
    bar("contain", director.utilities.contain),
    bar("search", director.utilities.search),
    "",
    `HEAT ${snap.wanted.heat.toFixed(1)}   STARS ${snap.wanted.stars}   LOS ${snap.wanted.los ? "YES" : "BROKEN"}`,
    `HIDDEN ${snap.wanted.hiddenTime.toFixed(1)}s   BUST ${Math.round(snap.wanted.bust * 100)}%   UNITS SEEING ${director.losCount}`,
    snap.wanted.cone
      ? `SEARCH CONE  ${snap.wanted.cone.length.toFixed(0)}m  ${(snap.wanted.cone.angle * 57).toFixed(0)}° along last escape vector`
      : "SEARCH CONE  idle",
    "",
    "SQUAD ORDERS",
    ...director.orders.map((order) => `${order.id.padEnd(16)} ${order.role.padEnd(12)} u=${order.utility.toFixed(2)}  ${order.reason}`),
    "",
    "PLAYSTYLE  " + snap.playstyle.dominant,
    bar("speed", snap.playstyle.speed),
    bar("getaway", snap.playstyle.getaway),
    bar("stealth", snap.playstyle.stealth),
    bar("stunt", snap.playstyle.stunt),
    "",
    snap.mission ? `CONTRACT  ${snap.mission.title}` : "CONTRACT  none",
    snap.mission ? snap.mission.reason : "The director is still reading how you move. Press G to force a contract.",
    snap.mission ? `DIALOGUE  ${snap.mission.dialogue[snap.mission.line] ?? ""}` : "",
  ];
  return lines.join("\n");
}

function drawRadar(ctx: CanvasRenderingContext2D, snap: Snapshot): void {
  const size = 210;
  const minX = -180;
  const maxX = 180;
  const minZ = -170;
  const maxZ = 170;
  const project = (x: number, z: number) => ({
    x: ((x - minX) / (maxX - minX)) * size,
    y: ((z - minZ) / (maxZ - minZ)) * size,
  });
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "rgba(6, 8, 18, 0.82)";
  ctx.fillRect(0, 0, size, size);
  const shore = project(0, snap.city.sandZ).y;
  ctx.fillStyle = "rgba(214, 176, 96, 0.35)";
  ctx.fillRect(0, shore, size, project(0, snap.city.waterZ).y - shore);
  ctx.fillStyle = "rgba(18, 120, 150, 0.45)";
  ctx.fillRect(0, project(0, snap.city.waterZ).y, size, size);
  ctx.strokeStyle = "rgba(220, 230, 255, 0.35)";
  ctx.lineWidth = 2;
  for (const road of snap.city.roads) {
    const a = project(road.minX, road.minZ);
    const b = project(road.maxX, road.maxZ);
    ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  if (snap.wanted.cone) {
    const origin = project(snap.wanted.cone.x, snap.wanted.cone.z);
    const angle = Math.atan2(snap.wanted.cone.dirZ, snap.wanted.cone.dirX);
    const len = (snap.wanted.cone.length / (maxX - minX)) * size;
    ctx.fillStyle = "rgba(176, 92, 255, 0.28)";
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.arc(origin.x, origin.y, len, angle - snap.wanted.cone.angle / 2, angle + snap.wanted.cone.angle / 2);
    ctx.closePath();
    ctx.fill();
  }
  for (const car of snap.vehicles) {
    if (!car.active) continue;
    const p = project(car.x, car.z);
    ctx.fillStyle = car.kind === "police" ? "#ff4d6a" : car.kind === "convoy" ? "#ffb703" : car.occupied ? "#3df0ff" : "#f4f7ff";
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    if (car.kind === "police") {
      const angle = Math.atan2(Math.sin(car.heading), Math.cos(car.heading));
      ctx.fillStyle = "rgba(255, 77, 106, 0.18)";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, 28, angle - 0.55, angle + 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (snap.marker) {
    const p = project(snap.marker.x, snap.marker.z);
    ctx.strokeStyle = "#ffe14a";
    ctx.strokeRect(p.x - 4, p.y - 4, 8, 8);
  }
  const player = project(snap.player.x, snap.player.z);
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(snap.player.heading);
  ctx.fillStyle = "#3df0ff";
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, 4);
  ctx.lineTo(-5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(61, 240, 255, 0.8)";
  ctx.strokeRect(1, 1, size - 2, size - 2);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

import { QUALITY_PRESETS, GraphicsQuality } from '../sim/quality';
import { InspectorSnapshot } from '../sim/director';
import { Contract } from '../sim/missions';
import { AVENUE_X, COASTAL_Z, PIER, STREET_Z } from '../sim/world';
import { metroStations, sampleTrack, trackLength } from '../sim/metro';
import { elevatorPads } from '../sim/traversal';

export interface MapBlip {
  x: number;
  z: number;
  kind: 'police' | 'heli' | 'train' | 'station' | 'elevator' | 'goal';
}

export interface HudView {
  mode: 'title' | 'play' | 'paused' | 'photo';
  speed: number;
  nitro: number;
  stars: number;
  partial: number;
  cash: number;
  rep: number;
  combo: number;
  mission: string;
  prompt: string;
  banner: string;
  vehicle: string;
  paint: string;
  radio: string;
  muted: boolean;
  quality: GraphicsQuality;
  timeLabel: string;
  inspector: InspectorSnapshot | null;
  showInspector: boolean;
  showContracts: boolean;
  offer: Contract | null;
  active: Contract | null;
  px: number;
  pz: number;
  heading: number;
  blips: MapBlip[];
}

export class Hud {
  private root: HTMLElement;
  private map: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D;

  constructor(
    root: HTMLElement,
    private actions: {
      play: () => void;
      quality: (q: GraphicsQuality) => void;
      resume: () => void;
      accept: () => void;
      closeContracts: () => void;
      radio: () => void;
      mute: () => void;
    },
  ) {
    this.root = root;
    root.innerHTML = `
      <div id="vignette"></div>
      <section id="title">
        <p class="kicker">Solaris Bay</p>
        <h1>SOLARIS<br/>VICE</h1>
        <p class="tag">Neon-coastal open world</p>
        <button id="play" type="button">PLAY SOLARIS VICE</button>
        <div class="quality-row" id="title-quality"></div>
        <p class="legend">WASD drive · Space brake / jump / chute · Shift nitro · F exit · E metro & elevators · V vehicle · C paint · P photo · G contracts · I director · T time · M mute · Esc pause</p>
      </section>
      <section id="play-hud">
        <div class="glass mission" id="mission"></div>
        <div class="glass prompt" id="prompt"></div>
        <div class="banner" id="banner"></div>
        <div class="glass wanted-wrap">
          <div id="stars"></div>
          <div id="money"></div>
        </div>
        <div class="glass vehicle-tag" id="vehicle-tag"></div>
        <canvas id="minimap" width="180" height="180"></canvas>
        <div class="glass gauge">
          <div class="speed" id="speed">0</div>
          <div class="unit">KM/H</div>
          <div class="nitro"><span id="nitro"></span></div>
        </div>
        <button class="glass radio" id="radio" type="button"></button>
        <div class="glass legend mini" id="mini-legend">V vehicle · C paint · E board · F exit · P photo · G contracts · I director</div>
      </section>
      <section id="pause" class="glass">
        <h2>Paused</h2>
        <p>Graphics quality</p>
        <div class="quality-row" id="pause-quality"></div>
        <button id="resume" type="button">RESUME</button>
      </section>
      <section id="contracts" class="glass">
        <h2>Vesper</h2>
        <div id="contract-body"></div>
        <div class="row">
          <button id="accept" type="button">ACCEPT</button>
          <button id="close-contracts" type="button">CLOSE</button>
        </div>
      </section>
      <aside id="inspector" class="glass"></aside>
      <div id="photo-badge">PHOTO MODE — P to resume</div>
    `;
    const canvas = root.querySelector<HTMLCanvasElement>('#minimap');
    if (!canvas) throw new Error('minimap missing');
    this.map = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('minimap context missing');
    this.mapCtx = ctx;
    root.querySelector('#play')?.addEventListener('click', () => actions.play());
    root.querySelector('#resume')?.addEventListener('click', () => actions.resume());
    root.querySelector('#accept')?.addEventListener('click', () => actions.accept());
    root.querySelector('#close-contracts')?.addEventListener('click', () => actions.closeContracts());
    root.querySelector('#radio')?.addEventListener('click', () => actions.radio());
    this.mountQuality(root.querySelector('#title-quality')!, actions.quality);
    this.mountQuality(root.querySelector('#pause-quality')!, actions.quality);
    const stars = root.querySelector('#stars');
    if (stars) {
      stars.innerHTML = Array.from({ length: 5 }, () => '<i></i>').join('');
    }
  }

  private mountQuality(host: HTMLElement, onPick: (q: GraphicsQuality) => void): void {
    host.innerHTML = '';
    for (const q of ['ultra', 'high', 'performance'] as GraphicsQuality[]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.quality = q;
      button.textContent = QUALITY_PRESETS[q].label;
      button.addEventListener('click', () => onPick(q));
      host.appendChild(button);
    }
  }

  update(view: HudView): void {
    this.root.dataset.mode = view.mode;
    const setText = (sel: string, value: string) => {
      const el = this.root.querySelector(sel);
      if (el && el.textContent !== value) el.textContent = value;
    };
    setText('#mission', view.mission);
    setText('#prompt', view.prompt);
    setText('#banner', view.banner);
    setText('#money', `$${view.cash.toLocaleString('en-US')}   REP ${view.rep}   COMBO x${(1 + view.combo * 0.15).toFixed(1)}`);
    setText('#speed', String(Math.round(Math.abs(view.speed) * 3.6)));
    setText('#vehicle-tag', `${view.vehicle}  ·  ${view.paint}`);
    setText('#radio', `${view.muted ? 'MUTED' : 'LUMEN FM'}  ·  ${view.radio}`);
    const nitro = this.root.querySelector<HTMLElement>('#nitro');
    if (nitro) nitro.style.width = `${Math.round(view.nitro * 100)}%`;
    const starNodes = this.root.querySelectorAll('#stars i');
    starNodes.forEach((node, i) => {
      node.classList.toggle('on', i < view.stars);
      node.classList.toggle('hot', view.stars >= 5);
      if (i === view.stars) (node as HTMLElement).style.opacity = String(0.35 + view.partial * 0.65);
      else (node as HTMLElement).style.opacity = '';
    });
    this.root.querySelectorAll('[data-quality]').forEach((node) => {
      node.classList.toggle('active', (node as HTMLElement).dataset.quality === view.quality);
    });
    const inspector = this.root.querySelector('#inspector');
    if (inspector) {
      inspector.classList.toggle('open', view.showInspector && !!view.inspector);
      if (view.showInspector && view.inspector) inspector.innerHTML = renderInspector(view.inspector);
    }
    const contracts = this.root.querySelector('#contracts');
    contracts?.classList.toggle('open', view.showContracts);
    const body = this.root.querySelector('#contract-body');
    if (body && view.showContracts) body.innerHTML = renderContract(view.active, view.offer);
    if (view.mode === 'play' || view.mode === 'photo') this.drawMap(view);
    const accept = this.root.querySelector<HTMLButtonElement>('#accept');
    if (accept) accept.style.display = view.active ? 'none' : 'inline-block';
  }

  private drawMap(view: HudView): void {
    const ctx = this.mapCtx;
    const w = this.map.width;
    const c = w / 2;
    const scale = (c - 12) / 95;
    ctx.clearRect(0, 0, w, w);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(6,8,16,0.92)';
    ctx.fillRect(0, 0, w, w);
    const project = (x: number, z: number) => {
      const dx = x - view.px;
      const dz = z - view.pz;
      const cos = Math.cos(view.heading);
      const sin = Math.sin(view.heading);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      return [c + lx * scale, c - lz * scale];
    };
    ctx.strokeStyle = 'rgba(170,186,204,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const x of AVENUE_X) {
      const a = project(x, STREET_Z[0]);
      const b = project(x, COASTAL_Z);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    for (const z of [...STREET_Z, COASTAL_Z]) {
      const a = project(AVENUE_X[0], z);
      const b = project(AVENUE_X[AVENUE_X.length - 1], z);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(80,210,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const length = trackLength();
    for (let d = 0; d <= length; d += 24) {
      const p = sampleTrack(d);
      const pt = project(p.x, p.z);
      if (d === 0) ctx.moveTo(pt[0], pt[1]);
      else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,190,90,0.8)';
    const pierA = project(PIER.x, PIER.z0);
    const pierB = project(PIER.x, PIER.z1);
    ctx.beginPath();
    ctx.moveTo(pierA[0], pierA[1]);
    ctx.lineTo(pierB[0], pierB[1]);
    ctx.stroke();
    for (const stop of metroStations()) {
      const pt = project(stop.groundX, stop.groundZ);
      ctx.fillStyle = '#39fff2';
      ctx.fillRect(pt[0] - 3, pt[1] - 3, 6, 6);
    }
    for (const pad of elevatorPads()) {
      const pt = project(pad.entranceX, pad.entranceZ);
      ctx.fillStyle = '#ffc857';
      ctx.beginPath();
      ctx.moveTo(pt[0], pt[1] - 5);
      ctx.lineTo(pt[0] + 4, pt[1] + 4);
      ctx.lineTo(pt[0] - 4, pt[1] + 4);
      ctx.fill();
    }
    for (const blip of view.blips) {
      const pt = project(blip.x, blip.z);
      ctx.fillStyle = blip.kind === 'police' ? '#ff3355' : blip.kind === 'heli' ? '#d6e6ff' : blip.kind === 'goal' ? '#39fff2' : '#ff4f9a';
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], blip.kind === 'goal' ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(c, c - 7);
    ctx.lineTo(c + 5, c + 6);
    ctx.lineTo(c - 5, c + 6);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function renderInspector(snap: InspectorSnapshot): string {
  const bars = snap.utilities
    .map((u) => {
      const notes = u.considerations.map((c) => `${c.name} ${c.value.toFixed(2)}`).join(' · ');
      return `<div class="util"><span>${u.action}</span><b>${u.score.toFixed(2)}</b><div class="bar"><i style="width:${Math.round(u.score * 100)}%"></i></div><small>${notes}</small></div>`;
    })
    .join('');
  const units = snap.units
    .filter((u) => u.active)
    .map((u) => `${u.id} ${u.role}`)
    .join(' · ');
  return `
    <h2>SBA Tactical Director</h2>
    <p>Heat ${snap.stars}/5 · ${snap.goal}</p>
    <p class="plan">${snap.plan.join(' → ')}</p>
    <p>Primary ${snap.primary}${snap.helicopter ? ' · helicopter up' : ''}${snap.roadblock ? ' · roadblock live' : ''}</p>
    ${bars}
    <p class="units">${units}</p>
  `;
}

function renderContract(active: Contract | null, offer: Contract | null): string {
  const c = active ?? offer;
  if (!c) return '<p>Vesper is lining up the next job.</p>';
  const wp = c.waypoints.length ? `${c.nextWaypoint}/${c.waypoints.length} marks` : '';
  return `<h3>${c.title}</h3><p>${c.description}</p><p>${Math.floor(c.progress)} / ${c.goal} · ${Math.max(0, Math.ceil(c.timeLimit - c.elapsed))}s ${wp}</p><p>$${c.cash} · ${c.rep} REP</p>`;
}

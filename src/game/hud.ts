import { QUALITY_PRESETS, GraphicsQuality } from '../sim/quality';
import { InspectorSnapshot } from '../sim/director';
import { Contract } from '../sim/missions';
import { VEHICLES } from '../sim/garage';
import { AVENUE_X, COASTAL_Z, PIER, STREET_Z } from '../sim/world';
import { metroStations, sampleTrack, trackLength } from '../sim/metro';
import { elevatorPads } from '../sim/traversal';
import { escapeHtml } from '../sim/chat';
import type { ChatLine } from './net';

export interface MapBlip {
  x: number;
  z: number;
  kind: 'police' | 'heli' | 'train' | 'station' | 'elevator' | 'goal' | 'peer';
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
  score: number;
  best: number;
  health: number;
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
  showGarage: boolean;
  offer: Contract | null;
  active: Contract | null;
  px: number;
  pz: number;
  heading: number;
  blips: MapBlip[];
  flying: boolean;
  wrecked: boolean;
  boundWarn: boolean;
  chatOpen: boolean;
  chatUnread: number;
  chatLines: ChatLine[];
  multiplayer: boolean;
  vehicleIndex: number;
}

export class Hud {
  private root: HTMLElement;
  private map: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D;
  private chatLog: HTMLElement;
  private chatInput: HTMLInputElement;

  constructor(
    root: HTMLElement,
    private actions: {
      play: () => void;
      multiplayer: () => void;
      quality: (q: GraphicsQuality) => void;
      resume: () => void;
      accept: () => void;
      closeContracts: () => void;
      radio: () => void;
      mute: () => void;
      time: () => void;
      garage: () => void;
      pickVehicle: (index: number) => void;
      repair: () => void;
      restart: () => void;
      chatToggle: () => void;
      chatSend: (text: string) => void;
      chatFocus: (on: boolean) => void;
      hold: (code: string, on: boolean) => void;
    },
  ) {
    this.root = root;
    root.innerHTML = `
      <div id="vignette"></div>
      <section id="title">
        <p class="kicker">Solaris Bay</p>
        <h1>SOLARIS<br/>VICE</h1>
        <p class="tag">Neon-coastal open world</p>
        <div class="title-actions">
          <button id="play" type="button">PLAY SOLARIS VICE</button>
          <button id="multi" type="button">MULTIPLAYER</button>
        </div>
        <div class="quality-row" id="title-quality"></div>
        <p class="legend">WASD drive · Space brake / jump / climb · Shift nitro · F exit · E metro · V garage · C paint · T time · M mute</p>
      </section>
      <section id="play-hud">
        <div class="glass mission" id="mission"></div>
        <div class="glass prompt" id="prompt"></div>
        <div class="banner" id="banner"></div>
        <div class="glass wanted-wrap">
          <div id="stars"></div>
          <div id="money"></div>
          <div id="scoreline"></div>
        </div>
        <div class="glass vehicle-tag" id="vehicle-tag"></div>
        <div class="glass health-wrap"><span>HULL</span><i id="health"><b></b></i></div>
        <canvas id="minimap" width="160" height="160"></canvas>
        <div class="glass gauge">
          <div class="speed" id="speed">0</div>
          <div class="unit">KM/H</div>
          <div class="nitro"><span id="nitro"></span></div>
        </div>
        <button class="glass radio" id="radio" type="button"></button>
        <button class="glass hud-btn" id="mute-btn" type="button">MUTE</button>
        <button class="glass hud-btn" id="time-btn" type="button">TIME</button>
        <button class="glass hud-btn" id="garage-btn" type="button">CARS</button>
        <button class="glass hud-btn" id="repair-btn" type="button">REPAIR</button>
        <div class="glass legend mini" id="mini-legend">V garage · C paint · E board · F exit · T time</div>
        <div id="touch-pad" aria-hidden="false">
          <div class="touch-cluster left">
            <button type="button" data-hold="ArrowLeft" class="touch-btn steer">LEFT</button>
            <button type="button" data-hold="ArrowRight" class="touch-btn steer">RIGHT</button>
          </div>
          <div class="touch-cluster right">
            <button type="button" data-hold="ArrowUp" class="touch-btn gas">GAS</button>
            <button type="button" data-hold="ArrowDown" class="touch-btn brake">BRAKE</button>
            <button type="button" data-hold="ShiftLeft" class="touch-btn nitro-btn">NITRO</button>
            <button type="button" data-hold="Space" class="touch-btn">JUMP</button>
            <button type="button" data-hold="ControlLeft" class="touch-btn fly-only">DOWN</button>
            <button type="button" data-tap="KeyF" class="touch-btn">EXIT</button>
            <button type="button" data-tap="KeyE" class="touch-btn">USE</button>
          </div>
        </div>
        <div id="chat-dock">
          <button id="chat-toggle" class="glass" type="button">CHAT <i id="chat-badge">0</i></button>
          <div id="chat-panel" class="glass">
            <div id="chat-log"></div>
            <form id="chat-form">
              <input id="chat-input" maxlength="160" autocomplete="off" placeholder="Message the bay" />
              <button type="submit">SEND</button>
            </form>
          </div>
        </div>
        <div id="bound-warn">DOME BARRIER</div>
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
      <section id="garage" class="glass">
        <h2>Free Garage</h2>
        <p>Every vehicle is unlocked.</p>
        <div id="garage-list"></div>
        <button id="close-garage" type="button">CLOSE</button>
      </section>
      <section id="wreck" class="glass">
        <h2>VEHICLE DESTROYED</h2>
        <p>The hull is gone. Restart in a fresh repaired car.</p>
        <button id="restart-car" type="button">Restart / New Car</button>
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
    this.chatLog = root.querySelector('#chat-log')!;
    this.chatInput = root.querySelector('#chat-input')!;
    root.querySelector('#play')?.addEventListener('click', () => actions.play());
    root.querySelector('#multi')?.addEventListener('click', () => actions.multiplayer());
    root.querySelector('#resume')?.addEventListener('click', () => actions.resume());
    root.querySelector('#accept')?.addEventListener('click', () => actions.accept());
    root.querySelector('#close-contracts')?.addEventListener('click', () => actions.closeContracts());
    root.querySelector('#radio')?.addEventListener('click', () => actions.radio());
    root.querySelector('#mute-btn')?.addEventListener('click', () => actions.mute());
    root.querySelector('#time-btn')?.addEventListener('click', () => actions.time());
    root.querySelector('#garage-btn')?.addEventListener('click', () => actions.garage());
    root.querySelector('#close-garage')?.addEventListener('click', () => actions.garage());
    root.querySelector('#repair-btn')?.addEventListener('click', () => actions.repair());
    root.querySelector('#restart-car')?.addEventListener('click', () => actions.restart());
    root.querySelector('#chat-toggle')?.addEventListener('click', () => actions.chatToggle());
    const form = root.querySelector<HTMLFormElement>('#chat-form')!;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      actions.chatSend(this.chatInput.value);
      this.chatInput.value = '';
    });
    this.chatInput.addEventListener('focus', () => actions.chatFocus(true));
    this.chatInput.addEventListener('blur', () => actions.chatFocus(false));
    this.mountQuality(root.querySelector('#title-quality')!, actions.quality);
    this.mountQuality(root.querySelector('#pause-quality')!, actions.quality);
    const stars = root.querySelector('#stars');
    if (stars) stars.innerHTML = Array.from({ length: 5 }, () => '<i></i>').join('');
    const list = root.querySelector('#garage-list')!;
    VEHICLES.forEach((vehicle, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.vehicle = String(index);
      button.innerHTML = `<b>${vehicle.name}</b><small>FREE · ${vehicle.blurb}</small>`;
      button.addEventListener('click', () => actions.pickVehicle(index));
      list.appendChild(button);
    });
    this.bindTouch(root);
  }

  private bindTouch(root: HTMLElement): void {
    const hold = this.actions.hold;
    root.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach((button) => {
      const code = button.dataset.hold!;
      const on = (event: PointerEvent) => {
        event.preventDefault();
        event.stopPropagation();
        button.setPointerCapture(event.pointerId);
        button.classList.add('active');
        hold(code, true);
      };
      const off = (event: PointerEvent) => {
        event.preventDefault();
        button.classList.remove('active');
        hold(code, false);
      };
      button.addEventListener('pointerdown', on);
      button.addEventListener('pointerup', off);
      button.addEventListener('pointercancel', off);
      button.addEventListener('lostpointercapture', () => {
        button.classList.remove('active');
        hold(code, false);
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-tap]').forEach((button) => {
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        hold(button.dataset.tap!, true);
        hold(button.dataset.tap!, false);
      });
    });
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
    this.root.dataset.flying = view.flying ? '1' : '0';
    this.root.dataset.touch = matchMedia('(pointer: coarse)').matches || window.innerWidth < 920 ? '1' : '0';
    const setText = (sel: string, value: string) => {
      const el = this.root.querySelector(sel);
      if (el && el.textContent !== value) el.textContent = value;
    };
    setText('#mission', view.mission);
    setText('#prompt', view.prompt);
    setText('#banner', view.banner);
    setText('#money', `$${view.cash.toLocaleString('en-US')}   REP ${view.rep}   COMBO x${(1 + view.combo * 0.15).toFixed(1)}`);
    setText('#scoreline', `SCORE ${Math.floor(view.score)}   BEST ${Math.floor(view.best)}`);
    setText('#speed', String(Math.round(Math.abs(view.speed) * 3.6)));
    setText('#vehicle-tag', `${view.vehicle}  ·  ${view.paint}`);
    setText('#radio', `${view.muted ? 'MUTED' : 'LUMEN FM'}  ·  ${view.radio}`);
    setText('#time-btn', 'TIME');
    const timeBtn = this.root.querySelector<HTMLElement>('#time-btn');
    if (timeBtn) timeBtn.title = view.timeLabel;
    const nitro = this.root.querySelector<HTMLElement>('#nitro');
    if (nitro) nitro.style.width = `${Math.round(view.nitro * 100)}%`;
    const health = this.root.querySelector<HTMLElement>('#health b');
    if (health) {
      health.style.width = `${Math.round(view.health)}%`;
      health.dataset.stage = view.health < 28 ? 'critical' : view.health < 62 ? 'hurt' : 'ok';
    }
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
    this.root.querySelectorAll('[data-vehicle]').forEach((node) => {
      node.classList.toggle('active', Number((node as HTMLElement).dataset.vehicle) === view.vehicleIndex);
    });
    const inspector = this.root.querySelector('#inspector');
    if (inspector) {
      inspector.classList.toggle('open', view.showInspector && !!view.inspector);
      if (view.showInspector && view.inspector) inspector.innerHTML = renderInspector(view.inspector);
    }
    this.root.querySelector('#contracts')?.classList.toggle('open', view.showContracts);
    this.root.querySelector('#garage')?.classList.toggle('open', view.showGarage && view.mode === 'play');
    this.root.querySelector('#wreck')?.classList.toggle('open', view.wrecked);
    this.root.querySelector('#chat-panel')?.classList.toggle('open', view.chatOpen);
    this.root.querySelector('#chat-dock')?.classList.toggle('mp', view.multiplayer);
    const badge = this.root.querySelector('#chat-badge');
    if (badge) {
      badge.textContent = String(view.chatUnread);
      (badge as HTMLElement).style.display = view.chatUnread ? 'inline-flex' : 'none';
    }
    this.root.querySelector('#bound-warn')?.classList.toggle('show', view.boundWarn);
    const body = this.root.querySelector('#contract-body');
    if (body && view.showContracts) body.innerHTML = renderContract(view.active, view.offer);
    if (view.mode === 'play' || view.mode === 'photo') this.drawMap(view);
    const accept = this.root.querySelector<HTMLButtonElement>('#accept');
    if (accept) accept.style.display = view.active ? 'none' : 'inline-block';
    this.renderChat(view.chatLines);
  }

  private renderChat(lines: ChatLine[]): void {
    const html = lines
      .slice(-18)
      .map((line) => `<p class="${line.system ? 'sys' : ''}"><b>${escapeHtml(line.name)}</b> ${escapeHtml(line.text)}</p>`)
      .join('');
    if (this.chatLog.innerHTML !== html) {
      this.chatLog.innerHTML = html;
      this.chatLog.scrollTop = this.chatLog.scrollHeight;
    }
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
      ctx.fillStyle = blip.kind === 'police' ? '#ff3355' : blip.kind === 'heli' ? '#d6e6ff' : blip.kind === 'goal' ? '#39fff2' : blip.kind === 'peer' ? '#ffe27a' : '#ff4f9a';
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

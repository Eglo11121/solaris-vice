import { BIOMES, LEVELS, type LevelDef } from '../sim/levels';
import { formatTime } from '../sim/math';
import { isLevelUnlocked, isVehicleUnlocked, totalStars, type SaveData } from '../sim/progression';
import { PAINTS, VEHICLES, type VehicleId, type VehicleSpec } from '../sim/vehicles';

export type Screen = 'title' | 'levels' | 'garage' | 'play' | 'pause' | 'complete';

export interface HudPlay {
  level: LevelDef;
  checkpoint: number;
  checkpointTotal: number;
  time: number;
  coins: number;
  speedKmh: number;
  fourWd: boolean;
  boost: number;
  cam: string;
  muted: boolean;
}

export class Hud {
  screen: Screen = 'title';
  onPlay: (() => void) | null = null;
  onLevels: (() => void) | null = null;
  onGarage: (() => void) | null = null;
  onBack: (() => void) | null = null;
  onSelectLevel: ((id: string) => void) | null = null;
  onSelectVehicle: ((id: VehicleId) => void) | null = null;
  onUnlockVehicle: ((id: VehicleId) => void) | null = null;
  onPaint: ((index: number) => void) | null = null;
  onUnlockAll: ((on: boolean) => void) | null = null;
  onResume: (() => void) | null = null;
  onReset: (() => void) | null = null;
  onPause: (() => void) | null = null;
  onMute: (() => void) | null = null;
  onCamera: (() => void) | null = null;
  onFourWd: (() => void) | null = null;
  onNext: (() => void) | null = null;
  onReplay: (() => void) | null = null;
  onQuit: (() => void) | null = null;

  constructor(private readonly root: HTMLElement) {
    this.root.addEventListener('click', (e) => this.handleClick(e));
  }

  renderTitle(save: SaveData, online: number, connected: boolean): void {
    this.screen = 'title';
    this.root.innerHTML = `
      <div class="menu-shell title-shell">
        <div class="menu-card">
          <p class="kicker">Mountain trails · mud · rock · snow</p>
          <h1>SOLARIS<br>OFFROAD 4x4</h1>
          <p class="lede">Chase-cam trail driving across alpine valleys, forest gorges, red rock canyons, and snowy peaks.</p>
          <div class="menu-actions">
            <button class="btn primary" data-act="play">PLAY</button>
            <button class="btn" data-act="levels">LEVELS</button>
            <button class="btn" data-act="garage">GARAGE</button>
          </div>
          <div class="menu-meta">
            <span>${save.coins} coins</span>
            <span>${totalStars(save)} / 30 ★</span>
            ${connected ? `<span class="online">${online} online</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  renderLevels(save: SaveData): void {
    this.screen = 'levels';
    const groups = (['alpine', 'forest', 'canyon', 'snow'] as const).map((biome) => {
      const cards = LEVELS.filter((l) => l.biome === biome).map((level) => {
        const unlocked = isLevelUnlocked(save, level.index);
        const prog = save.levels[level.id];
        const stars = '★★★'.slice(0, prog?.stars ?? 0).padEnd(3, '☆');
        return `
          <button class="level-card ${unlocked ? '' : 'locked'}" data-level="${level.id}" ${unlocked ? '' : 'disabled'}>
            <span class="badge" style="background:${BIOMES[biome].color}">${BIOMES[biome].badge}</span>
            <strong>${level.index}. ${level.name}</strong>
            <span class="diff">Difficulty ${'●'.repeat(level.difficulty)}${'○'.repeat(5 - level.difficulty)}</span>
            <span class="stars">${unlocked ? stars : 'Locked'}</span>
          </button>
        `;
      }).join('');
      return `<section class="biome-block"><h2>${BIOMES[biome].name}</h2><div class="level-grid">${cards}</div></section>`;
    }).join('');
    this.root.innerHTML = `
      <div class="menu-shell scroll-shell">
        <div class="panel wide">
          <header class="panel-head">
            <button class="btn ghost" data-act="back">Back</button>
            <h1>Levels</h1>
            <span>${save.coins} coins</span>
          </header>
          ${groups}
        </div>
      </div>
    `;
  }

  renderGarage(save: SaveData, spec: VehicleSpec): void {
    this.screen = 'garage';
    const unlocked = isVehicleUnlocked(save, spec.id);
    const paint = save.paints[spec.id] ?? spec.defaultPaint;
    const list = VEHICLES.map((v) => `
      <button class="veh-chip ${v.id === spec.id ? 'active' : ''}" data-vehicle="${v.id}">
        ${v.name}${isVehicleUnlocked(save, v.id) ? '' : ' · ' + v.unlockCost}
      </button>
    `).join('');
    const swatches = PAINTS.map((p, i) => `
      <button class="swatch ${i === paint ? 'active' : ''}" data-paint="${i}" style="background:#${p.hex.toString(16).padStart(6, '0')}" title="${p.name}"></button>
    `).join('');
    this.root.innerHTML = `
      <div class="menu-shell garage-shell">
        <div class="panel garage-panel">
          <header class="panel-head">
            <button class="btn ghost" data-act="back">Back</button>
            <h1>Garage</h1>
            <span>${save.coins} coins</span>
          </header>
          <div class="veh-list">${list}</div>
          <h2>${spec.name}</h2>
          <div class="menu-actions">
            ${unlocked
              ? `<button class="btn primary" data-act="select-vehicle" data-vehicle="${spec.id}">SELECT</button>`
              : `<button class="btn primary" data-act="unlock-vehicle" data-vehicle="${spec.id}">UNLOCK · ${spec.unlockCost}</button>`}
          </div>
          <p class="lede">${spec.blurb}</p>
          ${stat('Torque', spec.torque)}
          ${stat('Grip', spec.grip)}
          ${stat('Speed', spec.maxSpeed / 36)}
          ${stat('Suspension', spec.suspension)}
          <div class="swatches">${swatches}</div>
          <label class="toggle">
            <input type="checkbox" data-act="unlock-all" ${save.unlockAll ? 'checked' : ''}/>
            Free Test Drive / Unlock All
          </label>
        </div>
      </div>
    `;
  }

  renderPlay(info: HudPlay): void {
    this.screen = 'play';
    this.root.innerHTML = `
      <div class="hud">
        <div class="hud-tl">
          <strong>${info.level.name}</strong>
          <span>CP ${info.checkpoint}/${info.checkpointTotal}</span>
          <span>${formatTime(info.time)}</span>
        </div>
        <div class="hud-tr">
          <span class="coin-pill">${info.coins}</span>
          <button class="icon-btn" data-act="pause" title="Pause">❚❚</button>
          <button class="icon-btn" data-act="reset" title="Reset">↺</button>
          <button class="icon-btn" data-act="mute" title="Sound">${info.muted ? '🔇' : '🔊'}</button>
          <button class="icon-btn cam-btn" data-act="camera" title="Camera">${info.cam}</button>
        </div>
        <div class="hud-bl touch-only">
          <button class="pad" data-hold="left">◀</button>
          <button class="pad" data-hold="right">▶</button>
        </div>
        <div class="hud-br touch-only">
          <button class="pill ${info.fourWd ? 'on' : ''}" data-act="fourwd">4WD</button>
          <button class="pill" data-hold="boost">BOOST</button>
          <button class="pedal brake" data-hold="brake">BRAKE</button>
          <button class="pedal gas" data-hold="gas">GAS</button>
        </div>
        <div class="hud-bc">
          <div class="speedo"><b>${Math.round(info.speedKmh)}</b><small>km/h</small></div>
          <div class="gear">${info.fourWd ? '4WD LOW' : '2WD HIGH'} · BOOST ${Math.round(info.boost * 100)}%</div>
        </div>
      </div>
    `;
  }

  updatePlay(info: HudPlay): void {
    if (this.screen !== 'play') {
      this.renderPlay(info);
      return;
    }
    const tl = this.root.querySelector('.hud-tl');
    if (tl) {
      tl.innerHTML = `<strong>${info.level.name}</strong><span>CP ${info.checkpoint}/${info.checkpointTotal}</span><span>${formatTime(info.time)}</span>`;
    }
    const coins = this.root.querySelector('.coin-pill');
    if (coins) coins.textContent = String(info.coins);
    const speed = this.root.querySelector('.speedo b');
    if (speed) speed.textContent = String(Math.round(info.speedKmh));
    const gear = this.root.querySelector('.gear');
    if (gear) gear.textContent = `${info.fourWd ? '4WD LOW' : '2WD HIGH'} · BOOST ${Math.round(info.boost * 100)}%`;
    const four = this.root.querySelector('.hud-br .pill');
    if (four) four.classList.toggle('on', info.fourWd);
    const mute = this.root.querySelector('[data-act="mute"]');
    if (mute) mute.textContent = info.muted ? '🔇' : '🔊';
    const cam = this.root.querySelector('[data-act="camera"]');
    if (cam) cam.textContent = info.cam;
  }

  renderPause(): void {
    this.screen = 'pause';
    this.root.insertAdjacentHTML('beforeend', `
      <div class="modal">
        <div class="menu-card compact">
          <h1>Paused</h1>
          <div class="menu-actions">
            <button class="btn primary" data-act="resume">RESUME</button>
            <button class="btn" data-act="reset">RESET CHECKPOINT</button>
            <button class="btn" data-act="quit">QUIT TO MENU</button>
          </div>
        </div>
      </div>
    `);
  }

  renderComplete(level: LevelDef, time: number, stars: number, coins: number, hasNext: boolean): void {
    this.screen = 'complete';
    this.root.innerHTML = `
      <div class="modal">
        <div class="menu-card compact">
          <p class="kicker">${level.name}</p>
          <h1>Trail Complete</h1>
          <p class="stars big">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p>
          <p class="lede">Time ${formatTime(time)} · +${coins} coins</p>
          <div class="menu-actions">
            ${hasNext ? '<button class="btn primary" data-act="next">NEXT LEVEL</button>' : ''}
            <button class="btn" data-act="replay">REPLAY</button>
            <button class="btn ghost" data-act="quit">LEVELS</button>
          </div>
        </div>
      </div>
    `;
  }

  private handleClick(e: Event): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act], [data-level], [data-vehicle], [data-paint]');
    if (!el) return;
    const act = el.dataset.act;
    if (el.dataset.level && !act) this.onSelectLevel?.(el.dataset.level);
    if (el.dataset.vehicle && !act) this.onSelectVehicle?.(el.dataset.vehicle as VehicleId);
    if (el.dataset.paint && !act) this.onPaint?.(Number(el.dataset.paint));
    if (act === 'play') this.onPlay?.();
    if (act === 'levels') this.onLevels?.();
    if (act === 'garage') this.onGarage?.();
    if (act === 'back' || act === 'quit') this.onBack?.();
    if (act === 'select-vehicle' && el.dataset.vehicle) this.onSelectVehicle?.(el.dataset.vehicle as VehicleId);
    if (act === 'unlock-vehicle' && el.dataset.vehicle) this.onUnlockVehicle?.(el.dataset.vehicle as VehicleId);
    if (act === 'unlock-all') this.onUnlockAll?.((el as HTMLInputElement).checked);
    if (act === 'resume') this.onResume?.();
    if (act === 'reset') this.onReset?.();
    if (act === 'pause') this.onPause?.();
    if (act === 'mute') this.onMute?.();
    if (act === 'camera') this.onCamera?.();
    if (act === 'fourwd') this.onFourWd?.();
    if (act === 'next') this.onNext?.();
    if (act === 'replay') this.onReplay?.();
  }
}

function stat(label: string, value: number): string {
  const pct = Math.round(Math.max(0.12, Math.min(1, value)) * 100);
  return `<div class="stat"><span>${label}</span><i style="width:${pct}%"></i></div>`;
}

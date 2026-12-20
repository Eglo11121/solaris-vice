import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OffroadAudio } from '../audio/audio';
import { ChaseCamera } from './camera';
import { Input } from './input';
import { PresenceClient } from './net';
import { LEVELS, levelById, levelByIndex, type LevelDef } from '../sim/levels';
import { createVehicleState, resetToPose, stepVehicle, addBoost, type VehicleState } from '../sim/physics';
import {
  applyLevelResult,
  isLevelUnlocked,
  isVehicleUnlocked,
  loadSave,
  unlockVehicle,
  writeSave,
  type SaveData,
} from '../sim/progression';
import { createTerrain, pointAlong, sampleTerrain, type TerrainData } from '../sim/terrain';
import { vehicleById, type VehicleId, type VehicleSpec } from '../sim/vehicles';
import { createAtmosphere, followSun, type Atmosphere } from '../render/sky';
import { DustCloud } from '../render/particles';
import { createVehicleVisual, disposeObject, syncVehicleVisual, type VehicleVisual } from '../render/vehicleMesh';
import { buildWorld, flapBanners, spinPickups, type WorldVisual } from '../render/world';
import { Hud, type Screen } from '../ui/hud';

declare global {
  interface Window {
    __SOLARIS?: {
      ready: boolean;
      frame: number;
      mode: string;
      level: string;
      vehicle: string;
    };
  }
}

export class Game {
  private readonly renderer: WebGLRenderer;
  private readonly camera: PerspectiveCamera;
  private readonly chase: ChaseCamera;
  private readonly hud: Hud;
  private readonly input: Input;
  private readonly audio = new OffroadAudio();
  private readonly net = new PresenceClient();
  private scene = new Scene();
  private atmo: Atmosphere | null = null;
  private dust: DustCloud | null = null;
  private world: WorldVisual | null = null;
  private terrain: TerrainData | null = null;
  private visual: VehicleVisual | null = null;
  private spec: VehicleSpec;
  private state: VehicleState | null = null;
  private save: SaveData;
  private mode: Screen = 'title';
  private level: LevelDef = LEVELS[0];
  private garagePreview: VehicleId = 'trail-wrangler';
  private time = 0;
  private playTime = 0;
  private nextCp = 0;
  private coinsRun = 0;
  private lastPose = { x: 0, y: 0, z: 0, heading: 0 };
  private frame = 0;
  private last = performance.now();
  private shot: string | null;
  private menuClock = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    ui: HTMLElement,
    private readonly app: HTMLElement,
    shot: string | null,
  ) {
    this.shot = shot;
    this.save = loadSave(window.localStorage);
    this.spec = vehicleById(this.save.selectedVehicle);
    this.garagePreview = this.spec.id;
    this.audio.setMuted(this.save.muted);
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.camera = new PerspectiveCamera(58, 1, 0.1, 1200);
    this.chase = new ChaseCamera(this.camera);
    this.hud = new Hud(ui);
    this.input = new Input(ui);
    this.bindHud();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.net.connect();
  }

  start(): void {
    if (this.shot === 'levels') this.showLevels();
    else if (this.shot === 'garage') this.showGarage();
    else if (this.shot === 'play') this.startLevel(LEVELS[0]);
    else this.showTitle();
    this.app.dataset.ready = 'true';
    this.publish();
    requestAnimationFrame((t) => this.loop(t));
  }

  private bindHud(): void {
    this.hud.onPlay = () => this.startLevel(this.firstOpenLevel());
    this.hud.onLevels = () => this.showLevels();
    this.hud.onGarage = () => this.showGarage();
    this.hud.onBack = () => {
      if (this.mode === 'complete') this.showLevels();
      else this.showTitle();
    };
    this.hud.onSelectLevel = (id) => this.startLevel(levelById(id));
    this.hud.onSelectVehicle = (id) => {
      this.garagePreview = id;
      if (isVehicleUnlocked(this.save, id)) {
        this.save.selectedVehicle = id;
        this.spec = vehicleById(id);
        this.persist();
      }
      this.showGarage();
    };
    this.hud.onUnlockVehicle = (id) => {
      this.save = unlockVehicle(this.save, id);
      this.spec = vehicleById(this.save.selectedVehicle);
      this.garagePreview = this.spec.id;
      this.persist();
      this.showGarage();
    };
    this.hud.onPaint = (index) => {
      this.save.paints[this.garagePreview] = index;
      this.persist();
      this.showGarage();
    };
    this.hud.onUnlockAll = (on) => {
      this.save.unlockAll = on;
      this.persist();
      this.showGarage();
    };
    this.hud.onResume = () => {
      this.mode = 'play';
      this.hud.renderPlay(this.playInfo());
    };
    this.hud.onReset = () => this.resetCheckpoint();
    this.hud.onPause = () => this.pause();
    this.hud.onMute = () => {
      this.save.muted = !this.save.muted;
      this.audio.setMuted(this.save.muted);
      this.persist();
    };
    this.hud.onCamera = () => {
      this.chase.cycle();
      if (this.state) this.chase.snapBehind(this.state, this.spec);
    };
    this.hud.onFourWd = () => {
      this.input.fourWd = !this.input.fourWd;
    };
    this.hud.onNext = () => {
      const next = levelByIndex(this.level.index + 1);
      if (next.index !== this.level.index && isLevelUnlocked(this.save, next.index)) this.startLevel(next);
      else this.showLevels();
    };
    this.hud.onReplay = () => this.startLevel(this.level);
    this.hud.onQuit = () => this.showLevels();
  }

  private firstOpenLevel(): LevelDef {
    for (const level of LEVELS) {
      if (isLevelUnlocked(this.save, level.index) && !this.save.levels[level.id]?.completed) return level;
    }
    return LEVELS[0];
  }

  private persist(): void {
    writeSave(window.localStorage, this.save);
  }

  private clearScene(): void {
    this.scene.traverse((obj) => {
      if (obj !== this.scene) disposeObject(obj);
    });
    this.scene = new Scene();
    this.world = null;
    this.visual = null;
    this.dust = null;
    this.atmo = null;
    this.terrain = null;
  }

  private showTitle(): void {
    this.mode = 'title';
    this.clearScene();
    this.level = LEVELS[0];
    this.atmo = createAtmosphere(this.scene, this.level.sky);
    this.scene.add(new AmbientLight(0xffe6c4, 0.38));
    this.terrain = createTerrain(this.level);
    this.world = buildWorld(this.level, this.terrain);
    this.scene.add(this.world.root);
    this.spec = vehicleById(this.save.selectedVehicle);
    this.visual = createVehicleVisual(this.spec, this.save.paints[this.spec.id] ?? this.spec.defaultPaint);
    const start = this.world.start;
    this.state = createVehicleState(start.x, start.y, start.z, start.heading, this.spec);
    this.visual.root.position.set(start.x, start.y, start.z);
    this.visual.root.rotation.y = start.heading;
    this.scene.add(this.visual.root);
    this.hud.renderTitle(this.save, this.net.onlineCount, this.net.connected);
  }

  private showLevels(): void {
    this.mode = 'levels';
    if (!this.world) this.showTitle();
    this.mode = 'levels';
    this.hud.renderLevels(this.save);
  }

  private showGarage(): void {
    this.mode = 'garage';
    this.clearScene();
    const sky = LEVELS[0].sky;
    this.atmo = createAtmosphere(this.scene, sky);
    this.scene.background = new Color(sky.horizon);
    this.terrain = createTerrain(LEVELS[0]);
    this.world = buildWorld(LEVELS[0], this.terrain);
    this.scene.add(this.world.root);
    const spec = vehicleById(this.garagePreview);
    this.visual = createVehicleVisual(spec, this.save.paints[spec.id] ?? spec.defaultPaint);
    const start = this.world.start;
    this.visual.root.position.set(start.x, start.y, start.z);
    this.scene.add(this.visual.root);
    this.hud.renderGarage(this.save, spec);
  }

  private startLevel(level: LevelDef): void {
    this.mode = 'play';
    this.level = level;
    this.clearScene();
    this.atmo = createAtmosphere(this.scene, level.sky);
    this.scene.add(new AmbientLight(0xffe2c0, 0.34));
    this.terrain = createTerrain(level);
    this.world = buildWorld(level, this.terrain);
    this.scene.add(this.world.root);
    this.dust = new DustCloud(this.scene);
    this.spec = vehicleById(this.save.selectedVehicle);
    this.visual = createVehicleVisual(this.spec, this.save.paints[this.spec.id] ?? this.spec.defaultPaint);
    this.scene.add(this.visual.root);
    const start = this.world.start;
    this.state = createVehicleState(start.x, start.y, start.z, start.heading, this.spec);
    this.lastPose = { ...start };
    this.playTime = 0;
    this.nextCp = 0;
    this.coinsRun = 0;
    this.chase.snapBehind(this.state, this.spec);
    this.hud.renderPlay(this.playInfo());
    if (this.shot === 'play') {
      const p = pointAlong(this.terrain, 0.12);
      const s = sampleTerrain(this.terrain, p.x, p.z);
      this.state = createVehicleState(p.x, s.height, p.z, p.heading, this.spec);
      this.chase.snapBehind(this.state, this.spec);
    }
  }

  private pause(): void {
    if (this.mode !== 'play') return;
    this.mode = 'pause';
    this.hud.renderPause();
  }

  private resetCheckpoint(): void {
    if (!this.state || !this.terrain) return;
    this.state = resetToPose(this.spec, this.lastPose.x, this.lastPose.y, this.lastPose.z, this.lastPose.heading, this.state.boost);
    this.mode = 'play';
    this.hud.renderPlay(this.playInfo());
  }

  private playInfo() {
    return {
      level: this.level,
      checkpoint: this.nextCp,
      checkpointTotal: this.level.checkpointCount,
      time: this.playTime,
      coins: this.save.coins + this.coinsRun,
      speedKmh: Math.abs(this.state?.speed ?? 0) * 3.6,
      fourWd: this.input.fourWd,
      boost: this.state?.boost ?? 1,
      cam: this.chase.mode.toUpperCase(),
      muted: this.save.muted,
    };
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.menuClock += dt;
    this.frame++;
    this.resize();

    if (this.mode === 'play') this.tickPlay(dt);
    else this.tickMenu(dt);

    if (this.world) {
      flapBanners(this.world.banners, this.time);
      spinPickups(this.world.coins, this.world.boosts, this.time);
    }
    this.dust?.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.publish();
    requestAnimationFrame((t) => this.loop(t));
  }

  private tickMenu(dt: number): void {
    if (!this.visual) return;
    const target = new Vector3(this.visual.root.position.x, this.visual.root.position.y + 0.6, this.visual.root.position.z);
    const mobile = window.innerWidth < 900 || window.innerHeight < 500;
    const radius = this.mode === 'garage' ? (mobile ? 7.4 : 6.2) : mobile ? 9.2 : 8.4;
    const height = this.mode === 'garage' ? 2.4 : 3.2;
    this.chase.orbit(target, this.menuClock + (mobile ? 1.2 : 0), radius, height);
    if (this.atmo) followSun(this.atmo, target.x, target.y, target.z);
    if (this.mode === 'title' && this.frame % 30 === 0) {
      this.hud.renderTitle(this.save, this.net.onlineCount, this.net.connected);
    }
    void dt;
  }

  private tickPlay(dt: number): void {
    if (!this.state || !this.terrain || !this.visual || !this.world) return;
    const input = this.input.sample();
    if (input.pause) this.pause();
    if (input.camera) {
      this.chase.cycle();
      this.chase.snapBehind(this.state, this.spec);
    }
    if (input.reset) this.resetCheckpoint();
    this.input.consumePulses();
    if (this.mode !== 'play' || !this.state) return;

    this.playTime += dt;
    this.state = stepVehicle(
      this.state,
      {
        throttle: this.shot === 'play' ? 0.72 : input.throttle,
        brake: input.brake,
        steer: input.steer,
        boost: input.boost,
        fourWd: this.input.fourWd,
      },
      this.spec,
      this.terrain,
      dt,
    );

    if (this.state.flipped || this.state.fallen) this.resetCheckpoint();

    const sample = sampleTerrain(this.terrain, this.state.x, this.state.z, this.state.hint);
    if (this.nextCp < this.world.checkpoints.length) {
      const cp = this.world.checkpoints[this.nextCp];
      if (Math.hypot(this.state.x - cp.x, this.state.z - cp.z) < 8) {
        this.nextCp++;
        this.lastPose = { x: cp.x, y: cp.y, z: cp.z, heading: cp.heading };
        this.audio.chime();
      }
    } else if (Math.hypot(this.state.x - this.world.finish.x, this.state.z - this.world.finish.z) < 9) {
      this.finishLevel();
      return;
    }

    for (const coin of this.world.coins) {
      if (!coin.visible) continue;
      if (Math.hypot(this.state.x - coin.position.x, this.state.z - coin.position.z) < 2.1) {
        coin.visible = false;
        this.coinsRun += 1;
        this.audio.coin();
      }
    }
    for (const can of this.world.boosts) {
      if (!can.visible) continue;
      if (Math.hypot(this.state.x - can.position.x, this.state.z - can.position.z) < 2.2) {
        can.visible = false;
        this.state = addBoost(this.state, 0.35);
        this.audio.coin();
      }
    }

    if (this.state.speed > 3) {
      const color = sample.surface === 'mud' || sample.inWater ? 0x4a3824 : sample.surface === 'snow' ? 0xe8eef2 : 0xc2b092;
      this.dust?.burst(this.state.x, sample.height + 0.2, this.state.z, color, sample.surface === 'mud' ? 5 : 2);
      if (sample.inWater || sample.surface === 'mud') this.audio.splash();
    }

    syncVehicleVisual(this.visual, this.state, this.spec, input.brake > 0);
    this.chase.update(this.state, this.spec, dt);
    if (this.atmo) followSun(this.atmo, this.state.x, this.state.y, this.state.z);
    this.audio.updateEngine(this.state.rpm, this.state.speed, this.state.lastSurface, true);
    this.hud.updatePlay(this.playInfo());
  }

  private finishLevel(): void {
    const result = applyLevelResult(this.save, this.level, this.playTime, this.coinsRun);
    this.save = result.save;
    this.persist();
    this.mode = 'complete';
    this.audio.fanfare();
    this.hud.renderComplete(this.level, this.playTime, result.stars, result.coins, this.level.index < 10);
  }

  private resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    }
  }

  private publish(): void {
    window.__SOLARIS = {
      ready: true,
      frame: this.frame,
      mode: this.mode,
      level: this.level.id,
      vehicle: this.spec.id,
    };
  }
}

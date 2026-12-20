import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from 'three';
import { Soundscape } from './audio';
import { ParticlePool, SkidPool } from './fx';
import { Hud, MapBlip } from './hud';
import { Input } from './input';
import { RendererStack, probeFloatTargets } from './pipeline';
import { createScenery, placeTrain, pulseDome } from './scenery';
import { CarVisual, createAvatar, createCar, createHelicopter, syncPaint } from './vehicles';
import { createVehicleVisual } from './fleet';
import { applyRam, cyclePaint, cycleVehicle, paintByIndex, ramClearsBlock, vehicleByIndex, VEHICLES, PARKED_FLEET } from '../sim/garage';
import { clamp } from '../sim/math';
import { clampToWorld, nearBoundary } from '../sim/bounds';
import { applyImpact, createIntegrity, damageStage, resetIntegrity, tickIntegrity } from '../sim/damage';
import { createFlyer, stepFlyer } from '../sim/physics';
import type { FlyerBody } from '../sim/physics';
import { NetClient, RemotePlayer, ChatLine } from './net';
import { requestRestartAd } from './ads';
import { disembark, metroStations, nearestStation, stepRide, stepTrain, tryBoard } from '../sim/metro';
import { acceptContract, chooseContractKind, contractPayout, createContract, inDriftZone, stepCombo, tickContract } from '../sim/missions';
import type { Contract } from '../sim/missions';
import { createPhotoOrbit, photoCameraOffset, stepPhotoOrbit } from '../sim/photo';
import { createVehicle, resolveCircleAabbs, resolveCirclePair, stepVehicle } from '../sim/physics';
import type { VehicleBody } from '../sim/physics';
import { DEFAULT_QUALITY, QUALITY_PRESETS, GraphicsQuality } from '../sim/quality';
import { FloatTargetCaps } from '../sim/quality';
import { beginFlight, courseContact, createAir, detectLaunch, stepFlight } from '../sim/stunts';
import { DEFAULT_TIME, TIME_CYCLE, TimeOfDayId, nextTime, timeById } from '../sim/time';
import { createPedestrians, createTraffic, stepPedestrians, stepTraffic } from '../sim/traffic';
import type { Pedestrian, TrafficCar } from '../sim/traffic';
import {
  actionPrompt,
  createBody,
  elevatorPads,
  nearestPad,
  startElevator,
  stepTraversal,
} from '../sim/traversal';
import {
  buildingAabbs,
  buildPedPaths,
  buildTrafficRoutes,
  surfaceDrag,
} from '../sim/world';
import {
  CIRCUIT,
  boostPadSpots,
  createLapState,
  formatLap,
  startPose,
  tickLap,
} from '../sim/circuit';
import {
  Challenge,
  ChallengeKind,
  Coin,
  collectCoins,
  createChallenge,
  createCoins,
  nextChallengeKind,
  rankForXp,
  startChallenge,
  tickChallenge,
} from '../sim/challenges';
import { CylinderGeometry, MeshStandardMaterial as StdMat } from 'three';
import {
  createHelicopter as makeHeliState,
  createRoster,
  stepHelicopter,
  tickDirector,
  wantedStars,
} from '../sim/director';
import type { HeliState, InspectorSnapshot, PoliceUnit, Roadblock } from '../sim/director';

const PADS = elevatorPads();
const ROUTES = buildTrafficRoutes();
const PED_PATHS = buildPedPaths();
const AABBS = buildingAabbs();
const START = startPose();
const BOOSTS = boostPadSpots();

export class Game {
  private scene = new Scene();
  private camera = new PerspectiveCamera(68, 1, 0.45, 1800);
  private stack: RendererStack;
  private scenery: ReturnType<typeof createScenery>;
  private input: Input;
  private hud: Hud;
  private audio = new Soundscape();
  private caps: FloatTargetCaps;
  private mode: 'title' | 'play' | 'paused' | 'photo' = 'title';
  private timeId: TimeOfDayId = DEFAULT_TIME;
  private quality: GraphicsQuality = DEFAULT_QUALITY;
  private body: VehicleBody = createVehicle(START.x, START.z, START.heading);
  private flyer: FlyerBody = createFlyer(START.x, START.z, START.heading);
  private hull = createIntegrity();
  private score = 0;
  private best = Number(localStorage.getItem('solaris-best') || 0);
  private boundWarn = 0;
  private showGarage = false;
  private multiplayer = false;
  private chatOpen = false;
  private chatUnread = 0;
  private chatLines: ChatLine[] = [];
  private net = new NetClient();
  private peers = new Map<string, { state: RemotePlayer; visual: CarVisual }>();
  private parked: { index: number; visual: CarVisual; x: number; z: number; heading: number }[] = [];
  private restarting = false;
  private nitroLatch = false;
  private air = createAir();
  private foot = createBody(START.x, START.z);
  private laps = createLapState();
  private coins: Coin[] = createCoins();
  private coinMeshes: Mesh[] = [];
  private gateMeshes: Mesh[] = [];
  private challenge: Challenge = createChallenge('checkpoint');
  private showMissions = false;
  private xp = Number(localStorage.getItem('solaris-xp') || 0);
  private onlineNames: string[] = [];
  private challengeHold = 0;
  private ride = { boarded: false, distance: 40 };
  private trainDistance = 40;
  private inCar = false;
  private vehicleIndex = 0;
  private paintIndex = 0;
  private cars: CarVisual[] = [];
  private policeCars: CarVisual[] = [];
  private trafficCars: CarVisual[] = [];
  private traffic: TrafficCar[] = [];
  private pedMeshes: Group[] = [];
  private peds: Pedestrian[] = [];
  private units: PoliceUnit[] = createRoster();
  private heliState: HeliState = makeHeliState(0, 80);
  private heli: ReturnType<typeof createHelicopter>;
  private avatar: ReturnType<typeof createAvatar>;
  private smoke: ParticlePool;
  private sparks: ParticlePool;
  private skids: SkidPool;
  private heat = 0;
  private hidden = 0;
  private clock = 0;
  private roadblock: Roadblock | null = null;
  private cash = 1250;
  private rep = 4;
  private combo = 0;
  private comboIdle = 0;
  private driftRecent = 0;
  private contract: Contract | null = null;
  private showContracts = false;
  private showInspector = false;
  private inspector: InspectorSnapshot | null = null;
  private banner = '';
  private bannerT = 0;
  private bust = 0;
  private nearMissCooldown = 0;
  private hitCooldown = 0;
  private skidGap = 0;
  private cam = new Vector3(70, 22, 200);
  private look = new Vector3();
  private photo = createPhotoOrbit();
  private lookYaw = 0.4;
  private lookPitch = 0.15;
  private lines: Mesh;
  private frame = 0;
  private last = 0;
  private shot: string | null;
  private api: {
    ready: boolean;
    frame: number;
    mode: string;
    time: string;
    quality: string;
    heat: number;
    stars: number;
    speed: number;
    post: boolean;
    vehicle: string;
    heading: number;
    health: number;
    start: () => void;
    setTime: (id: string) => void;
    setQuality: (id: string) => void;
    setHeat: (n: number) => void;
    setInspector: (open: boolean) => void;
    getInspector: () => InspectorSnapshot | null;
  };

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement, private app: HTMLElement, shot: string | null) {
    this.shot = shot;
    this.stack = new RendererStack(canvas, !!shot);
    this.caps = probeFloatTargets(this.stack.renderer);
    this.scenery = createScenery(this.scene);
    this.stack.configure(this.scene, this.camera, QUALITY_PRESETS[this.quality], this.caps);
    this.scene.add(this.camera);
    this.input = new Input(canvas);
    this.hud = new Hud(ui, {
      play: () => this.play(false),
      multiplayer: () => this.play(true),
      quality: (q) => this.setQuality(q),
      resume: () => {
        this.mode = 'play';
      },
      accept: () => this.acceptOffer(),
      closeContracts: () => {
        this.showContracts = false;
      },
      radio: () => {
        this.audio.resume();
        this.audio.nextTrack();
      },
      mute: () => {
        this.audio.resume();
        this.audio.toggleMute();
      },
      missions: () => {
        this.showMissions = !this.showMissions;
      },
      pickMission: (kind) => this.beginChallenge(kind as ChallengeKind),
      nextMission: () => this.beginChallenge(nextChallengeKind(this.challenge.kind)),
      time: () => {
        this.timeId = nextTime(this.timeId);
        this.applyTime(true);
      },
      garage: () => {
        this.showGarage = !this.showGarage;
      },
      pickVehicle: (index) => this.spawnVehicle(index),
      repair: () => this.repairVehicle(),
      restart: () => this.requestWreckRestart(),
      chatToggle: () => {
        this.chatOpen = !this.chatOpen;
        if (this.chatOpen) this.chatUnread = 0;
      },
      chatSend: (text) => this.net.sendChat(text),
      chatFocus: (on) => this.input.setTyping(on),
      hold: (code, on) => this.input.holdVirtual(code, on),
    });
    this.cars = VEHICLES.map((vehicle) => createVehicleVisual(vehicle.id, true));
    for (const car of this.cars) this.scene.add(car.root);
    syncPaint(this.cars, paintByIndex(0));
    this.parked = PARKED_FLEET.map((spot) => {
      const index = VEHICLES.findIndex((v) => v.id === spot.id);
      const visual = createVehicleVisual(spot.id, false);
      visual.root.position.set(spot.x, 0, spot.z);
      visual.root.rotation.y = spot.heading;
      this.scene.add(visual.root);
      return { index, visual, x: spot.x, z: spot.z, heading: spot.heading };
    });
    this.net.on({
      chat: (line) => {
        this.chatLines.push(line);
        if (!this.chatOpen) this.chatUnread += 1;
      },
      join: (_id, name) => this.chatLines.push({ id: 'sys', name: 'Bay', text: `${name} joined`, system: true, ts: Date.now() }),
      leave: (id, name) => {
        this.chatLines.push({ id: 'sys', name: 'Bay', text: `${name} left`, system: true, ts: Date.now() });
        const peer = this.peers.get(id);
        if (peer) {
          this.scene.remove(peer.visual.root);
          this.peers.delete(id);
        }
      },
      snap: (players) => this.syncPeers(players),
      welcome: (_id, players) => {
        this.syncPeers(players);
        this.onlineNames = this.net.names;
      },
      presence: (presence) => {
        this.onlineNames = presence.names;
      },
    });
    this.net.connect(`Rider${Math.floor(Math.random() * 90 + 10)}`);
    this.mountPickups();
    this.policeCars = Array.from({ length: 6 }, () => createCar('interceptor', false));
    for (const car of this.policeCars) {
      car.paint.color.set('#141c2e');
      car.root.visible = false;
      this.scene.add(car.root);
    }
    const settings = QUALITY_PRESETS[this.quality];
    this.traffic = createTraffic(16, ROUTES);
    this.trafficCars = this.traffic.map((car) => {
      const vis = createCar('sedan', false);
      vis.paint.color.setHex(car.color);
      this.scene.add(vis.root);
      return vis;
    });
    this.peds = createPedestrians(28, PED_PATHS);
    this.pedMeshes = this.peds.map((ped) => {
      const group = new Group();
      const body = new Mesh(new BoxGeometry(0.42, 1.05, 0.28), new MeshStandardMaterial({ color: ped.shirt, roughness: 0.6 }));
      body.position.y = 0.85;
      body.castShadow = true;
      group.add(body);
      this.scene.add(group);
      return group;
    });
    this.heli = createHelicopter();
    this.heli.root.remove(this.heli.target);
    this.scene.add(this.heli.root, this.heli.target);
    this.avatar = createAvatar();
    this.avatar.root.visible = false;
    this.scene.add(this.avatar.root);
    this.smoke = new ParticlePool(settings.particles, false);
    this.sparks = new ParticlePool(120, true);
    this.scene.add(this.smoke.points, this.sparks.points);
    this.skids = new SkidPool(420);
    this.scene.add(this.skids.mesh);
    const shadow = new Mesh(
      new PlaneGeometry(2.6, 4.4),
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.scene.add(shadow);
    this.scene.userData.contactShadow = shadow;
    const lineMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    this.lines = new Mesh(new PlaneGeometry(1, 1), lineMat);
    const rig = new Group();
    for (let i = 0; i < 12; i++) {
      const streak = new Mesh(new PlaneGeometry(0.015, 0.32), lineMat);
      const a = (i / 12) * Math.PI * 2;
      streak.position.set(Math.cos(a) * 0.62, Math.sin(a) * 0.34, -1.2);
      streak.rotation.z = a;
      rig.add(streak);
    }
    this.camera.add(rig);
    this.lines = rig.children[0] as Mesh;
    this.scene.userData.lines = lineMat;
    this.applyTime(false);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    if (shot === 'night' || shot === 'inspector') {
      this.timeId = 'midnight-neon';
      this.heat = 5;
      this.applyTime(false);
    }
    if (shot === 'sunset' || shot === 'night' || shot === 'inspector') {
      this.mode = 'play';
      this.inCar = true;
      this.body.x = START.x;
      this.body.z = START.z;
      this.body.heading = START.heading;
      this.body.speed = 33;
      this.body.nitro = 0.8;
      if (shot === 'inspector') this.showInspector = true;
    }
    this.api = {
      ready: false,
      frame: 0,
      mode: this.mode,
      time: this.timeId,
      quality: this.quality,
      heat: this.heat,
      stars: wantedStars(this.heat),
      speed: 0,
      post: this.stack.usePost,
      vehicle: vehicleByIndex(0).name,
      heading: 0,
      health: 100,
      start: () => this.play(false),
      setTime: (id) => {
        if ((TIME_CYCLE as string[]).includes(id)) {
          this.timeId = id as TimeOfDayId;
          this.applyTime(true);
        }
      },
      setQuality: (id) => {
        if (id === 'ultra' || id === 'high' || id === 'performance') this.setQuality(id);
      },
      setHeat: (n) => {
        this.heat = clamp(n, 0, 5);
      },
      setInspector: (open) => {
        this.showInspector = open;
      },
      getInspector: () => this.inspector,
    };
    (window as unknown as { __SOLARIS: object }).__SOLARIS = this.api;
  }

  start(): void {
    this.last = performance.now();
    requestAnimationFrame((now) => this.loop(now));
  }

  private loop(now: number): void {
    const frameDt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.frame += 1;
    this.update(frameDt);
    this.stack.render(this.scene, this.camera);
    this.api.ready = true;
    this.api.frame = this.frame;
    this.api.mode = this.mode;
    this.api.time = this.timeId;
    this.api.quality = this.quality;
    this.api.heat = this.heat;
    this.api.stars = wantedStars(this.heat);
    this.api.speed = this.body.speed;
    this.api.post = this.stack.usePost;
    this.api.vehicle = vehicleByIndex(this.vehicleIndex).name;
    this.api.heading = this.body.heading;
    this.api.health = this.hull.health;
    this.app.dataset.ready = 'true';
    requestAnimationFrame((t) => this.loop(t));
  }

  private play(multiplayer: boolean): void {
    this.audio.resume();
    this.mode = 'play';
    this.inCar = true;
    this.ride.boarded = false;
    this.air.active = false;
    this.multiplayer = multiplayer;
    this.repairVehicle();
    this.body.x = START.x;
    this.body.z = START.z;
    this.body.heading = START.heading;
    this.body.speed = 0;
    this.body.nitro = 1;
    this.heat = 0;
    this.audio.stopChase(true);
    this.cam.set(this.body.x + 12, 4, this.body.z + 2);
    if (!this.net.connected) this.net.connect(this.net.name || `Rider${Math.floor(Math.random() * 90 + 10)}`);
    this.showMissions = false;
  }

  private spawnVehicle(index: number): void {
    this.vehicleIndex = cycleVehicle(index, 0);
    this.inCar = true;
    this.showGarage = false;
    this.air.active = false;
    const def = vehicleByIndex(this.vehicleIndex);
    this.audio.setEngineKind(def.kind === 'saucer' ? 'ufo' : def.id.startsWith('volt') ? 'electric' : 'combustion');
    if (def.flying) {
      this.flyer.x = this.body.x;
      this.flyer.z = this.body.z;
      this.flyer.heading = this.body.heading;
      this.flyer.speed = this.body.speed;
      this.flyer.y = def.kind === 'saucer' ? 10 : Math.max(this.flyer.y, 1.2);
      this.flyer.vy = 0;
    }
    this.banner = def.name;
    this.bannerT = 1.4;
  }

  private repairVehicle(): void {
    resetIntegrity(this.hull);
    this.body.speed = 0;
    this.restarting = false;
  }

  private requestWreckRestart(): void {
    if (this.restarting) return;
    this.restarting = true;
    void requestRestartAd(() => this.respawnFresh());
  }

  private respawnFresh(): void {
    this.repairVehicle();
    this.body.x = START.x;
    this.body.z = START.z;
    this.body.heading = START.heading;
    this.body.speed = 0;
    this.flyer.x = START.x;
    this.flyer.z = START.z;
    this.heat = 0;
    this.audio.stopChase(true);
    this.audio.haltAll();
    this.flyer.y = vehicleByIndex(this.vehicleIndex).kind === 'saucer' ? 10 : 0;
    this.inCar = true;
    this.banner = 'FRESH RIDE';
    this.bannerT = 1.6;
  }

  private syncPeers(players: RemotePlayer[]): void {
    const seen = new Set<string>();
    for (const state of players) {
      if (state.id === this.net.id) continue;
      seen.add(state.id);
      let peer = this.peers.get(state.id);
      if (!peer) {
        const visual = createVehicleVisual((VEHICLES.find((v) => v.id === state.vehicle)?.id ?? 'gt-x'), false);
        this.scene.add(visual.root);
        peer = { state, visual };
        this.peers.set(state.id, peer);
      }
      peer.state = state;
      peer.visual.root.position.set(state.x, state.y, state.z);
      peer.visual.root.rotation.y = state.heading;
      peer.visual.setPaint(paintByIndex(state.paint));
    }
    for (const [id, peer] of this.peers) {
      if (!seen.has(id)) {
        this.scene.remove(peer.visual.root);
        this.peers.delete(id);
      }
    }
  }

  private setQuality(q: GraphicsQuality): void {
    this.quality = q;
    const settings = QUALITY_PRESETS[q];
    this.stack.configure(this.scene, this.camera, settings, this.caps);
    this.scenery.sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
    if (this.scenery.sun.shadow.map) {
      this.scenery.sun.shadow.map.dispose();
      this.scenery.sun.shadow.map = null;
    }
    this.resize();
  }

  private applyTime(rebuildEnv: boolean): void {
    const tod = timeById(this.timeId);
    this.scenery.applyTime(tod);
    this.stack.setExposure(tod.exposure);
    if (rebuildEnv) this.scenery.envFor(this.stack.renderer, tod);
    else this.scenery.envFor(this.stack.renderer, tod);
  }

  private resize(): void {
    const width = this.app.clientWidth || window.innerWidth;
    const height = this.app.clientHeight || window.innerHeight;
    const cap = QUALITY_PRESETS[this.quality].pixelRatioCap;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.stack.setSize(width, height, Math.min(window.devicePixelRatio || 1, Math.min(2, cap)));
  }

  private update(frameDt: number): void {
    const playing = this.mode === 'play';
    const frozen = this.mode === 'paused' || this.mode === 'photo';
    const simScale = playing && this.inCar && this.air.active ? (this.air.slowMo > 0.02 && this.air.dramatic ? 0.45 : 1) : 1;
    const dt = frozen ? 0 : frameDt;
    const simDt = playing ? frameDt * simScale : this.mode === 'title' ? frameDt : 0;
    if (!frozen) this.clock += this.mode === 'title' ? frameDt : simDt;
    this.readKeys(playing);
    const vehicle = vehicleByIndex(this.vehicleIndex);
    const tod = timeById(this.timeId);
    let px = this.body.x;
    let pz = this.body.z;
    let py = 0;
    let heading = this.body.heading;
    let speed = this.body.speed;

    const drivingDef = vehicleByIndex(this.vehicleIndex);
    if (playing && this.inCar && this.hull.wrecked) {
      tickIntegrity(this.hull, frameDt);
      px = this.body.x;
      pz = this.body.z;
      heading = this.body.heading;
      speed = 0;
    } else if (playing && this.inCar && drivingDef.flying) {
      const axis = this.input.axis();
      const climb = this.input.climb() || (this.input.held('Space') ? 1 : 0);
      this.flyer.x = this.body.x;
      this.flyer.z = this.body.z;
      this.flyer.heading = this.body.heading;
      this.flyer.speed = this.body.speed;
      const grounded = drivingDef.kind === 'flyer' && this.flyer.y <= 1.35 && climb <= 0;
      if (grounded) {
        const stepped = stepVehicle(
          this.body,
          {
            throttle: axis.throttle,
            steer: axis.steer,
            brake: this.input.held('ArrowDown') && axis.throttle >= 0,
            handbrake: false,
            nitro: this.input.held('ShiftLeft') || this.input.held('ShiftRight'),
          },
          drivingDef.tuning,
          simDt,
          surfaceDrag(this.body.x, this.body.z),
        );
        void stepped;
        this.flyer.y = 0.9;
      } else {
        stepFlyer(
          this.flyer,
          {
            throttle: axis.throttle,
            steer: axis.steer,
            brake: false,
            handbrake: false,
            nitro: this.input.held('ShiftLeft') || this.input.held('ShiftRight'),
            climb,
          },
          simDt,
        );
        this.body.x = this.flyer.x;
        this.body.z = this.flyer.z;
        this.body.heading = this.flyer.heading;
        this.body.speed = this.flyer.speed;
        this.body.steer = this.flyer.steer;
        py = this.flyer.y;
      }
      const bound = clampToWorld(this.body.x, py, this.body.z, Math.sin(this.body.heading) * this.body.speed, Math.cos(this.body.heading) * this.body.speed);
      this.body.x = bound.x;
      this.body.z = bound.z;
      this.flyer.y = bound.y;
      py = bound.y;
      if (bound.hit) {
        this.body.speed *= 0.35;
        this.boundWarn = 1.1;
      }
      px = this.body.x;
      pz = this.body.z;
      heading = this.body.heading;
      speed = this.body.speed;
    } else if (playing && this.inCar) {
      if (this.air.active) {
        const award = stepFlight(this.air, frameDt);
        this.body.x = this.air.x;
        this.body.z = this.air.z;
        this.body.heading = this.air.heading;
        this.body.speed = this.air.speed;
        py = Math.max(0, this.air.y);
        if (award?.dramatic) {
          this.cash += award.cash;
          this.rep += award.rep;
          this.banner = `STUNT JUMP!  ${Math.round(award.distance)}m  +$${award.cash}`;
          this.bannerT = 2.8;
          const combo = stepCombo(this.combo, this.comboIdle, { drift: false, nearMiss: false, stunt: true }, frameDt);
          this.combo = combo.combo;
          this.comboIdle = combo.idle;
          this.addScore(180 + award.distance);
        }
      } else {
        const prevX = this.body.x;
        const prevZ = this.body.z;
        const axis = this.input.axis();
        const stepped = stepVehicle(
          this.body,
          {
            throttle: axis.throttle,
            steer: axis.steer,
            brake: this.input.held('Space') && axis.throttle >= 0,
            handbrake: this.input.held('Space'),
            nitro: this.input.held('ShiftLeft') || this.input.held('ShiftRight'),
          },
          vehicle.tuning,
          simDt,
          surfaceDrag(this.body.x, this.body.z),
        );
        this.driftRecent = Math.max(0, this.driftRecent - simDt * 6) + stepped.driftScore;
        const launch = detectLaunch(prevX, prevZ, this.body.x, this.body.z, Math.abs(this.body.speed), this.body.heading);
        if (launch) {
          beginFlight(this.air, this.body.x, this.body.z, this.body.heading, this.body.speed, launch.course.heightAt(1), launch.dramatic);
          py = this.air.y;
        } else {
          const groundHit = resolveCircleAabbs(this.body.x, this.body.z, 1.35, this.body.speed, this.body.heading, AABBS);
          this.body.x = groundHit.x;
          this.body.z = groundHit.z;
          this.body.speed = groundHit.speed;
          if (groundHit.impact > 0.45) this.burst(this.body.x, 0.6, this.body.z, groundHit.nx, groundHit.nz);
          if (groundHit.impact > 0.12) this.hurt(groundHit.impact, drivingDef.mass);
          this.collideTraffic(vehicle);
          const contact = courseContact(this.body.x, this.body.z);
          py = contact ? contact.y : 0;
          if (stepped.driftScore > 0) {
            const combo = stepCombo(this.combo, this.comboIdle, { drift: true, nearMiss: false, stunt: false }, simDt);
            this.combo = combo.combo;
            this.comboIdle = combo.idle;
            this.addScore(stepped.driftScore);
          }
        }
      }
      const bound = clampToWorld(this.body.x, py, this.body.z);
      this.body.x = bound.x;
      this.body.z = bound.z;
      if (bound.hit) {
        this.body.speed *= 0.4;
        this.boundWarn = 1.1;
      }
      px = this.body.x;
      pz = this.body.z;
      heading = this.body.heading;
      speed = this.body.speed;
    } else if (playing && this.ride.boarded) {
      const pose = stepRide(this.ride, simDt);
      this.trainDistance = this.ride.distance;
      px = pose.x;
      pz = pose.z;
      py = pose.y + 1.6;
      heading = pose.heading;
      speed = 18;
    } else if (playing) {
      const axis = this.input.axis();
      stepTraversal(
        this.foot,
        {
          forward: axis.throttle,
          strafe: axis.steer,
          sprint: this.input.held('ShiftLeft') || this.input.held('ShiftRight'),
          jump: this.input.consume('Space'),
          interact: false,
        },
        PADS,
        simDt,
      );
      px = this.foot.x;
      pz = this.foot.z;
      py = this.foot.y;
      heading = this.foot.heading;
      speed = Math.hypot(this.foot.vx, this.foot.vz);
      const bound = clampToWorld(this.foot.x, this.foot.y, this.foot.z);
      this.foot.x = bound.x;
      this.foot.z = bound.z;
      this.foot.y = bound.y;
      if (bound.hit) this.boundWarn = 1.1;
      px = this.foot.x;
      pz = this.foot.z;
      py = this.foot.y;
    } else if (this.mode === 'title') {
      px = this.body.x;
      pz = this.body.z;
      heading = this.body.heading;
    }

    if (!frozen) {
      const count = QUALITY_PRESETS[this.quality].traffic;
      const cityDt = simDt || frameDt;
      stepTraffic(this.traffic.slice(0, count), ROUTES, { x: px, z: pz, speed }, cityDt);
      stepPedestrians(this.peds.slice(0, QUALITY_PRESETS[this.quality].pedestrians), PED_PATHS, { x: px, z: pz, speed }, cityDt);
      if (!(playing && this.ride.boarded)) this.trainDistance = stepTrain(this.trainDistance, cityDt);
    }

    if (playing) this.updateDirector(px, pz, heading, speed, simDt);
    if (this.shot === 'night' || this.shot === 'inspector') this.poseChase();
    this.boundWarn = Math.max(0, this.boundWarn - frameDt);
    pulseDome(this.scene, this.boundWarn > 0 || nearBoundary(px, py, pz), this.clock);
    if (playing) this.tickRace(px, pz, heading, speed, simDt);
    if (this.net.connected) {
      this.net.sendState({
        x: px,
        y: py,
        z: pz,
        heading,
        vehicle: vehicleByIndex(this.vehicleIndex).id,
        paint: this.paintIndex,
        speed,
      });
    }
    if (this.body.boosting && !this.nitroLatch) {
      this.audio.nitroWhoosh();
      this.nitroLatch = true;
    }
    if (!this.body.boosting) this.nitroLatch = false;
    this.syncWorld(px, pz, py, heading, speed, simDt || frameDt, tod.headlights);
    this.frameCamera(px, pz, py, heading, speed, frozen ? frameDt : simDt, frameDt);
    if (this.shot === 'overview') {
      this.camera.position.set(0, 168, -28);
      this.camera.lookAt(0, 0, 0);
      this.camera.fov = 55;
      this.camera.updateProjectionMatrix();
    }
    this.paintHud(px, pz, heading, speed, py);
    this.audio.update({
      speed: this.inCar ? Math.abs(speed) : 0,
      drift: this.body.drift,
      chase: this.heat >= 1 && playing && !this.hull.wrecked,
      wind: this.foot.parachute || (this.air.active && this.air.dramatic),
      playing: playing && this.mode === 'play',
      wrecked: this.hull.wrecked,
    });
    if (!playing || this.hull.wrecked || this.heat < 1) this.audio.stopChase(true);
    this.input.endFrame();
  }

  private readKeys(playing: boolean): void {
    if (this.input.consume('KeyM')) this.audio.toggleMute();
    if (this.input.consume('KeyT') && this.mode !== 'photo') {
      this.timeId = nextTime(this.timeId);
      this.applyTime(true);
    }
    if (!playing && this.mode !== 'photo') return;
    if (this.input.consume('KeyP')) this.mode = this.mode === 'photo' ? 'play' : this.mode === 'play' ? 'photo' : this.mode;
    if (this.input.consume('Escape')) {
      if (this.mode === 'photo') this.mode = 'play';
      else if (this.mode === 'play') this.mode = 'paused';
      else if (this.mode === 'paused') this.mode = 'play';
    }
    if (this.mode !== 'play') {
      if (this.mode === 'photo') {
        const arrows =
          (this.input.held('ArrowLeft') ? -1 : 0) + (this.input.held('ArrowRight') ? 1 : 0);
        const pitch = (this.input.held('ArrowUp') ? 1 : 0) + (this.input.held('ArrowDown') ? -1 : 0);
        stepPhotoOrbit(this.photo, {
          yaw: arrows * 0.016 + this.input.dragX * 0.005,
          pitch: pitch * 0.012 - this.input.dragY * 0.004,
          zoom: this.input.wheel * 0.45,
        });
      }
      return;
    }
    if (this.input.consume('KeyG')) this.showContracts = !this.showContracts;
    if (this.input.consume('KeyI')) this.showInspector = !this.showInspector;
    if (this.input.consume('KeyC')) {
      this.paintIndex = cyclePaint(this.paintIndex);
      syncPaint(this.cars, paintByIndex(this.paintIndex));
      this.banner = paintByIndex(this.paintIndex).name;
      this.bannerT = 1.4;
    }
    if (this.input.consume('KeyV')) this.showGarage = !this.showGarage;
    if (this.input.consume('KeyB')) this.repairVehicle();
    if (this.input.consume('KeyF')) this.toggleCar();
    if (this.input.consume('KeyE')) this.interact();
    if (this.input.consume('KeyN')) this.audio.nextTrack();
  }

  private toggleCar(): void {
    if (this.ride.boarded || this.foot.mode === 'elevator' || this.foot.parachute) return;
    if (this.inCar) {
      if (this.air.active || Math.abs(this.body.speed) > 12) return;
      const rx = Math.cos(this.body.heading);
      const rz = -Math.sin(this.body.heading);
      this.foot.x = this.body.x + rx * 2.3;
      this.foot.z = this.body.z + rz * 2.3;
      this.foot.y = courseContact(this.body.x, this.body.z)?.y ?? 0;
      this.foot.vx = 0;
      this.foot.vz = 0;
      this.foot.vy = 0;
      this.foot.mode = 'onfoot';
      this.foot.heading = this.body.heading;
      this.inCar = false;
      return;
    }
    if (this.foot.mode !== 'onfoot') return;
    const parked = this.parked.find((car) => Math.hypot(this.foot.x - car.x, this.foot.z - car.z) < 3.6);
    if (parked && Math.hypot(this.foot.x - this.body.x, this.foot.z - this.body.z) > 3.4) {
      this.body.x = parked.x;
      this.body.z = parked.z;
      this.body.heading = parked.heading;
      this.spawnVehicle(parked.index);
      this.cam.set(this.body.x, 3, this.body.z);
      return;
    }
    if (Math.hypot(this.foot.x - this.body.x, this.foot.z - this.body.z) > 3.4) return;
    this.inCar = true;
    this.cam.set(this.body.x, 3, this.body.z);
  }

  private interact(): void {
    if (this.ride.boarded) {
      const drop = disembark(this.ride);
      this.foot.x = drop.x;
      this.foot.z = drop.z;
      this.foot.y = 0;
      this.foot.mode = 'onfoot';
      this.foot.vx = 0;
      this.foot.vz = 0;
      this.inCar = false;
      return;
    }
    const x = this.inCar ? this.body.x : this.foot.x;
    const z = this.inCar ? this.body.z : this.foot.z;
    const y = this.inCar ? 0 : this.foot.y;
    if (!this.inCar) {
      const pad = nearestPad(x, y, z, PADS);
      if (pad && this.foot.mode !== 'falling' && this.foot.mode !== 'parachute') {
        startElevator(this.foot, pad.pad, pad.which === 'ground');
        return;
      }
    }
    if (nearestStation(x, z) && tryBoard(this.ride, x, z)) {
      this.inCar = false;
      this.air.active = false;
      this.trainDistance = this.ride.distance;
    }
  }

  private collideTraffic(vehicle: ReturnType<typeof vehicleByIndex>): void {
    const count = QUALITY_PRESETS[this.quality].traffic;
    for (let i = 0; i < count; i++) {
      const car = this.traffic[i];
      const hit = resolveCirclePair(this.body.x, this.body.z, 1.35, this.body.speed, this.body.heading, car.x, car.z, 1.25);
      if (hit.overlap <= 0) {
        if (Math.hypot(this.body.x - car.x, this.body.z - car.z) < 3.6 && Math.abs(this.body.speed) > 24 && this.nearMissCooldown <= 0) {
          const combo = stepCombo(this.combo, this.comboIdle, { drift: false, nearMiss: true, stunt: false }, 0.016);
          this.combo = combo.combo;
          this.comboIdle = combo.idle;
          this.nearMissCooldown = 1.2;
          this.addScore(40);
          this.banner = 'NEAR MISS';
          this.bannerT = 0.8;
        }
        continue;
      }
      this.body.x = hit.x;
      this.body.z = hit.z;
      this.body.speed = hit.speed;
      car.x -= hit.nx * 1.5;
      car.z -= hit.nz * 1.5;
      if (hit.impact > 0.3) this.burst(this.body.x, 0.5, this.body.z, hit.nx, hit.nz);
      if (hit.impact > 0.12) this.hurt(hit.impact, vehicle.mass);
      if (hit.impact > 0.25 && this.hitCooldown <= 0) {
        this.heat = Math.min(5, this.heat + 1);
        this.hitCooldown = 1.4;
      }
    }
    for (const unit of this.units) {
      if (!unit.active || unit.role !== 'roadblock') continue;
      const hit = resolveCirclePair(this.body.x, this.body.z, 1.4, this.body.speed, this.body.heading, unit.x, unit.z, 1.45);
      if (hit.overlap <= 0) continue;
      if (ramClearsBlock(vehicle, Math.abs(this.body.speed))) {
        applyRam(unit, this.body.heading, this.body.speed);
        this.body.speed *= 0.93;
        this.burst(unit.x, 0.7, unit.z, hit.nx, hit.nz);
      } else {
        this.body.x = hit.x;
        this.body.z = hit.z;
        this.body.speed = hit.speed;
        if (hit.impact > 0.3) this.burst(this.body.x, 0.6, this.body.z, hit.nx, hit.nz);
        if (hit.impact > 0.12) this.hurt(hit.impact, vehicle.mass);
      }
    }
    for (const ped of this.peds) {
      if (!this.inCar) break;
      if (Math.hypot(ped.x - this.body.x, ped.z - this.body.z) < 1.15 && Math.abs(this.body.speed) > 10 && this.hitCooldown <= 0) {
        this.heat = Math.min(5, this.heat + 2);
        this.hitCooldown = 1.4;
        ped.scattering = true;
        ped.x += Math.cos(this.body.heading) * 2;
        ped.z += -Math.sin(this.body.heading) * 2;
      }
    }
  }

  private addScore(amount: number): void {
    this.score += Math.max(0, amount);
    if (this.score > this.best) {
      this.best = this.score;
      localStorage.setItem('solaris-best', String(Math.floor(this.best)));
    }
  }

  private hurt(impact: number, mass: number): void {
    const dmg = applyImpact(this.hull, impact, this.body.speed, mass);
    if (dmg <= 0) return;
    this.audio.crash(impact);
    const stage = damageStage(this.hull.health);
    if (stage === 'hurt' || stage === 'critical') {
      this.smoke.spawn(this.body.x, 0.8, this.body.z, 0, 1.4, 0, 0.9, 8, 0.2, 0.2, 0.22, 0);
    }
    if (stage === 'critical') {
      this.sparks.spawn(this.body.x, 0.7, this.body.z, 0, 3, 0, 0.4, 7, 1, 0.4, 0.1, 1);
    }
    if (this.hull.wrecked) {
      this.audio.explode();
      this.audio.stopChase(true);
      this.heat = 0;
      this.banner = 'WRECKED / VEHICLE DESTROYED';
      this.bannerT = 2.4;
      for (let i = 0; i < 18; i++) {
        this.sparks.spawn(this.body.x, 0.8, this.body.z, (i - 9) * 0.6, 4 + (i % 5), (i % 3) - 1, 0.6, 10, 1, 0.5, 0.15, 1);
      }
    }
  }

  private burst(x: number, y: number, z: number, nx: number, nz: number): void {
    for (let i = 0; i < 10; i++) {
      const j = i / 10;
      this.sparks.spawn(x, y, z, nx * 4 + (j - 0.5) * 6, 2 + j * 4, nz * 4 + (0.5 - j) * 6, 0.35, 8, 1, 0.8, 0.3, 1);
    }
  }

  private updateDirector(px: number, pz: number, heading: number, speed: number, dt: number): void {
    let near = false;
    for (const unit of this.units) {
      if (unit.active && Math.hypot(unit.x - px, unit.z - pz) < 26) near = true;
    }
    const out = tickDirector({
      heat: this.heat,
      hiddenSeconds: this.hidden,
      playerX: px,
      playerZ: pz,
      playerHeading: heading,
      playerSpeed: this.inCar ? speed : 0,
      units: this.units,
      offense: {
        collision: false,
        pedestrian: false,
        speeding: this.inCar && Math.abs(speed) > 30 && near,
        busted: false,
      },
      policeNearby: near && this.inCar,
      dt,
      time: this.clock,
      roadblock: this.roadblock,
      helicopter: this.heliState.active,
    });
    this.heat = out.heat;
    this.hidden = out.hiddenSeconds;
    this.roadblock = out.roadblock;
    this.inspector = out.inspector;
    stepHelicopter(this.heliState, px, pz, heading, out.helicopter, dt);
    if (this.inCar && this.heat >= 1 && Math.abs(speed) < 8) {
      let close = false;
      for (const unit of this.units) {
        if (unit.active && unit.role !== 'roadblock' && Math.hypot(unit.x - px, unit.z - pz) < 4.2) close = true;
      }
      this.bust = close ? this.bust + dt : 0;
      if (this.bust > 2.2) {
        this.banner = 'BUSTED';
        this.bannerT = 2;
        this.cash = Math.max(0, this.cash - 200);
        this.heat = 0;
        this.body.speed = 0;
        this.body.x = START.x;
        this.body.z = START.z;
        this.audio.stopChase(true);
        this.bust = 0;
        if (this.contract?.kind === 'evasion') this.contract = tickContract(this.contract, { driftScore: 0, x: px, z: pz, speed: 0, busted: true, inZone: false }, dt);
      }
    } else this.bust = 0;
    if (this.contract?.status === 'active') {
      tickContract(
        this.contract,
        {
          driftScore: this.inCar ? this.body.drift * Math.abs(this.body.speed) * dt * (this.body.drift > 0.38 ? 2.4 : 0) : 0,
          x: px,
          z: pz,
          speed: Math.abs(speed),
          busted: false,
          inZone: inDriftZone(this.contract, px, pz),
        },
        dt,
      );
      const status: string = this.contract.status;
      if (status === 'success') {
        const pay = contractPayout(this.contract, this.combo);
        this.cash += pay.cash;
        this.rep += pay.rep;
        this.banner = `${this.contract.title}  +$${pay.cash}`;
        this.bannerT = 2.4;
        this.contract = null;
      } else if (status === 'failed') {
        this.banner = 'CONTRACT FAILED';
        this.bannerT = 1.8;
        this.contract = null;
      }
    }
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    this.bannerT = Math.max(0, this.bannerT - dt);
    if (this.bannerT === 0) this.banner = '';
  }

  private acceptOffer(): void {
    if (this.contract?.status === 'active') return;
    const kind = chooseContractKind({ heat: this.heat, speed: Math.abs(this.body.speed), driftRecent: this.driftRecent });
    const x = this.inCar ? this.body.x : this.foot.x;
    const z = this.inCar ? this.body.z : this.foot.z;
    const heading = this.inCar ? this.body.heading : this.foot.heading;
    this.contract = acceptContract(createContract(kind, x, z, heading, (this.frame + this.rep * 13) >>> 0));
    this.showContracts = true;
  }

  private poseChase(): void {
    const h = this.body.heading;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const rx = Math.cos(h);
    const rz = -Math.sin(h);
    const spots = [
      { lx: -3.3, lz: 1.4, role: 'flank' as const },
      { lx: 3.5, lz: 8, role: 'pursue' as const },
      { lx: -6, lz: 28, role: 'roadblock' as const },
      { lx: 0, lz: 30, role: 'roadblock' as const },
      { lx: 6, lz: 28, role: 'roadblock' as const },
      { lx: 3.2, lz: -1.2, role: 'pursue' as const },
    ];
    this.units.forEach((unit, i) => {
      const s = spots[i];
      unit.active = true;
      unit.role = s.role;
      unit.x = this.body.x + rx * s.lx + fx * s.lz;
      unit.z = this.body.z + rz * s.lx + fz * s.lz;
      unit.heading = h + (i === 1 ? -0.25 : 0.05);
      unit.speed = 30;
    });
    this.heat = 5;
    this.heliState.active = true;
    this.heliState.x = this.body.x + fx * 22 + rx * 14;
    this.heliState.z = this.body.z + fz * 22 + rz * 14;
    this.heliState.y = 34;
    this.heliState.heading = h;
  }

  private syncWorld(px: number, pz: number, py: number, heading: number, speed: number, dt: number, headlights: boolean): void {
    const active = this.cars[this.vehicleIndex];
    this.cars.forEach((car, i) => {
      car.root.visible = this.inCar && i === this.vehicleIndex;
    });
    if (this.mode === 'title') {
      this.cars[0].root.visible = true;
      this.cars[0].root.position.set(this.body.x, 0, this.body.z);
      this.cars[0].root.rotation.y = this.body.heading;
      this.cars[0].setLights(true, 28);
      this.cars[0].underglow.emissiveIntensity = 3;
    }
    if (this.inCar) {
      active.root.position.set(this.body.x, py, this.body.z);
      active.root.rotation.y = this.body.heading;
      active.chassis.rotation.z = this.body.roll;
      active.chassis.rotation.x = this.body.pitch;
      active.setSteer(this.body.steer * 0.45);
      active.addSpin((Math.abs(this.body.speed) / 0.34) * dt);
      active.setBrake(this.input.held('Space'));
      active.setLights(headlights || this.air.active, headlights ? 42 : 0);
      active.setNitro(this.body.boosting ? 0.75 + Math.sin(this.clock * 42) * 0.25 : 0);
      active.underglow.emissiveIntensity = 1.6 + timeById(this.timeId).neon;
      const blob = this.scene.userData.contactShadow as Mesh | undefined;
      if (blob) {
        blob.visible = true;
        blob.position.set(this.body.x, Math.max(0.03, py + 0.03), this.body.z);
        blob.rotation.z = -this.body.heading;
      }
      if (this.body.drift > 0.42 && !this.air.active) {
        this.skidGap += Math.abs(this.body.speed) * dt;
        const fx = Math.sin(this.body.heading);
        const fz = Math.cos(this.body.heading);
        const rx = Math.cos(this.body.heading);
        const rz = -Math.sin(this.body.heading);
        if (this.skidGap > 0.45) {
          this.skidGap = 0;
          for (const side of [-0.8, 0.8]) {
            this.skids.lay(this.body.x - fx * 1.3 + rx * side, this.body.z - fz * 1.3 + rz * side, this.body.heading);
            this.smoke.spawn(this.body.x - fx * 1.3 + rx * side, 0.3, this.body.z - fz * 1.3 + rz * side, -fx * 0.4, 1.2, -fz * 0.4, 0.8, 7, 0.7, 0.7, 0.72, 0);
          }
        }
      }
    }
    this.avatar.root.visible = !this.inCar;
    this.avatar.chute.visible = this.foot.parachute;
    if (!this.inCar) {
      this.avatar.root.position.set(px, this.ride.boarded ? py : this.foot.y, pz);
      this.avatar.root.rotation.y = heading;
    }
    const trafficCount = QUALITY_PRESETS[this.quality].traffic;
    this.trafficCars.forEach((vis, i) => {
      const car = this.traffic[i];
      vis.root.visible = i < trafficCount;
      if (!vis.root.visible) return;
      vis.root.position.set(car.x, 0, car.z);
      vis.root.rotation.y = car.heading;
      vis.addSpin(car.speed / 0.34 * dt);
      vis.setLights(headlights, 0);
      vis.setBrake(false);
    });
    this.policeCars.forEach((vis, i) => {
      const unit = this.units[i];
      vis.root.visible = !!unit?.active && this.heat >= 1;
      if (!unit || !vis.root.visible) return;
      vis.root.position.set(unit.x, 0, unit.z);
      vis.root.rotation.y = unit.heading;
      vis.addSpin((unit.speed / 0.34) * dt);
      vis.setLights(headlights, 0);
      vis.setLightbar(this.clock, true);
    });
    const pedCount = QUALITY_PRESETS[this.quality].pedestrians;
    this.pedMeshes.forEach((mesh, i) => {
      const ped = this.peds[i];
      mesh.visible = i < pedCount;
      mesh.position.set(ped.x, 0, ped.z);
      mesh.rotation.y = ped.heading;
    });
    this.heli.root.visible = this.heliState.active || this.heliState.y < 48;
    this.heli.root.position.set(this.heliState.x, this.heliState.y, this.heliState.z);
    this.heli.root.rotation.y = this.heliState.heading;
    this.heli.rotor.rotation.y += dt * 32;
    this.heli.tailRotor.rotation.x += dt * 40;
    this.heli.spot.intensity = this.heliState.active ? 55 : 0;
    const sweep = Math.sin(this.clock * 1.4) * 7;
    this.heli.target.position.set(px + Math.cos(heading) * sweep, 0.5, pz - Math.sin(heading) * sweep);
    placeTrain(this.scenery.trainCars, this.ride.boarded ? this.ride.distance : this.trainDistance);
    for (const crown of this.scenery.palmCrowns) {
      const seed = crown.userData.seed as number;
      crown.rotation.z = Math.sin(this.clock * 1.3 + seed) * 0.08;
      crown.rotation.x = Math.cos(this.clock + seed) * 0.05;
    }
    this.scenery.waterMat.uniforms.uTime.value = this.clock;
    this.scenery.skyMat.uniforms.uTime.value = this.clock;
    this.syncPickups();
    this.smoke.update(dt);
    this.sparks.update(dt);
    const lineMat = this.scene.userData.lines as MeshBasicMaterial;
    const kick = this.body.boosting || Math.abs(speed) > 48 || (this.air.active && this.air.dramatic);
    lineMat.opacity = kick && this.inCar ? 0.35 : 0;
  }

  private frameCamera(px: number, pz: number, py: number, heading: number, speed: number, dt: number, realDt: number): void {
    const cam = this.camera;
    this.scenery.sky.position.copy(cam.position);
    const tod = timeById(this.timeId);
    const dir = this.scenery.skyMat.uniforms.uSunDir.value as Vector3;
    this.scenery.sun.position.set(px + dir.x * 90, dir.y * 90, pz + dir.z * 90);
    this.scenery.sun.target.position.set(px, py, pz);
    if (this.mode === 'title' || this.shot === 'title') {
      const orbit = this.shot === 'title' ? 0.35 : this.clock * 0.08;
      cam.position.set(40 + Math.sin(orbit) * 30, 92, -210 + Math.cos(orbit) * 16);
      cam.lookAt(0, 0, -20);
      cam.fov = 58;
      cam.updateProjectionMatrix();
      return;
    }
    if (this.mode === 'photo') {
      const focusY = this.inCar ? py + 0.8 : py + 1;
      const offset = photoCameraOffset(this.photo);
      cam.position.set(px + offset.x, focusY + offset.y, pz + offset.z);
      cam.lookAt(px, focusY, pz);
      return;
    }
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    let back = 8.2;
    let height = 3.1;
    let fov = 68;
    let lookAhead = 7;
    if (this.ride.boarded) {
      back = 14;
      height = 6;
      fov = 70;
      const ox = Math.cos(heading + this.lookYaw) * back;
      const oz = -Math.sin(heading + this.lookYaw) * back;
      this.lookYaw = clamp(this.lookYaw + this.input.dragX * 0.005, -1.2, 1.2);
      this.lookPitch = clamp(this.lookPitch - this.input.dragY * 0.003, -0.35, 0.7);
      const desired = this.look.set(px + ox, py + height + this.lookPitch * 4, pz + oz);
      this.cam.lerp(desired, 1 - Math.exp(-3 * realDt));
      cam.position.copy(this.cam);
      cam.lookAt(px + fx * 4, py + 1.2, pz + fz * 4);
      cam.fov = fov;
      cam.updateProjectionMatrix();
      return;
    }
    if (!this.inCar) {
      back = this.foot.parachute ? 9 : 5.2;
      height = this.foot.parachute ? 3.4 : 2.2;
      fov = this.foot.parachute ? 76 : 62;
      lookAhead = 4;
    } else if (this.air.active && this.air.dramatic) {
      back = 12;
      height = 5.2;
      fov = 80;
      lookAhead = 9;
    } else if (this.body.boosting) {
      back = 10.5;
      height = 3.4;
      fov = 84;
    }
    if (drivingFovBoost(this.body.boosting)) fov += 4;
    const desiredX = px - fx * back;
    const desiredZ = pz - fz * back;
    const desiredY = py + height;
    const k = 1 - Math.exp(-4.4 * Math.max(dt, realDt));
    this.cam.x += (desiredX - this.cam.x) * k;
    this.cam.y += (desiredY - this.cam.y) * k;
    this.cam.z += (desiredZ - this.cam.z) * k;
    const shake = (this.air.active && this.air.dramatic ? 0.08 : 0) + (this.body.boosting ? 0.04 : 0);
    cam.position.set(
      this.cam.x + Math.sin(this.clock * 53) * shake,
      this.cam.y + Math.cos(this.clock * 47) * shake * 0.6,
      this.cam.z,
    );
    cam.lookAt(px + fx * lookAhead, py + 1.1, pz + fz * lookAhead);
    cam.fov += (fov - cam.fov) * Math.min(1, realDt * 4);
    cam.updateProjectionMatrix();
    void tod;
  }

  private paintHud(px: number, pz: number, heading: number, speed: number, py: number): void {
    const vehicle = vehicleByIndex(this.vehicleIndex);
    const paint = paintByIndex(this.paintIndex);
    const pad = !this.inCar && !this.ride.boarded ? nearestPad(this.foot.x, this.foot.y, this.foot.z, PADS) : this.inCar ? nearestPad(this.body.x, 0, this.body.z, PADS) : null;
    const station = nearestStation(this.inCar ? this.body.x : this.foot.x, this.inCar ? this.body.z : this.foot.z);
    const falling = !this.inCar && !this.ride.boarded ? Math.max(0, this.foot.y - (this.foot.mode === 'onfoot' ? this.foot.y : 0)) : 0;
    const prompt = actionPrompt({
      driving: this.inCar,
      speed: Math.abs(speed),
      nearCar: !this.inCar && (Math.hypot(this.foot.x - this.body.x, this.foot.z - this.body.z) < 3.4 || this.parked.some((car) => Math.hypot(this.foot.x - car.x, this.foot.z - car.z) < 3.6)),
      fallingHeight: !this.inCar && (this.foot.mode === 'falling' || this.foot.mode === 'parachute') ? this.foot.y : 0,
      parachute: this.foot.parachute,
      elevator: pad && (this.inCar ? pad.which === 'ground' : true) ? pad.which : null,
      elevatorName: pad?.pad.name ?? null,
      nearStation: !!station && !this.ride.boarded,
      stationName: station?.name ?? null,
      onTrain: this.ride.boarded,
      photo: this.mode === 'photo',
    });
    const blips: MapBlip[] = [];
    for (const unit of this.units) if (unit.active && this.heat >= 1) blips.push({ x: unit.x, z: unit.z, kind: 'police' });
    if (this.heliState.active) blips.push({ x: this.heliState.x, z: this.heliState.z, kind: 'heli' });
    if (this.contract?.status === 'active') {
      const wp = this.contract.waypoints[this.contract.nextWaypoint];
      if (wp) blips.push({ x: wp.x, z: wp.z, kind: 'goal' });
    }
    for (const stop of metroStations()) blips.push({ x: stop.groundX, z: stop.groundZ, kind: 'station' });
    const mission = this.contract?.status === 'active'
      ? `${this.contract.title}  ${Math.floor(this.contract.progress)}/${this.contract.goal}`
      : 'G  —  Vesper contracts';
    this.hud.update({
      mode: this.mode,
      speed: this.inCar ? this.body.speed : speed,
      nitro: this.body.nitro,
      stars: wantedStars(this.heat),
      partial: this.heat - wantedStars(this.heat),
      cash: this.cash,
      xp: this.xp,
      rank: rankForXp(this.xp).rank,
      rep: this.rep,
      combo: this.combo,
      score: this.score,
      best: this.best,
      health: this.hull.health,
      mission: this.mode === 'play' ? mission : '',
      prompt: this.mode === 'play' ? prompt ?? '' : '',
      banner: this.bannerT > 0 ? this.banner : '',
      vehicle: vehicle.name,
      paint: paint.name,
      radio: this.audio.trackName,
      muted: this.audio.muted,
      quality: this.quality,
      timeLabel: timeById(this.timeId).label,
      inspector: this.inspector,
      showInspector: this.showInspector && this.mode !== 'photo',
      showContracts: this.showContracts && this.mode === 'play',
      showGarage: this.showGarage,
      showMissions: this.showMissions,
      offer: this.contract?.status === 'offered' ? this.contract : null,
      active: this.contract?.status === 'active' ? this.contract : null,
      challenge: this.challenge,
      lap: this.laps.lap,
      lapTime: formatLap(this.laps.currentMs),
      bestLap: formatLap(this.laps.bestMs),
      onlineLabel: this.onlineLabel(),
      onlineNames: this.onlineNames,
      coins: this.coins,
      px,
      pz,
      heading,
      blips: [
        ...blips,
        ...[...this.peers.values()].map((peer) => ({ x: peer.state.x, z: peer.state.z, kind: 'peer' as const })),
      ],
      flying: vehicle.flying,
      wrecked: this.hull.wrecked,
      boundWarn: this.boundWarn > 0,
      chatOpen: this.chatOpen,
      chatUnread: this.chatUnread,
      chatLines: this.chatLines,
      multiplayer: this.multiplayer,
      vehicleIndex: this.vehicleIndex,
    });
    void py;
    void falling;
  }

  private onlineLabel(): string {
    if (!this.net.connected) return this.mode === 'play' ? '1 (You)' : 'Offline';
    const joined = this.net.totalJoined ? ` · ${this.net.totalJoined} joined` : '';
    return `🟢 ${this.net.onlineCount} Online${joined}`;
  }

  private mountPickups(): void {
    const coinMat = new StdMat({ color: 0xffd24a, emissive: 0xffc107, emissiveIntensity: 1.4, metalness: 0.7, roughness: 0.25 });
    const nitroMat = new StdMat({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 1.5, metalness: 0.4, roughness: 0.2 });
    this.coinMeshes = this.coins.map((coin) => {
      const mesh = new Mesh(new CylinderGeometry(0.55, 0.55, 0.12, 14), coin.kind === 'nitro' ? nitroMat : coinMat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(coin.x, 0.7, coin.z);
      this.scene.add(mesh);
      return mesh;
    });
  }

  private syncPickups(): void {
    this.coinMeshes.forEach((mesh, i) => {
      const coin = this.coins[i];
      mesh.visible = !!coin && !coin.taken;
      if (mesh.visible) mesh.rotation.z = this.clock * 2.2;
    });
    const gates = this.challenge.status === 'active' ? this.challenge.gates : [];
    while (this.gateMeshes.length < gates.length) {
      const mesh = new Mesh(new CylinderGeometry(4.2, 4.2, 0.18, 20), new StdMat({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 1.5, transparent: true, opacity: 0.7 }));
      mesh.rotation.x = Math.PI / 2;
      this.scene.add(mesh);
      this.gateMeshes.push(mesh);
    }
    this.gateMeshes.forEach((mesh, i) => {
      const gate = gates[i];
      mesh.visible = !!gate && i >= this.challenge.nextGate;
      if (gate) mesh.position.set(gate.x, 1.4, gate.z);
    });
  }

  private beginChallenge(kind: ChallengeKind): void {
    this.challenge = startChallenge(createChallenge(kind, (this.frame + this.xp * 3) >>> 0));
    this.showMissions = false;
    this.banner = this.challenge.title.toUpperCase();
    this.bannerT = 1.8;
    if (kind === 'escape') this.heat = Math.max(this.heat, 2);
  }

  private tickRace(px: number, pz: number, heading: number, speed: number, dt: number): void {
    tickLap(this.laps, px, pz, performance.now(), heading);
    const pickup = collectCoins(this.coins, px, pz);
    if (pickup.picked.length) {
      this.cash += pickup.cash;
      this.body.nitro = Math.min(1, this.body.nitro + pickup.nitro);
      this.xp += pickup.picked.length * 8;
      localStorage.setItem('solaris-xp', String(this.xp));
      this.audio.pickup();
      this.banner = pickup.picked.some((c) => c.kind === 'nitro') ? 'NITRO ORB' : `+$${pickup.cash}`;
      this.bannerT = 0.8;
    }
    for (const pad of BOOSTS) {
      if (Math.hypot(px - pad.x, pz - pad.z) < 5.5) this.body.speed += 10 * dt;
    }
    if (this.challenge.status === 'active') {
      const before = this.challenge.status;
      this.challenge = tickChallenge(
        this.challenge,
        {
          x: px,
          z: pz,
          speed: Math.abs(speed),
          drift: this.body.drift,
          heat: this.heat,
          stuntScore: this.air.active ? 0 : 0,
          escaped: this.challenge.kind === 'escape' && this.heat < 1 && this.challenge.elapsed > 8,
        },
        dt,
      );
      if (this.challenge.kind === 'stunt' && this.air.active && this.air.dramatic) this.challenge.progress += dt * 8;
      const after: string = this.challenge.status;
      if (before === 'active' && after === 'success') {
        this.cash += this.challenge.cash;
        this.xp += this.challenge.xp;
        localStorage.setItem('solaris-xp', String(this.xp));
        this.audio.missionFanfare();
        this.banner = `${this.challenge.title}  +$${this.challenge.cash}`;
        this.bannerT = 2.4;
        this.audio.stopChase(true);
        if (this.challenge.kind === 'escape') this.heat = 0;
        this.challengeHold = 1.6;
      } else if (before === 'active' && after === 'failed') {
        this.banner = 'MISSION FAILED';
        this.bannerT = 1.8;
        this.challengeHold = 1.4;
      }
    } else if (this.challengeHold > 0) {
      this.challengeHold -= dt;
      if (this.challengeHold <= 0) this.beginChallenge(nextChallengeKind(this.challenge.kind));
    }
  }
}

function drivingFovBoost(boosting: boolean): boolean {
  return boosting;
}

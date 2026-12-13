import { djLine } from "../ai/commentary";
import { choosePedAction, type PedAction } from "../ai/pedestrians";
import { dominantStyle, emptyPlaystyle, observePlaystyle, type Playstyle, type StyleTag } from "../ai/playstyle";
import { planSquad, unitSees, type DirectorPlan, type SquadRole } from "../ai/tacticalDirector";
import { addHeat, createWanted, CRIME_HEAT, tickBust, tickWanted, type Crime, type SearchCone, type Wanted } from "../ai/wanted";
import { CLASSES, driveToward, stepFoot, stepVehicle, stepVertical, type ClassId } from "../entities/motion";
import { generateMission, missionMarker, missionObjective, tickMission, type MissionState } from "../missions/missions";
import {
  ENTER_RADIUS,
  getCity,
  isWater,
  nextWaypoint,
  pushCircle,
  roadSamples,
  sampleSurface,
  separatePair,
  solidRects,
  type CityData,
  type Point,
  type Rect,
} from "../world/city";
import { clamp, mulberry32, wrapAngle } from "./math";
import { nextPreset, sampleSky, TIME_PRESETS, type SkyParams } from "./sky";

export interface Control {
  forward: number;
  strafe: number;
  sprint: boolean;
  space: boolean;
  nitro: boolean;
  enter: boolean;
  acceptMission: boolean;
  cycleTime: boolean;
  cameraYaw: number;
}

export interface VehicleSnap {
  id: string;
  classId: ClassId;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  steer: number;
  throttle: number;
  skid: number;
  nitro: number;
  siren: boolean;
  active: boolean;
  occupied: boolean;
  kind: "civil" | "police" | "convoy";
  color: number;
  accent: number;
  health: number;
  headlights: boolean;
}

export interface PedSnap {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  action: PedAction;
  walk: number;
  color: number;
}

export interface Snapshot {
  time: number;
  playing: boolean;
  sky: SkyParams;
  player: {
    x: number;
    y: number;
    z: number;
    heading: number;
    vx: number;
    vz: number;
    speed: number;
    onFoot: boolean;
    airborne: boolean;
    vehicleId: string | null;
    vehicleName: string | null;
    walk: number;
  };
  vehicles: VehicleSnap[];
  pedestrians: PedSnap[];
  wanted: { heat: number; stars: number; los: boolean; hiddenTime: number; bust: number; cone: SearchCone | null };
  director: DirectorPlan;
  playstyle: Playstyle & { dominant: StyleTag };
  mission: MissionState | null;
  objective: string;
  marker: { x: number; y: number; z: number; label: string } | null;
  cash: number;
  respect: number;
  radio: string;
  toast: string;
  toastAlpha: number;
  nitro: number;
  sfx: { name: "" | "chime" | "fail" | "crash" | "theft"; nonce: number };
  city: CityData;
}

interface SimVehicle {
  id: string;
  classId: ClassId;
  kind: "civil" | "police" | "convoy";
  x: number;
  z: number;
  y: number;
  vy: number;
  heading: number;
  vx: number;
  vz: number;
  nitro: number;
  skid: number;
  airborne: boolean;
  active: boolean;
  occupied: boolean;
  siren: boolean;
  health: number;
  route: Point[];
  routeIndex: number;
  cruise: number;
  steer: number;
  throttle: number;
  rampP: number;
  color: number;
  accent: number;
  role: SquadRole;
}

interface SimPed {
  id: string;
  x: number;
  z: number;
  heading: number;
  route: Point[];
  index: number;
  color: number;
  walk: number;
  downFor: number;
  timer: number;
  action: PedAction;
}

export interface Session {
  city: CityData;
  update(dt: number, control: Control, mode: { playing: boolean }): void;
  snapshot: Snapshot;
}

const PED_COLORS = [0xff8b6a, 0x7ee0ff, 0xffd36a, 0xd6b4ff, 0xb6f2c2, 0xff7ad9, 0xfff2ea, 0x8fd0ff];

function idleControl(): Control {
  return {
    forward: 0,
    strafe: 0,
    sprint: false,
    space: false,
    nitro: false,
    enter: false,
    acceptMission: false,
    cycleTime: false,
    cameraYaw: -Math.PI / 2,
  };
}

export function emptyControl(): Control {
  return idleControl();
}

function makeVehicle(
  id: string,
  classId: ClassId,
  kind: SimVehicle["kind"],
  x: number,
  z: number,
  heading: number,
  route: Point[],
  cruise: number,
): SimVehicle {
  const tune = CLASSES[classId];
  return {
    id,
    classId,
    kind,
    x,
    z,
    y: 0,
    vy: 0,
    heading,
    vx: 0,
    vz: 0,
    nitro: 1,
    skid: 0,
    airborne: false,
    active: true,
    occupied: false,
    siren: false,
    health: 100,
    route,
    routeIndex: 0,
    cruise,
    steer: 0,
    throttle: 0,
    rampP: -1,
    color: tune.color,
    accent: tune.accent,
    role: "patrol",
  };
}

function speedOf(v: { vx: number; vz: number }): number {
  return Math.hypot(v.vx, v.vz);
}

function bounce(body: { x: number; z: number; vx: number; vz: number }, radius: number, rects: Rect[]): number {
  const res = pushCircle(body.x, body.z, radius, rects);
  body.x = res.x;
  body.z = res.z;
  if (!res.hit) return 0;
  const vn = body.vx * res.nx + body.vz * res.nz;
  if (vn < 0) {
    body.vx -= res.nx * vn * 1.4;
    body.vz -= res.nz * vn * 1.4;
    return -vn;
  }
  return 0;
}

export function createSession(seed = 2026): Session {
  const city = getCity();
  const rng = mulberry32(seed);
  const solids = solidRects(city);
  const vehicles: SimVehicle[] = city.spawns.map((spawn) =>
    makeVehicle(spawn.id, spawn.classId, "civil", spawn.x, spawn.z, spawn.heading, [], 0),
  );
  const trafficColors = [0x3d9bff, 0xff5d8f, 0xffe14a, 0x47e0c0, 0xc084fc, 0xff7a3d, 0xf8f1e4];
  city.routes.outer.forEach((_, index) => {
    const at = city.routes.outer[index % city.routes.outer.length];
    const along = index / city.routes.outer.length;
    const next = city.routes.outer[(index + 1) % city.routes.outer.length];
    const car = makeVehicle(
      `traffic-${index}`,
      index % 2 === 0 ? "muscle" : "coupe",
      "civil",
      at.x + (next.x - at.x) * along * 0.15,
      at.z + (next.z - at.z) * along * 0.15,
      Math.atan2(next.z - at.z, next.x - at.x),
      city.routes.outer,
      12,
    );
    car.color = trafficColors[index % trafficColors.length];
    vehicles.push(car);
  });
  for (let i = 0; i < 3; i += 1) {
    const at = city.routes.inner[i];
    const next = city.routes.inner[(i + 1) % city.routes.inner.length];
    const car = makeVehicle(
      `traffic-inner-${i}`,
      i === 1 ? "buggy" : "coupe",
      "civil",
      at.x,
      at.z,
      Math.atan2(next.z - at.z, next.x - at.x),
      city.routes.inner,
      11,
    );
    car.color = trafficColors[(i + 3) % trafficColors.length];
    vehicles.push(car);
  }
  const policeStarts = [
    { x: -56, z: 78 },
    { x: 130, z: -40 },
    { x: 150, z: -150 },
    { x: -150, z: -80 },
    { x: 50, z: 50 },
  ];
  policeStarts.forEach((at, i) => {
    const car = makeVehicle(`sba-${i}`, "interceptor", "police", at.x, at.z, Math.PI, city.routes.patrol, 14);
    car.active = i < 2;
    car.color = 0xf4f7ff;
    car.accent = 0x2f6bff;
    vehicles.push(car);
  });
  const convoyStart = city.routes.convoy[0];
  const convoy = makeVehicle("hauler", "hauler", "convoy", convoyStart.x, convoyStart.z, -Math.PI / 2, city.routes.convoy, 13);
  convoy.active = false;
  vehicles.push(convoy);

  const pedestrians: SimPed[] = [];
  for (let i = 0; i < 8; i += 1) {
    const dir = i % 2 === 0 ? 1 : -1;
    const route: Point[] = [];
    for (let x = -150; x <= 150; x += 30) route.push({ x: dir > 0 ? x : -x, z: 91.5 });
    pedestrians.push({
      id: `ped-${i}`,
      x: -140 + i * 34,
      z: 91.5,
      heading: dir > 0 ? 0 : Math.PI,
      route,
      index: i % route.length,
      color: PED_COLORS[i % PED_COLORS.length],
      walk: rng() * 4,
      downFor: 0,
      timer: 0,
      action: "stroll",
    });
  }
  for (let i = 0; i < 4; i += 1) {
    const park = city.parks[0];
    const route = park
      ? [
          { x: park.minX + 3, z: park.minZ + 3 },
          { x: park.maxX - 3, z: park.minZ + 3 },
          { x: park.maxX - 3, z: park.maxZ - 3 },
          { x: park.minX + 3, z: park.maxZ - 3 },
        ]
      : [{ x: -25, z: -25 }];
    pedestrians.push({
      id: `ped-park-${i}`,
      x: route[i % route.length].x,
      z: route[i % route.length].z,
      heading: 0,
      route,
      index: i % route.length,
      color: PED_COLORS[(i + 3) % PED_COLORS.length],
      walk: rng(),
      downFor: 0,
      timer: 0,
      action: "stroll",
    });
  }

  const player = {
    x: city.playerStart.x,
    y: 0,
    z: city.playerStart.z,
    heading: city.playerStart.heading,
    vx: 0,
    vy: 0,
    vz: 0,
    onFoot: true,
    vehicleId: null as string | null,
    walk: 0,
    airborne: false,
    rampP: -1,
  };
  let wanted: Wanted = createWanted();
  let bust = 0;
  let grace = 0;
  let cash = 250;
  let respect = 0;
  let playstyle = emptyPlaystyle();
  let mission: MissionState | null = null;
  let timeOfDay: number = TIME_PRESETS.golden;
  let playTime = 0;
  let worldTime = 0;
  let toast = "Solara Boulevard. The coupe on your right is unlocked.";
  let toastT = 4;
  let radio = djLine({ stars: 0, speed: 0, night: 0, golden: 1, mission: null, index: 0 });
  let radioT = 0;
  let radioIndex = 0;
  let sfx: Snapshot["sfx"] = { name: "", nonce: 0 };
  const stolen = new Set<string>();
  const hitCd = new Map<string, number>();
  let crashCd = 0;
  let styled = false;
  let losAny = false;

  const ping = (name: Snapshot["sfx"]["name"]) => {
    sfx = { name, nonce: sfx.nonce + 1 };
  };

  const playerBody = (): { x: number; z: number; vx: number; vz: number; heading: number } => {
    if (!player.onFoot && player.vehicleId) {
      const car = vehicles.find((v) => v.id === player.vehicleId);
      if (car) return car;
    }
    return player;
  };

  const commitCrime = (crime: Crime, at: { x: number; z: number; vx: number; vz: number }) => {
    if (grace > 0) return;
    addHeat(wanted, CRIME_HEAT[crime]);
    wanted.lastX = at.x;
    wanted.lastZ = at.z;
    wanted.lastVx = at.vx;
    wanted.lastVz = at.vz;
    wanted.hasLast = true;
  };

  const exitVehicle = () => {
    const car = vehicles.find((v) => v.id === player.vehicleId);
    if (!car) {
      player.onFoot = true;
      player.vehicleId = null;
      return;
    }
    car.occupied = false;
    const sides = [1, -1, 0];
    for (const side of sides) {
      const rx = -Math.sin(car.heading);
      const rz = Math.cos(car.heading);
      const fx = Math.cos(car.heading);
      const fz = Math.sin(car.heading);
      const dist = side === 0 ? -3.2 : CLASSES[car.classId].width * 0.5 + 1.05;
      const px = car.x + rx * dist * (side === 0 ? 0 : side) - fx * (side === 0 ? 3.2 : 0);
      const pz = car.z + rz * dist * (side === 0 ? 0 : side) - fz * (side === 0 ? 3.2 : 0);
      const pushed = pushCircle(px, pz, 0.45, solids);
      const clear = vehicles.every((other) => other.id === car.id || !other.active || Math.hypot(pushed.x - other.x, pushed.z - other.z) > 2);
      if (!pushed.hit || side === 0 || clear) {
        player.x = pushed.x;
        player.z = pushed.z;
        break;
      }
    }
    player.y = car.y;
    player.vx = 0;
    player.vz = 0;
    player.heading = car.heading;
    player.onFoot = true;
    player.vehicleId = null;
  };

  const tryEnter = () => {
    let best: SimVehicle | null = null;
    let bestD = ENTER_RADIUS;
    for (const car of vehicles) {
      if (!car.active || car.occupied || car.kind === "convoy" || car.health < 12) continue;
      if (speedOf(car) > 14) continue;
      const d = Math.hypot(car.x - player.x, car.z - player.z);
      if (d < bestD) {
        best = car;
        bestD = d;
      }
    }
    if (!best) return;
    best.occupied = true;
    player.onFoot = false;
    player.vehicleId = best.id;
    player.airborne = best.airborne;
    if (!stolen.has(best.id)) {
      stolen.add(best.id);
      const police = best.kind === "police" || best.classId === "interceptor";
      commitCrime(police ? "policeTheft" : "theft", best);
      ping("theft");
      toast = police ? "SBA unit commandeered. They will want it back." : `${CLASSES[best.classId].name} is yours.`;
      toastT = 3.2;
    }
  };

  const applySurface = (body: { x: number; z: number; y: number; vy: number; airborne: boolean; rampP: number; vx: number; vz: number }, dt: number, allowLaunch: boolean, jump: boolean) => {
    const surf = sampleSurface(body.x, body.z, city);
    let launch = 0;
    if (allowLaunch && surf.rampId && body.rampP < 0.86 && surf.progress >= 0.86) {
      const ramp = city.ramps.find((item) => item.id === surf.rampId)!;
      const along = body.vx * ramp.dirX + body.vz * ramp.dirZ;
      if (along > 12) launch = along * 0.38 + 2.8;
    }
    if (jump && !body.airborne && launch <= 0) launch = 7.4;
    const grip = surf.grip;
    stepVertical(body, dt, surf.y, launch);
    if (!body.airborne) body.y = surf.y;
    body.rampP = surf.progress;
    return { grip, launch };
  };

  const snapshot: Snapshot = {
    time: 0,
    playing: false,
    sky: sampleSky(timeOfDay),
    player: {
      x: player.x,
      y: 0,
      z: player.z,
      heading: player.heading,
      vx: 0,
      vz: 0,
      speed: 0,
      onFoot: true,
      airborne: false,
      vehicleId: null,
      vehicleName: null,
      walk: 0,
    },
    vehicles: [],
    pedestrians: [],
    wanted: { heat: 0, stars: 0, los: false, hiddenTime: 0, bust: 0, cone: null },
    director: planSquad({
      stars: 0,
      anyLos: false,
      hasLast: false,
      player: { x: player.x, z: player.z, vx: 0, vz: 0, heading: player.heading },
      units: [],
      city,
      cone: null,
    }),
    playstyle: { ...playstyle, dominant: "balanced" },
    mission: null,
    objective: missionObjective(null),
    marker: null,
    cash,
    respect,
    radio,
    toast,
    toastAlpha: 1,
    nitro: 0,
    sfx,
    city,
  };

  const write = (playing: boolean, cone: SearchCone | null, director: DirectorPlan) => {
    const riding = vehicles.find((v) => v.id === player.vehicleId && !player.onFoot) ?? null;
    const px = riding ? riding.x : player.x;
    const pz = riding ? riding.z : player.z;
    const py = riding ? riding.y : player.y;
    const speed = riding ? speedOf(riding) : speedOf(player);
    snapshot.time = worldTime;
    snapshot.playing = playing;
    snapshot.sky = sampleSky(timeOfDay);
    snapshot.player = {
      x: px,
      y: py,
      z: pz,
      heading: riding ? riding.heading : player.heading,
      vx: riding ? riding.vx : player.vx,
      vz: riding ? riding.vz : player.vz,
      speed,
      onFoot: player.onFoot,
      airborne: riding ? riding.airborne : player.airborne,
      vehicleId: player.vehicleId,
      vehicleName: riding ? CLASSES[riding.classId].name : null,
      walk: player.walk,
    };
    snapshot.vehicles = vehicles.map((v) => ({
      id: v.id,
      classId: v.classId,
      x: v.x,
      y: v.y,
      z: v.z,
      heading: v.heading,
      speed: speedOf(v),
      steer: v.steer,
      throttle: v.throttle,
      skid: v.skid,
      nitro: v.nitro,
      siren: v.siren,
      active: v.active,
      occupied: v.occupied,
      kind: v.kind,
      color: v.color,
      accent: v.accent,
      health: v.health,
      headlights: v.active && (snapshot.sky.night > 0.35 || v.occupied),
    }));
    snapshot.pedestrians = pedestrians.map((ped) => ({
      id: ped.id,
      x: ped.x,
      y: 0,
      z: ped.z,
      heading: ped.heading,
      action: ped.action,
      walk: ped.walk,
      color: ped.color,
    }));
    snapshot.wanted = {
      heat: wanted.heat,
      stars: wanted.stars,
      los: losAny,
      hiddenTime: wanted.hiddenTime,
      bust,
      cone,
    };
    snapshot.director = director;
    snapshot.playstyle = { ...playstyle, dominant: dominantStyle(playstyle) };
    snapshot.mission = mission;
    snapshot.objective = missionObjective(mission);
    snapshot.marker = missionMarker(mission, convoy.active ? convoy : null);
    snapshot.cash = cash;
    snapshot.respect = respect;
    snapshot.radio = radio;
    snapshot.toast = toastT > 0 ? toast : "";
    snapshot.toastAlpha = clamp(toastT / 0.8, 0, 1);
    snapshot.nitro = riding ? riding.nitro : 0;
    snapshot.sfx = sfx;
  };

  write(false, null, snapshot.director);

  return {
    city,
    snapshot,
    update(dt, control, mode) {
      const h = clamp(dt, 0, 0.05);
      if (h <= 0) return;
      worldTime += h;
      crashCd = Math.max(0, crashCd - h);
      for (const [key, left] of hitCd) {
        if (left <= h) hitCd.delete(key);
        else hitCd.set(key, left - h);
      }
      if (mode.playing) {
        playTime += h;
        grace = Math.max(0, grace - h);
        if (control.cycleTime) timeOfDay = nextPreset(timeOfDay);
        else timeOfDay = (timeOfDay + h / 170) % 1;
      }

      if (mode.playing && control.enter) {
        if (player.onFoot) tryEnter();
        else exitVehicle();
      }
      const riding = vehicles.find((v) => v.occupied && v.id === player.vehicleId) ?? null;

      if (mode.playing && player.onFoot) {
        stepFoot(player, control.cameraYaw, { forward: control.forward, strafe: control.strafe, sprint: control.sprint }, h);
        bounce(player, 0.45, solids);
        for (const car of vehicles) {
          if (!car.active) continue;
          separatePair(player, car, 0.5 + CLASSES[car.classId].radius * 0.55);
        }
        const surf = applySurface(player, h, false, control.space);
        void surf;
        player.walk += speedOf(player) * h * 1.6;
        if (isWater(player.x, player.z, city)) {
          player.vx *= Math.exp(-2.2 * h);
          player.vz *= Math.exp(-2.2 * h);
          if (player.z > city.waterZ + 20) {
            player.x = 0;
            player.z = city.boulevardZ;
            player.vx = 0;
            player.vz = 0;
            toast = "The bay spits you back onto Solara.";
            toastT = 2.6;
          }
        }
      } else if (mode.playing && riding) {
        const tune = CLASSES[riding.classId];
        const dead = riding.health <= 0;
        const throttle = dead ? 0 : control.forward;
        const steer = dead ? 0 : control.strafe;
        riding.throttle = throttle;
        riding.steer = steer;
        const surfBefore = sampleSurface(riding.x, riding.z, city);
        stepVehicle(
          riding,
          { throttle, steer, handbrake: control.space && !dead, nitro: control.nitro && !dead },
          tune,
          h,
          surfBefore.grip * (riding.classId === "buggy" ? 1.35 : 1),
        );
        const impact = bounce(riding, tune.radius, solids);
        if (impact > 12) riding.health -= (impact - 10) * 3.2;
        const launched = applySurface(riding, h, true, false);
        if (launched.launch > 0 && !styled) {
          styled = true;
          respect += 1;
          toast = "Style +1";
          toastT = 1.4;
        }
        if (!riding.airborne) styled = false;
        player.x = riding.x;
        player.z = riding.z;
        player.y = riding.y + 0.45;
        player.heading = riding.heading;
        player.vx = riding.vx;
        player.vz = riding.vz;
        player.airborne = riding.airborne;
        if (riding.health <= 0) {
          toast = "The chassis folded. You bailed out.";
          toastT = 2.8;
          ping("crash");
          exitVehicle();
          player.vy = 5;
        }
      }

      for (const car of vehicles) {
        if (!car.active || car.occupied) continue;
        if (car.health < 100 && !car.occupied) car.health = Math.min(100, car.health + h * 6);
        if (car.kind !== "civil") continue;
        if (car.route.length === 0) {
          car.throttle = 0;
          car.steer = 0;
          continue;
        }
        const wp = car.route[car.routeIndex % car.route.length];
        if (Math.hypot(wp.x - car.x, wp.z - car.z) < 5) car.routeIndex = (car.routeIndex + 1) % car.route.length;
        let target = car.route[car.routeIndex % car.route.length];
        const at = playerBody();
        const gap = Math.hypot(at.x - car.x, at.z - car.z);
        let cruise = car.cruise;
        if (gap < 12) {
          const awayX = car.x - at.x;
          const awayZ = car.z - at.z;
          const scale = 8 / (Math.hypot(awayX, awayZ) || 1);
          target = { x: target.x + awayX * scale, z: target.z + awayZ * scale };
          cruise = Math.min(cruise, 5);
        }
        const diff = wrapAngle(Math.atan2(target.z - car.z, target.x - car.x) - car.heading);
        car.steer = clamp(diff / 0.5, -1, 1);
        car.throttle = cruise > 1 ? 0.7 : 0;
        const grip = sampleSurface(car.x, car.z, city).grip;
        driveToward(car, CLASSES[car.classId], target.x, target.z, h, {
          maxSpeed: cruise,
          urgency: 0,
          surfaceGrip: grip,
        });
        bounce(car, CLASSES[car.classId].radius, solids);
        car.y = sampleSurface(car.x, car.z, city).y;
      }

      const police = vehicles.filter((v) => v.kind === "police");
      const desired = wanted.stars <= 0 ? 2 : Math.min(5, Math.max(2, wanted.stars));
      let activePolice = police.filter((v) => v.active && !v.occupied);
      if (mode.playing && activePolice.length < desired) {
        const dormant = police.find((v) => !v.active && !v.occupied);
        if (dormant) {
          const at = playerBody();
          const spots = roadSamples(city, 36).filter((p) => {
            const d = Math.hypot(p.x - at.x, p.z - at.z);
            return d > 58 && d < 140 && p.z < 84;
          });
          const spot = spots[Math.floor(rng() * spots.length)] ?? { x: 150, z: -80 };
          dormant.x = spot.x;
          dormant.z = spot.z;
          dormant.vx = 0;
          dormant.vz = 0;
          dormant.y = 0;
          dormant.heading = Math.atan2(at.z - spot.z, at.x - spot.x);
          dormant.active = true;
          dormant.health = 100;
        }
      }
      for (const unit of police) {
        if (unit.occupied) continue;
        const index = police.indexOf(unit);
        if (unit.active && index >= desired && wanted.stars === 0) unit.active = false;
        if (!unit.active) continue;
      }

      const at = playerBody();
      const seenUnits = police
        .filter((unit) => unit.active && !unit.occupied)
        .map((unit) => ({
          id: unit.id,
          x: unit.x,
          z: unit.z,
          heading: unit.heading,
          sees: unitSees(unit, at, city),
        }));
      losAny = seenUnits.some((unit) => unit.sees);
      const speeding = !player.onFoot && speedOf(at) > 32 && losAny;
      let cone: SearchCone | null = null;
      if (mode.playing) {
        cone = tickWanted(wanted, h, { x: at.x, z: at.z, vx: at.vx, vz: at.vz, los: losAny, speeding });
        bust = tickBust(bust, h, wanted.stars, losAny);
        if (bust >= 1) {
          cash = Math.floor(cash * 0.85);
          if (!player.onFoot) exitVehicle();
          const park = city.landmarks.find((mark) => mark.id === "park")!;
          player.x = park.x;
          player.z = park.z;
          player.y = 0;
          player.vx = 0;
          player.vz = 0;
          player.vy = 0;
          wanted = createWanted();
          bust = 0;
          grace = 4.5;
          toast = "SBA booked you. Vesper posted bail.";
          toastT = 3.4;
          ping("fail");
          losAny = false;
          cone = null;
        }
      }

      const plan = planSquad({
        stars: mode.playing ? wanted.stars : 0,
        anyLos: mode.playing && losAny,
        hasLast: wanted.hasLast,
        player: { x: at.x, z: at.z, vx: at.vx, vz: at.vz, heading: player.onFoot ? player.heading : (riding?.heading ?? player.heading) },
        units: seenUnits,
        city,
        cone,
      });
      for (const order of plan.orders) {
        const unit = police.find((v) => v.id === order.id);
        if (!unit || !unit.active || unit.occupied) continue;
        unit.role = order.role;
        unit.siren = mode.playing && wanted.stars > 0;
        const hop = nextWaypoint(unit, { x: order.targetX, z: order.targetZ }, city);
        const diff = wrapAngle(Math.atan2(hop.z - unit.z, hop.x - unit.x) - unit.heading);
        unit.steer = clamp(diff / 0.5, -1, 1);
        unit.throttle = 1;
        const urgency = order.role === "pursue" && wanted.stars >= 4 ? 0.9 : order.role === "roadblock" ? 0.7 : 0.2;
        const cap = wanted.stars <= 0 ? 15 : 22 + wanted.stars * 4.4;
        driveToward(unit, CLASSES.interceptor, hop.x, hop.z, h, { maxSpeed: cap, urgency, surfaceGrip: 1 });
        bounce(unit, CLASSES.interceptor.radius, solids);
        unit.y = sampleSurface(unit.x, unit.z, city).y;
      }
      for (const unit of police) {
        if (!unit.active || unit.occupied) unit.siren = false;
      }

      if (convoy.active && !convoy.occupied) {
        const wp = convoy.route[convoy.routeIndex % convoy.route.length];
        if (Math.hypot(wp.x - convoy.x, wp.z - convoy.z) < 6) convoy.routeIndex = (convoy.routeIndex + 1) % convoy.route.length;
        const target = convoy.route[convoy.routeIndex % convoy.route.length];
        driveToward(convoy, CLASSES.hauler, target.x, target.z, h, { maxSpeed: 13, urgency: 0 });
        bounce(convoy, CLASSES.hauler.radius, solids);
        convoy.y = sampleSurface(convoy.x, convoy.z, city).y;
      }

      for (let i = 0; i < vehicles.length; i += 1) {
        for (let j = i + 1; j < vehicles.length; j += 1) {
          const a = vehicles[i];
          const b = vehicles[j];
          if (!a.active || !b.active) continue;
          const minDist = CLASSES[a.classId].radius + CLASSES[b.classId].radius;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          if (dx * dx + dz * dz > minDist * minDist) continue;
          const sep = separatePair(a, b, minDist);
          if (!sep.hit) continue;
          const rel = (b.vx - a.vx) * sep.nx + (b.vz - a.vz) * sep.nz;
          const impact = Math.max(0, -rel);
          if (impact > 2) {
            a.vx += sep.nx * impact * 0.35;
            a.vz += sep.nz * impact * 0.35;
            b.vx -= sep.nx * impact * 0.35;
            b.vz -= sep.nz * impact * 0.35;
          }
          if (mode.playing && impact > 8) {
            const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
            if (!hitCd.has(key)) {
              hitCd.set(key, 1.4);
              if (a.occupied || b.occupied) {
                commitCrime("collision", a.occupied ? a : b);
                a.health -= impact * 0.8;
                b.health -= impact * 0.8;
                if (crashCd <= 0) {
                  ping("crash");
                  crashCd = 0.45;
                }
              }
            }
          }
        }
      }

      const riderNow = vehicles.find((v) => v.occupied && v.id === player.vehicleId);
      const actor = riderNow ?? player;
      if (mode.playing && !player.onFoot && riderNow && speedOf(riderNow) > 7) {
        for (const ped of pedestrians) {
          if (ped.downFor > 0) continue;
          const d = Math.hypot(ped.x - riderNow.x, ped.z - riderNow.z);
          if (d < CLASSES[riderNow.classId].radius + 0.7) {
            const key = `ped|${ped.id}`;
            if (!hitCd.has(key)) {
              hitCd.set(key, 2);
              ped.downFor = 3.5;
              ped.action = "down";
              const away = Math.hypot(ped.x - riderNow.x, ped.z - riderNow.z) || 1;
              ped.x += ((ped.x - riderNow.x) / away) * 1.4;
              ped.z += ((ped.z - riderNow.z) / away) * 1.4;
              commitCrime("ped", riderNow);
              toast = "Someone didn't make the sidewalk.";
              toastT = 2.2;
            }
          }
        }
      }

      let sirenDist = 999;
      for (const unit of police) {
        if (!unit.active || !unit.siren) continue;
        sirenDist = Math.min(sirenDist, Math.hypot(unit.x - actor.x, unit.z - actor.z));
      }
      for (const ped of pedestrians) {
        if (ped.downFor > 0) {
          ped.downFor -= h;
          ped.action = "down";
          if (ped.downFor <= 0) ped.action = "idle";
          continue;
        }
        ped.timer -= h;
        let vehicleDist = 999;
        let vehicleSpeed = 0;
        const threat = riderNow ?? null;
        if (threat) {
          vehicleDist = Math.hypot(threat.x - ped.x, threat.z - ped.z);
          vehicleSpeed = speedOf(threat);
        }
        if (ped.timer <= 0) {
          const choice = choosePedAction({ vehicleDist, vehicleSpeed, sirenDist, down: false });
          ped.action = choice.action;
          ped.timer = 0.4;
        }
        let tx = ped.x;
        let tz = ped.z;
        let pace = 1.45;
        if (ped.action === "flee" && threat) {
          const d = Math.hypot(ped.x - threat.x, ped.z - threat.z) || 1;
          tx = ped.x + ((ped.x - threat.x) / d) * 6;
          tz = ped.z + ((ped.z - threat.z) / d) * 6;
          pace = 4.6;
        } else if (ped.action === "scatter") {
          const cop = police.find((unit) => unit.siren && unit.active);
          if (cop) {
            const d = Math.hypot(ped.x - cop.x, ped.z - cop.z) || 1;
            tx = ped.x + ((ped.x - cop.x) / d) * 5;
            tz = ped.z + ((ped.z - cop.z) / d) * 5;
            pace = 3.4;
          }
        } else if (ped.action === "stroll" && ped.route.length) {
          const wp = ped.route[ped.index % ped.route.length];
          if (Math.hypot(wp.x - ped.x, wp.z - ped.z) < 1.4) ped.index = (ped.index + 1) % ped.route.length;
          const next = ped.route[ped.index % ped.route.length];
          tx = next.x;
          tz = next.z;
        }
        const dx = tx - ped.x;
        const dz = tz - ped.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          ped.heading = Math.atan2(dz, dx);
          ped.x += (dx / d) * pace * h;
          ped.z += (dz / d) * pace * h;
          ped.walk += pace * h;
        }
      }

      if (isWater(actor.x, actor.z, city) && mode.playing) {
        actor.vx *= Math.exp(-2.4 * h);
        actor.vz *= Math.exp(-2.4 * h);
        if (actor.z > city.waterZ + 22) {
          if (riderNow) {
            riderNow.x = 10;
            riderNow.z = city.boulevardZ;
            riderNow.vx = 0;
            riderNow.vz = 0;
            riderNow.health -= 12;
          } else {
            player.x = 0;
            player.z = city.boulevardZ;
          }
          toast = "The tide shoves you back to the boulevard.";
          toastT = 2.6;
        }
      }

      if (mode.playing) {
        const moveSpeed = speedOf(actor);
        playstyle = observePlaystyle(playstyle, {
          speed: moveSpeed,
          stars: wanted.stars,
          onFoot: player.onFoot,
          airborne: actor === player ? player.airborne : (riderNow?.airborne ?? false),
          dt: h,
        });
        if (!mission && playTime > 6) {
          mission = generateMission({ profile: playstyle, rng, player: { x: at.x, z: at.z }, city });
          toast = `${mission.title} — press G`;
          toastT = 4;
        }
        if (control.acceptMission && (!mission || mission.status === "success" || mission.status === "failed")) {
          mission = generateMission({ profile: playstyle, rng, player: { x: at.x, z: at.z }, city });
        }
        convoy.active = Boolean(mission && mission.kind === "convoy" && mission.status === "active");
        if (mission) {
          const ev = tickMission(
            mission,
            h,
            {
              x: actor.x,
              z: actor.z,
              y: actor === player ? player.y : (riderNow?.y ?? player.y),
              inVehicle: !player.onFoot,
              airborne: actor === player ? player.airborne : (riderNow?.airborne ?? false),
              vy: actor === player ? player.vy : (riderNow?.vy ?? 0),
              stars: wanted.stars,
              convoyX: convoy.x,
              convoyZ: convoy.z,
            },
            control.acceptMission,
          );
          mission = ev.mission;
          if (ev.event === "accept") {
            toast = mission.title;
            toastT = 3;
          } else if (ev.event === "success") {
            cash += ev.cash;
            respect += ev.respect;
            toast = `+$${ev.cash}  +${ev.respect} respect`;
            toastT = 3.4;
            ping("chime");
          } else if (ev.event === "fail") {
            toast = ev.line ?? "Contract burned.";
            toastT = 3;
            ping("fail");
          }
          if ((mission.status === "success" || mission.status === "failed") && mission.finishedFor > 6) mission = null;
        }
      } else {
        convoy.active = false;
      }

      radioT += h;
      if (radioT > 11) {
        radioT = 0;
        radioIndex += 1;
        const skyNow = sampleSky(timeOfDay);
        radio = djLine({
          stars: mode.playing ? wanted.stars : 0,
          speed: speedOf(actor),
          night: skyNow.night,
          golden: skyNow.golden,
          mission: mission && mission.status === "active" ? mission.title : null,
          index: radioIndex,
        });
      }
      toastT -= h;

      for (const car of vehicles) {
        if (car.x < -206 || car.x > 206) car.vx *= -0.4;
        if (car.z < -185 || car.z > 210) car.vz *= -0.4;
        car.x = clamp(car.x, -206, 206);
        car.z = clamp(car.z, -185, 210);
      }

      write(mode.playing, cone, plan);
    },
  };
}

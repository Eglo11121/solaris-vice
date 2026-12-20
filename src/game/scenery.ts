import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PMREMGenerator,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { WORLD } from '../sim/bounds';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { metroStations, sampleTrack, trackLength } from '../sim/metro';
import { STUNT_COURSES, StuntCourse } from '../sim/stunts';
import { TimeOfDay } from '../sim/time';
import { elevatorPads } from '../sim/traversal';
import {
  AVENUE_X,
  BOARDWALK_Z,
  CITY,
  COASTAL_Z,
  OCEAN_Z,
  PIER,
  ROAD_HALF,
  STREET_Z,
  generateBuildings,
  lampPosts,
  palmSpots,
} from '../sim/world';
import {
  asphaltTexture,
  billboardTexture,
  concreteTexture,
  crosswalkTexture,
  facadeTextures,
  haloTexture,
  leafTexture,
  sandTexture,
  woodTexture,
} from './textures';

const ROAD_W = ROAD_HALF * 2;

export interface Scenery {
  sun: DirectionalLight;
  hemi: HemisphereLight;
  fill: DirectionalLight;
  sky: Mesh;
  trainCars: Group[];
  palmCrowns: Object3D[];
  waterMat: ShaderMaterial;
  skyMat: ShaderMaterial;
  starPoints: Points;
  applyTime: (tod: TimeOfDay) => void;
  envFor: (renderer: WebGLRenderer, tod: TimeOfDay) => Texture;
}

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_Position.z = gl_Position.w;
  }
`;

const SKY_FRAG = `
  varying vec3 vDir;
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uNight;
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = mix(uBottom, uHorizon, smoothstep(-0.15, 0.16, h));
    col = mix(col, uTop, smoothstep(0.02, 0.75, h));
    float sunDot = clamp(dot(dir, normalize(uSunDir)), 0.0, 1.0);
    col += uSunColor * pow(sunDot, 7.0) * (0.55 + uNight * 0.15);
    col += uSunColor * pow(sunDot, 480.0) * 2.4;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const WATER_VERT = `
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    float w1 = sin(p.x * 0.045 + uTime * 1.15) * 0.32;
    float w2 = cos(p.y * 0.06 - uTime * 0.9) * 0.22;
    p.z += w1 + w2;
    vec3 n = normalize(vec3(-cos(p.x * 0.045 + uTime * 1.15) * 0.014, -sin(p.y * 0.06 - uTime * 0.9) * 0.013, 1.0));
    vec4 world = modelMatrix * vec4(p, 1.0);
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * n);
    #include <fog_vertex>
  }
`;

const WATER_FRAG = `
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uNight;
  uniform float uTime;
  uniform float uShore;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  #include <fog_pars_fragment>
  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vNormalW);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    float depth = clamp((vWorld.z - uShore) / 110.0, 0.0, 1.0);
    vec3 col = mix(uShallow, uDeep, depth);
    vec3 H = normalize(normalize(uSunDir) + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), mix(40.0, 140.0, 1.0 - uNight * 0.25));
    col += uSunColor * spec * 1.6;
    float city = clamp(1.0 - (vWorld.z - uShore) / 150.0, 0.0, 1.0);
    float band = 0.5 + 0.5 * sin(vWorld.x * 0.12 + uTime * 0.7);
    vec3 neon = mix(vec3(1.0, 0.18, 0.62), vec3(0.15, 0.9, 1.0), band);
    col += neon * fres * city * (0.12 + uNight * 1.05);
    col += vec3(0.8, 0.92, 1.0) * fres * 0.22;
    float foam = smoothstep(14.0, 0.0, abs(vWorld.z - uShore)) * (0.45 + 0.55 * sin(vWorld.x * 0.35 + uTime * 2.0));
    col = mix(col, vec3(0.9, 0.96, 1.0), clamp(foam, 0.0, 0.45) * 0.4);
    gl_FragColor = vec4(col, 0.9);
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function merged(parts: BufferGeometry[]): BufferGeometry | null {
  const live = parts.filter((g) => g.getAttribute('position'));
  if (!live.length) return null;
  return mergeGeometries(live, false);
}

export function createScenery(scene: Scene): Scenery {
  scene.fog = new FogExp2('#3a1844', 0.0026);
  const hemi = new HemisphereLight('#ff8ec8', '#2a1438', 0.48);
  scene.add(hemi);
  const sun = new DirectionalLight('#ffb07a', 3.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 180;
  sun.shadow.camera.left = -48;
  sun.shadow.camera.right = 48;
  sun.shadow.camera.top = 48;
  sun.shadow.camera.bottom = -48;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const fill = new DirectionalLight('#8fd0ff', 0.35);
  fill.position.set(40, 30, 20);
  scene.add(fill);

  const skyMat = new ShaderMaterial({
    uniforms: {
      uTop: { value: new Color('#1b0638') },
      uHorizon: { value: new Color('#ff4d8d') },
      uBottom: { value: new Color('#ffb15a') },
      uSunDir: { value: new Vector3(-0.92, 0.3, 0.12).normalize() },
      uSunColor: { value: new Color('#ffb07a') },
      uNight: { value: 0.35 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new Mesh(new SphereGeometry(900, 28, 18), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  scene.add(sky);

  const waterMat = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new Color('#ff7a9c') },
      uDeep: { value: new Color('#1a3d78') },
      uSunColor: { value: new Color('#ffe1b0') },
      uSunDir: { value: new Vector3(-0.92, 0.3, 0.12).normalize() },
      uNight: { value: 0.35 },
      uShore: { value: OCEAN_Z - 6 },
      fogColor: { value: new Color('#3a1844') },
      fogDensity: { value: 0.0042 },
      fogNear: { value: 1 },
      fogFar: { value: 2000 },
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const water = new Mesh(new PlaneGeometry(980, 420, 56, 36), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.08, OCEAN_Z + 206);
  water.renderOrder = 1;
  scene.add(water);

  const ground = new Mesh(
    new PlaneGeometry(CITY.maxX - CITY.minX + 80, 420),
    new MeshStandardMaterial({ color: 0x14120f, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.22, 10);
  ground.receiveShadow = true;
  scene.add(ground);

  addWorldDome(scene);

  const sand = new Mesh(
    new PlaneGeometry(AVENUE_X[AVENUE_X.length - 1] - AVENUE_X[0] + 40, 28),
    new MeshStandardMaterial({ map: sandTexture(), roughness: 0.95, metalness: 0 }),
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, 0.02, (COASTAL_Z + OCEAN_Z) / 2 + 10);
  sand.receiveShadow = true;
  scene.add(sand);

  const board = new Mesh(
    new PlaneGeometry(AVENUE_X[AVENUE_X.length - 1] - AVENUE_X[0] + 30, 8),
    new MeshStandardMaterial({ map: woodTexture(), roughness: 0.72, metalness: 0.05 }),
  );
  board.rotation.x = -Math.PI / 2;
  board.position.set(0, 0.16, BOARDWALK_Z);
  board.receiveShadow = true;
  scene.add(board);

  buildRoads(scene);
  buildBlocks(scene);
  buildPier(scene);
  buildPalms(scene);
  const palms = scene.userData.palms as Object3D[];
  buildLamps(scene);
  const trainCars = buildMetro(scene);
  buildCourses(scene);
  buildPads(scene);

  const starGeo = new BufferGeometry();
  const starPos: number[] = [];
  for (let i = 0; i < 180; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.15 + Math.random() * 0.7;
    const r = 700;
    starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute('position', new Float32BufferAttribute(starPos, 3));
  const starPoints = new Points(
    starGeo,
    new PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  const envCache = new Map<string, Texture>();

  return {
    sun,
    hemi,
    fill,
    sky,
    trainCars,
    palmCrowns: palms,
    waterMat,
    skyMat,
    starPoints,
    applyTime(tod) {
      scene.fog = new FogExp2(tod.fog, tod.fogDensity);
      skyMat.uniforms.uTop.value.set(tod.skyTop);
      skyMat.uniforms.uHorizon.value.set(tod.skyHorizon);
      skyMat.uniforms.uBottom.value.set(tod.skyBottom);
      skyMat.uniforms.uSunColor.value.set(tod.sunColor);
      skyMat.uniforms.uSunDir.value.set(tod.sunDir.x, tod.sunDir.y, tod.sunDir.z).normalize();
      skyMat.uniforms.uNight.value = tod.night;
      waterMat.uniforms.uShallow.value.set(tod.waterShallow);
      waterMat.uniforms.uDeep.value.set(tod.waterDeep);
      waterMat.uniforms.uSunColor.value.set(tod.waterSun);
      waterMat.uniforms.uSunDir.value.copy(skyMat.uniforms.uSunDir.value);
      waterMat.uniforms.uNight.value = tod.night;
      sun.color.set(tod.sunColor);
      sun.intensity = tod.sunIntensity;
      hemi.color.set(tod.hemiSky);
      hemi.groundColor.set(tod.hemiGround);
      hemi.intensity = tod.hemiIntensity;
      const roads = scene.userData.roads as MeshStandardMaterial[];
      for (const mat of roads) {
        mat.roughness = 0.74 - tod.wetness * 0.66;
        mat.metalness = 0.04 + tod.wetness * 0.58;
        mat.envMapIntensity = 0.25 + tod.wetness * 1.25;
      }
      const facades = scene.userData.facades as MeshStandardMaterial[];
      for (const mat of facades) mat.emissiveIntensity = tod.neon;
      const lamps = scene.userData.lamps as MeshStandardMaterial[];
      for (const mat of lamps) mat.emissiveIntensity = 0.4 + tod.neon * 1.4;
      (starPoints.material as PointsMaterial).opacity = tod.night > 0.6 ? 0.9 : tod.night * 0.3;
    },
    envFor(renderer, tod) {
      const hit = envCache.get(tod.id);
      if (hit) return hit;
      const baked = bakeEnvironment(renderer, tod);
      envCache.set(tod.id, baked);
      scene.environment = baked;
      scene.environmentIntensity = 0.85 + tod.night * 0.45;
      return baked;
    },
  };
}

function bakeEnvironment(renderer: WebGLRenderer, tod: TimeOfDay): Texture {
  const env = new Scene();
  const geo = new SphereGeometry(30, 24, 16);
  const colors: number[] = [];
  const pos = geo.attributes.position;
  const top = new Color(tod.skyTop);
  const horizon = new Color(tod.skyHorizon);
  const bottom = new Color(tod.skyBottom);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 30;
    const col = bottom.clone().lerp(horizon, Math.min(1, Math.max(0, (y + 0.2) / 0.5)));
    if (y > 0.1) col.lerp(top, Math.min(1, (y - 0.1) / 0.7));
    colors.push(col.r, col.g, col.b);
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  env.add(new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })));
  const panels: [string, number, number, number][] = [
    ['#ff2f86', -18, 4, -8],
    ['#39fff2', 16, 5, -12],
    ['#ffc857', 0, 6, 18],
    ['#7a5cff', -10, 3, 14],
  ];
  for (const [hex, x, y, z] of panels) {
    const mat = new MeshStandardMaterial({ color: 0x000000, emissive: new Color(hex), emissiveIntensity: 8, toneMapped: false });
    const panel = new Mesh(new PlaneGeometry(8, 3.5), mat);
    panel.position.set(x, y, z);
    panel.lookAt(0, 2, 0);
    env.add(panel);
  }
  const sunMat = new MeshStandardMaterial({ color: 0x000000, emissive: new Color(tod.sunColor), emissiveIntensity: 12, toneMapped: false });
  const sunDisc = new Mesh(new PlaneGeometry(6, 6), sunMat);
  sunDisc.position.set(tod.sunDir.x * 22, tod.sunDir.y * 22, tod.sunDir.z * 22);
  sunDisc.lookAt(0, 0, 0);
  env.add(sunDisc);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.04, 0.1, 80);
  pmrem.dispose();
  env.traverse((obj) => {
    const mesh = obj as Mesh;
    mesh.geometry?.dispose();
    const mat = mesh.material as MeshStandardMaterial | undefined;
    mat?.dispose?.();
  });
  return target.texture;
}

function buildRoads(scene: Scene): void {
  const asphalt = asphaltTexture();
  const cross = crosswalkTexture();
  const concrete = concreteTexture();
  asphalt.anisotropy = 8;
  const roadMat = new MeshStandardMaterial({
    map: asphalt,
    roughness: 0.58,
    metalness: 0.06,
    envMapIntensity: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    depthWrite: true,
    depthTest: true,
    transparent: false,
    side: DoubleSide,
  });
  const crossMat = new MeshStandardMaterial({
    map: cross,
    roughness: 0.58,
    metalness: 0.06,
    envMapIntensity: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    depthWrite: true,
    transparent: false,
    side: DoubleSide,
  });
  const walkMat = new MeshStandardMaterial({ map: concrete, roughness: 0.9, metalness: 0.02, side: DoubleSide });
  const parts: BufferGeometry[] = [];
  const walks: BufferGeometry[] = [];
  const cutsZ = [...STREET_Z, COASTAL_Z];
  const cutsX = [...AVENUE_X];
  for (const x of AVENUE_X) {
    for (let i = 0; i < cutsZ.length - 1; i++) {
      const z0 = cutsZ[i] + ROAD_HALF;
      const z1 = cutsZ[i + 1] - ROAD_HALF;
      if (z1 - z0 < 2) continue;
      pushRibbon(parts, ROAD_W, z1 - z0, x, 0.09, (z0 + z1) / 2, 'z');
      pushRibbon(walks, 3.2, z1 - z0, x + ROAD_HALF + 1.7, 0.15, (z0 + z1) / 2, 'z');
      pushRibbon(walks, 3.2, z1 - z0, x - ROAD_HALF - 1.7, 0.15, (z0 + z1) / 2, 'z');
    }
  }
  for (const z of cutsZ) {
    for (let i = 0; i < cutsX.length - 1; i++) {
      const x0 = cutsX[i] + ROAD_HALF;
      const x1 = cutsX[i + 1] - ROAD_HALF;
      if (x1 - x0 < 2) continue;
      pushRibbon(parts, x1 - x0, ROAD_W, (x0 + x1) / 2, 0.09, z, 'x');
      pushRibbon(walks, x1 - x0, 3.2, (x0 + x1) / 2, 0.15, z + ROAD_HALF + 1.7, 'x');
      if (z !== COASTAL_Z) pushRibbon(walks, x1 - x0, 3.2, (x0 + x1) / 2, 0.15, z - ROAD_HALF - 1.7, 'x');
    }
  }
  const crosses: BufferGeometry[] = [];
  for (const x of AVENUE_X) {
    for (const z of cutsZ) {
      const geo = new PlaneGeometry(ROAD_W, ROAD_W);
      geo.rotateX(-Math.PI / 2);
      geo.translate(x, 0.115, z);
      crosses.push(geo);
    }
  }
  const roadGeo = merged(parts);
  const crossGeo = merged(crosses);
  const walkGeo = merged(walks);
  if (roadGeo) {
    roadGeo.computeBoundingSphere();
    roadGeo.computeBoundingBox();
    const mesh = new Mesh(roadGeo, roadMat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = 0;
    scene.add(mesh);
  }
  if (crossGeo) {
    crossGeo.computeBoundingSphere();
    const mesh = new Mesh(crossGeo, crossMat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  if (walkGeo) {
    walkGeo.computeBoundingSphere();
    const walkMesh = new Mesh(walkGeo, walkMat);
    walkMesh.frustumCulled = false;
    scene.add(walkMesh);
  }
  const edge = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21f0ff, emissiveIntensity: 2.2, roughness: 0.3 });
  const edge2 = new MeshStandardMaterial({ color: 0xff3d8a, emissive: 0xff2f86, emissiveIntensity: 2.2, roughness: 0.3 });
  const north = new Mesh(new PlaneGeometry(AVENUE_X[AVENUE_X.length - 1] - AVENUE_X[0], 0.35), edge);
  north.rotation.x = -Math.PI / 2;
  north.position.set(0, 0.13, COASTAL_Z + ROAD_HALF - 0.3);
  const south = new Mesh(new PlaneGeometry(AVENUE_X[AVENUE_X.length - 1] - AVENUE_X[0], 0.35), edge2);
  south.rotation.x = -Math.PI / 2;
  south.position.set(0, 0.13, COASTAL_Z - ROAD_HALF + 0.3);
  scene.add(north, south);
  scene.userData.roads = [roadMat, crossMat];
}

function pushRibbon(parts: BufferGeometry[], sizeA: number, sizeB: number, x: number, y: number, z: number, along: 'x' | 'z'): void {
  const geo = along === 'z' ? new PlaneGeometry(sizeA, sizeB) : new PlaneGeometry(sizeA, sizeB);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.attributes.uv;
  const repeat = (along === 'z' ? sizeB : sizeA) / 12;
  for (let i = 0; i < uv.count; i++) {
    if (along === 'z') uv.setY(i, uv.getY(i) * repeat);
    else uv.setXY(i, uv.getY(i), uv.getX(i) * repeat);
  }
  geo.translate(x, y, z);
  parts.push(geo);
}

function buildBlocks(scene: Scene): void {
  const materials = new Map<string, MeshStandardMaterial>();
  const facades: MeshStandardMaterial[] = [];
  const roofMat = new MeshStandardMaterial({ color: 0x14141c, roughness: 0.85, metalness: 0.15 });
  const accents = ['#ff4f9a', '#39fff2', '#f0c15a', '#b388ff', '#ff6a3d'];
  let accent = 0;
  for (const style of ['deco', 'tower', 'plaza'] as const) {
    const maps = facadeTextures(style);
    const mat = new MeshStandardMaterial({
      map: maps.albedo,
      emissiveMap: maps.emissive,
      emissive: 0xffffff,
      emissiveIntensity: 1.3,
      roughness: 0.55,
      metalness: 0.22,
      envMapIntensity: 0.4,
    });
    mat.map!.wrapS = RepeatWrapping;
    mat.map!.wrapT = RepeatWrapping;
    mat.emissiveMap!.wrapS = RepeatWrapping;
    mat.emissiveMap!.wrapT = RepeatWrapping;
    materials.set(style, mat);
    facades.push(mat);
  }
  for (const b of generateBuildings()) {
    const mat = materials.get(b.style) ?? facades[0];
    const geo = new BoxGeometry(b.w, b.h, b.d);
    const uv = geo.attributes.uv;
    const sx = Math.max(1, b.w / 7);
    const sy = Math.max(1, b.h / 6);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
    const mesh = new Mesh(geo, mat);
    mesh.position.set(b.x, b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    const roof = new Mesh(new BoxGeometry(b.w * 0.94, 1.1, b.d * 0.94), roofMat);
    roof.position.set(b.x, b.h + 0.4, b.z);
    roof.castShadow = true;
    scene.add(roof);
    if (b.billboard) {
      const color = accents[accent++ % accents.length];
      const board = new Mesh(new PlaneGeometry(Math.min(b.w * 0.9, 16), 3.2), new MeshStandardMaterial({
        map: billboardTexture(b.billboard, color),
        emissiveMap: billboardTexture(b.billboard, color),
        emissive: 0xffffff,
        emissiveIntensity: 1.8,
        roughness: 0.4,
      }));
      board.position.set(b.x, b.h + 4.2, b.z + b.d / 2 + 0.3);
      scene.add(board);
      const finMat = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.4, roughness: 0.3 });
      const finL = new Mesh(new BoxGeometry(0.25, b.h * 0.55, 0.4), finMat);
      finL.position.set(b.x - b.w / 2, b.h * 0.72, b.z + b.d / 2);
      const finR = finL.clone();
      finR.position.x = b.x + b.w / 2;
      scene.add(finL, finR);
      facades.push(board.material as MeshStandardMaterial, finMat);
    }
  }
  scene.userData.facades = facades;
}

function buildPier(scene: Scene): void {
  const wood = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.7, metalness: 0.08 });
  const deckLen = PIER.z1 - PIER.z0;
  const deck = new Mesh(new BoxGeometry(PIER.halfW * 2, 0.35, deckLen), wood);
  deck.position.set(PIER.x, PIER.deckY, (PIER.z0 + PIER.z1) / 2);
  deck.receiveShadow = true;
  deck.castShadow = true;
  scene.add(deck);
  const pilingMat = new MeshStandardMaterial({ color: 0x6a5340, roughness: 0.9 });
  for (let z = PIER.z0 + 4; z < PIER.z1; z += 12) {
    for (const x of [-PIER.halfW + 1, PIER.halfW - 1]) {
      const p = new Mesh(new CylinderGeometry(0.28, 0.35, PIER.deckY + 1.2, 6), pilingMat);
      p.position.set(x, (PIER.deckY - 1.2) / 2, z);
      scene.add(p);
    }
  }
  const metal = new MeshStandardMaterial({ color: 0x1a1c24, metalness: 0.7, roughness: 0.35 });
  const archMat = new MeshStandardMaterial({ color: 0xff4f9a, emissive: 0xff2f86, emissiveIntensity: 3.2, roughness: 0.25 });
  const gold = new MeshStandardMaterial({ color: 0xf0c15a, emissive: 0xffc857, emissiveIntensity: 2.4, roughness: 0.3 });
  for (const x of [-6.2, 6.2]) {
    const pillar = new Mesh(new BoxGeometry(0.8, 11, 0.8), metal);
    pillar.position.set(x, 5.5, PIER.z0 + 2);
    pillar.castShadow = true;
    scene.add(pillar);
  }
  const arch = new Mesh(new TorusGeometry(6.4, 0.28, 10, 28, Math.PI), archMat);
  arch.position.set(0, 11, PIER.z0 + 2);
  arch.rotation.y = Math.PI;
  const arch2 = new Mesh(new TorusGeometry(5.5, 0.12, 8, 24, Math.PI), gold);
  arch2.position.copy(arch.position);
  arch2.rotation.y = Math.PI;
  scene.add(arch, arch2);
  const sign = new Mesh(
    new PlaneGeometry(8, 1.6),
    new MeshStandardMaterial({
      map: billboardTexture('SOLARIS', '#ffd36a'),
      emissiveMap: billboardTexture('SOLARIS', '#ffd36a'),
      emissive: 0xffffff,
      emissiveIntensity: 2,
    }),
  );
  sign.position.set(0, 12.6, PIER.z0 + 2.2);
  scene.add(sign);
  const bulb = new MeshStandardMaterial({ color: 0xfff1c9, emissive: 0xffe1a8, emissiveIntensity: 3 });
  for (let i = 0; i < 18; i++) {
    const z = PIER.z0 + 6 + i * ((deckLen - 10) / 18);
    for (const x of [-PIER.halfW + 0.4, PIER.halfW - 0.4]) {
      const lamp = new Mesh(new SphereGeometry(0.12, 8, 8), bulb);
      lamp.position.set(x, PIER.deckY + 1.3, z);
      scene.add(lamp);
    }
  }
  const beacon = new Mesh(new SphereGeometry(0.45, 12, 12), new MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe7a2, emissiveIntensity: 4 }));
  beacon.position.set(0, PIER.deckY + 2.2, PIER.z1 - 2);
  scene.add(beacon);
}

function buildPalms(scene: Scene): void {
  const crowns: Object3D[] = [];
  const trunkMat = new MeshStandardMaterial({ color: 0x6b4428, roughness: 0.9 });
  const leafMat = new MeshStandardMaterial({
    map: leafTexture(),
    alphaTest: 0.35,
    transparent: true,
    side: DoubleSide,
    roughness: 0.7,
  });
  for (const spot of palmSpots()) {
    const trunk = new Mesh(new CylinderGeometry(0.16, 0.26, 4.2, 6), trunkMat);
    trunk.position.set(spot.x, 2.1, spot.z);
    trunk.castShadow = true;
    const crown = new Group();
    for (let i = 0; i < 6; i++) {
      const leaf = new Mesh(new PlaneGeometry(2.4, 0.7), leafMat);
      leaf.position.set(Math.cos((i / 6) * Math.PI * 2) * 0.8, 0.1, Math.sin((i / 6) * Math.PI * 2) * 0.8);
      leaf.rotation.y = (i / 6) * Math.PI * 2;
      leaf.rotation.z = 0.5;
      crown.add(leaf);
    }
    crown.position.set(spot.x, 4.3, spot.z);
    crown.userData.seed = spot.x * 0.1 + spot.z;
    scene.add(trunk, crown);
    crowns.push(crown);
  }
  scene.userData.palms = crowns;
}

function buildLamps(scene: Scene): void {
  const poleMat = new MeshStandardMaterial({ color: 0x2a2e38, metalness: 0.7, roughness: 0.35 });
  const bulbMat = new MeshStandardMaterial({ color: 0xfff2d2, emissive: 0xffe2a8, emissiveIntensity: 2.6 });
  const poles: BufferGeometry[] = [];
  const bulbs: BufferGeometry[] = [];
  const halo = haloTexture();
  const posts = lampPosts();
  for (const post of posts) {
    const pole = new CylinderGeometry(0.08, 0.1, 5.2, 5);
    pole.translate(post.x, 2.6, post.z);
    poles.push(pole);
    const bulb = new SphereGeometry(0.18, 8, 8);
    bulb.translate(post.x, 5.3, post.z);
    bulbs.push(bulb);
    const sprite = new Sprite(new SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.8 }));
    sprite.position.set(post.x, 5.35, post.z);
    sprite.scale.set(3.4, 3.4, 1);
    scene.add(sprite);
  }
  const poleGeo = merged(poles);
  const bulbGeo = merged(bulbs);
  if (poleGeo) scene.add(new Mesh(poleGeo, poleMat));
  if (bulbGeo) {
    const mesh = new Mesh(bulbGeo, bulbMat);
    scene.add(mesh);
  }
  scene.userData.lamps = [bulbMat];
}

function buildMetro(scene: Scene): Group[] {
  const length = trackLength();
  const verts: number[] = [];
  const indices: number[] = [];
  const step = 8;
  const samples: { x: number; y: number; z: number; heading: number }[] = [];
  for (let d = 0; d <= length; d += step) samples.push(sampleTrack(d));
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const rightX = Math.cos(a.heading);
    const rightZ = -Math.sin(a.heading);
    const base = verts.length / 3;
    for (const side of [-1.3, 1.3]) {
      verts.push(a.x + rightX * side, a.y, a.z + rightZ * side);
    }
    if (i < samples.length - 2) {
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const deck = new Mesh(geo, new MeshStandardMaterial({ color: 0x1c2230, metalness: 0.55, roughness: 0.35, emissive: 0x123040, emissiveIntensity: 0.4 }));
  deck.castShadow = true;
  deck.receiveShadow = true;
  scene.add(deck);
  const neon = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 2.8 });
  const pillarMat = new MeshStandardMaterial({ color: 0x2c313c, metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < samples.length; i += 3) {
    const s = samples[i];
    if (s.z > OCEAN_Z - 4) continue;
    const pillar = new Mesh(new CylinderGeometry(0.35, 0.5, s.y, 6), pillarMat);
    pillar.position.set(s.x, s.y / 2, s.z);
    pillar.castShadow = true;
    scene.add(pillar);
  }
  const ribbon: number[] = [];
  const ribbonIdx: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const rx = Math.cos(s.heading);
    const rz = -Math.sin(s.heading);
    ribbon.push(s.x + rx * 1.25, s.y + 0.2, s.z + rz * 1.25);
    ribbon.push(s.x + rx * 1.45, s.y + 0.2, s.z + rz * 1.45);
    if (i < samples.length - 1) {
      const b = i * 2;
      ribbonIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const ribbonGeo = new BufferGeometry();
  ribbonGeo.setAttribute('position', new Float32BufferAttribute(ribbon, 3));
  ribbonGeo.setIndex(ribbonIdx);
  ribbonGeo.computeVertexNormals();
  scene.add(new Mesh(ribbonGeo, neon));

  const signMat = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 2.5 });
  for (const stop of metroStations()) {
    const plat = new Mesh(new BoxGeometry(7, 0.3, 10), new MeshStandardMaterial({ color: 0x222838, metalness: 0.4, roughness: 0.45 }));
    plat.position.set(stop.x, stop.y + 0.2, stop.z);
    const column = new Mesh(new CylinderGeometry(0.45, 0.55, stop.y, 8), new MeshStandardMaterial({ color: 0x303646, metalness: 0.5, roughness: 0.4 }));
    column.position.set(stop.groundX, stop.y / 2, stop.groundZ);
    const ring = new Mesh(new TorusGeometry(2.2, 0.12, 8, 20), signMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(stop.groundX, 0.2, stop.groundZ);
    const label = new Mesh(
      new PlaneGeometry(4.5, 1.1),
      new MeshStandardMaterial({
        map: billboardTexture(stop.name.toUpperCase(), '#39fff2'),
        emissiveMap: billboardTexture(stop.name.toUpperCase(), '#39fff2'),
        emissive: 0xffffff,
        emissiveIntensity: 1.6,
      }),
    );
    label.position.set(stop.groundX, 3.2, stop.groundZ);
    scene.add(plat, column, ring, label);
  }

  const cars: Group[] = [];
  const bodyMat = new MeshStandardMaterial({ color: 0xf4f7fb, metalness: 0.65, roughness: 0.22, emissive: 0x102030, emissiveIntensity: 0.2 });
  const winMat = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe0, emissiveIntensity: 1.6, roughness: 0.2 });
  for (let i = 0; i < 3; i++) {
    const car = new Group();
    const shell = new Mesh(new BoxGeometry(2.1, 1.5, 7.2), bodyMat);
    shell.position.y = 0.9;
    shell.castShadow = true;
    const stripe = new Mesh(new BoxGeometry(2.16, 0.16, 7.2), neon);
    stripe.position.y = 0.7;
    const glass = new Mesh(new BoxGeometry(1.7, 0.55, 5.6), winMat);
    glass.position.y = 1.45;
    car.add(shell, stripe, glass);
    scene.add(car);
    cars.push(car);
  }
  return cars;
}

function buildCourses(scene: Scene): void {
  const chevron = new MeshStandardMaterial({ color: 0xfff2c9, emissive: 0xffc857, emissiveIntensity: 3.2, roughness: 0.3 });
  for (const course of STUNT_COURSES) scene.add(courseMesh(course, chevron));
}

function courseMesh(course: StuntCourse, chevron: MeshStandardMaterial): Group {
  const segs = 16;
  const verts: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = course.heightAt(t) + 0.05;
    const z = t * course.length;
    verts.push(-course.halfW, y, z, course.halfW, y, z, -course.halfW, Math.max(0.02, y - 0.4), z, course.halfW, Math.max(0.02, y - 0.4), z);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 4;
    const b = a + 4;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
    idx.push(a, a + 2, b, b, a + 2, b + 2);
    idx.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new MeshStandardMaterial({
    color: 0x243044,
    roughness: 0.42,
    metalness: 0.45,
    emissive: 0x3a1848,
    emissiveIntensity: 0.45,
  });
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const group = new Group();
  group.add(mesh);
  for (let i = 1; i <= 4; i++) {
    const t = i / 5;
    const mark = new Mesh(new BoxGeometry(course.halfW * 1.5, 0.05, 0.45), chevron);
    mark.position.set(0, course.heightAt(t) + 0.1, t * course.length);
    group.add(mark);
  }
  group.position.set(course.x, 0, course.z);
  group.rotation.y = course.heading;
  return group;
}

function buildPads(scene: Scene): void {
  const padMat = new MeshStandardMaterial({ color: 0x1a1e2a, roughness: 0.5, metalness: 0.4, emissive: 0x102030, emissiveIntensity: 0.3 });
  const ringMat = new MeshStandardMaterial({ color: 0xf0c15a, emissive: 0xffc857, emissiveIntensity: 2.2 });
  const doorMat = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 2.8 });
  for (const pad of elevatorPads()) {
    const deck = new Mesh(new CylinderGeometry(pad.radius, pad.radius, 0.35, 20), padMat);
    deck.position.set(pad.x, pad.roof + 0.2, pad.z);
    deck.receiveShadow = true;
    const ring = new Mesh(new TorusGeometry(pad.radius * 0.72, 0.12, 8, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pad.x, pad.roof + 0.45, pad.z);
    const h = new Mesh(new TorusGeometry(0.7, 0.08, 8, 16), ringMat);
    h.position.set(pad.x, pad.roof + 0.5, pad.z);
    const marker = new Mesh(new TorusGeometry(1.5, 0.1, 8, 18), doorMat);
    marker.rotation.x = Math.PI / 2;
    marker.position.set(pad.entranceX, 0.15, pad.entranceZ);
    const frame = new Mesh(new BoxGeometry(1.6, 2.4, 0.15), doorMat);
    frame.position.set(pad.entranceX, 1.3, pad.entranceZ);
    scene.add(deck, ring, h, marker, frame);
  }
}

export function placeTrain(cars: Group[], distance: number): void {
  const offsets = [0, 9.2, 18.4];
  cars.forEach((car, i) => {
    const pose = sampleTrack(distance - offsets[i]);
    car.position.set(pose.x, pose.y, pose.z);
    car.rotation.y = pose.heading;
  });
}

function addWorldDome(scene: Scene): void {
  const cx = (WORLD.minX + WORLD.maxX) / 2;
  const cz = (WORLD.minZ + WORLD.maxZ) / 2;
  const rx = (WORLD.maxX - WORLD.minX) / 2;
  const rz = (WORLD.maxZ - WORLD.minZ) / 2;
  const mat = new MeshBasicMaterial({
    color: 0x39fff2,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    side: DoubleSide,
  });
  const wallN = new Mesh(new PlaneGeometry(rx * 2, WORLD.maxY), mat);
  wallN.position.set(cx, WORLD.maxY / 2, WORLD.maxZ);
  const wallS = wallN.clone();
  wallS.position.z = WORLD.minZ;
  const wallE = new Mesh(new PlaneGeometry(rz * 2, WORLD.maxY), mat.clone());
  wallE.position.set(WORLD.maxX, WORLD.maxY / 2, cz);
  wallE.rotation.y = Math.PI / 2;
  const wallW = wallE.clone();
  wallW.position.x = WORLD.minX;
  const ceiling = new Mesh(new PlaneGeometry(rx * 2, rz * 2), mat.clone());
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(cx, WORLD.maxY, cz);
  for (const mesh of [wallN, wallS, wallE, wallW, ceiling]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    scene.add(mesh);
  }
  scene.userData.domeMats = [wallN, wallS, wallE, wallW, ceiling].map((m) => m.material as MeshBasicMaterial);
}

export function pulseDome(scene: Scene, hot: boolean, time: number): void {
  const mats = scene.userData.domeMats as MeshBasicMaterial[] | undefined;
  if (!mats) return;
  const shimmer = hot ? 0.16 + Math.abs(Math.sin(time * 8)) * 0.18 : 0.06 + Math.abs(Math.sin(time * 1.4)) * 0.03;
  for (const mat of mats) mat.opacity = shimmer;
}

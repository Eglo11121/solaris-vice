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
import { CIRCUIT, boostPadSpots, driftPadSpot, polar, sampleCircuit } from '../sim/circuit';
import { metroStations, sampleTrack, trackLength } from '../sim/metro';
import { STUNT_COURSES, StuntCourse } from '../sim/stunts';
import { TimeOfDay } from '../sim/time';
import { elevatorPads } from '../sim/traversal';
import { generateBuildings, lampPosts, palmSpots } from '../sim/world';
import {
  asphaltTexture,
  billboardTexture,
  checkeredTexture,
  concreteTexture,
  curbTexture,
  facadeTextures,
  grandstandTexture,
  grassTexture,
  gravelTexture,
  haloTexture,
  leafTexture,
} from './textures';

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
  uniform float uTime;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
  }
  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = mix(uBottom, uHorizon, smoothstep(-0.15, 0.16, h));
    col = mix(col, uTop, smoothstep(0.02, 0.75, h));
    float sunDot = clamp(dot(dir, normalize(uSunDir)), 0.0, 1.0);
    col += uSunColor * pow(sunDot, 8.0) * (0.42 + uNight * 0.12);
    col += uSunColor * pow(sunDot, 520.0) * 2.2;
    vec2 cuv = dir.xz / max(0.18, dir.y + 0.35) * 1.6 + vec2(uTime * 0.008, 0.0);
    float clouds = smoothstep(0.52, 0.78, noise(cuv * 2.4) * 0.65 + noise(cuv * 5.1) * 0.35);
    col = mix(col, mix(vec3(0.92, 0.94, 0.98), uHorizon, 0.25), clouds * (1.0 - uNight) * smoothstep(0.02, 0.28, h) * 0.55);
    float cityGlow = smoothstep(0.18, -0.02, h) * uNight;
    col += vec3(0.55, 0.22, 0.42) * cityGlow * 0.35;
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
    float w1 = sin(p.x * 0.035 + uTime * 1.05) * 0.28;
    float w2 = cos(p.y * 0.05 - uTime * 0.85) * 0.18;
    p.z += w1 + w2;
    vec3 n = normalize(vec3(-cos(p.x * 0.035 + uTime * 1.05) * 0.012, -sin(p.y * 0.05 - uTime * 0.85) * 0.011, 1.0));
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
  varying vec3 vWorld;
  varying vec3 vNormalW;
  #include <fog_pars_fragment>
  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vNormalW);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    float dist = length(vWorld.xz);
    float depth = clamp((dist - 210.0) / 180.0, 0.0, 1.0);
    vec3 col = mix(uShallow, uDeep, depth);
    vec3 H = normalize(normalize(uSunDir) + V);
    float spec = pow(clamp(dot(N, H), 0.0, 1.0), mix(48.0, 160.0, 1.0 - uNight * 0.25));
    col += uSunColor * spec * 1.35;
    col += vec3(0.75, 0.9, 1.0) * fres * 0.2;
    float foam = smoothstep(18.0, 0.0, abs(dist - 214.0)) * (0.4 + 0.6 * sin(vWorld.x * 0.2 + uTime * 1.8));
    col = mix(col, vec3(0.9, 0.96, 1.0), clamp(foam, 0.0, 0.4) * 0.35);
    gl_FragColor = vec4(col, 0.94);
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

function ribbon(inner: number, outer: number, y: number, segs = 160, uvScale = 18): BufferGeometry {
  const verts: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = sampleCircuit(t, 0);
    const p = polar(a.x, a.z);
    const ix = Math.cos(p.angle) * (p.trackR + inner);
    const iz = Math.sin(p.angle) * (p.trackR + inner);
    const ox = Math.cos(p.angle) * (p.trackR + outer);
    const oz = Math.sin(p.angle) * (p.trackR + outer);
    verts.push(ix, y, iz, ox, y, oz);
    uvs.push(0, t * uvScale, 1, t * uvScale);
    if (i < segs) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function createScenery(scene: Scene): Scenery {
  scene.fog = new FogExp2('#3a1844', 0.0022);
  const hemi = new HemisphereLight('#ffd7c2', '#3a4a32', 0.55);
  scene.add(hemi);
  const sun = new DirectionalLight('#ffd2a8', 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.left = -56;
  sun.shadow.camera.right = 56;
  sun.shadow.camera.top = 56;
  sun.shadow.camera.bottom = -56;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);
  const fill = new DirectionalLight('#9ec8ff', 0.28);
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
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: DoubleSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new Mesh(new SphereGeometry(980, 32, 20), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  scene.add(sky);

  const waterMat = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new Color('#3aa8b8') },
      uDeep: { value: new Color('#0d3d78') },
      uSunColor: { value: new Color('#ffe1b0') },
      uSunDir: { value: new Vector3(-0.92, 0.3, 0.12).normalize() },
      uNight: { value: 0.35 },
      fogColor: { value: new Color('#3a1844') },
      fogDensity: { value: 0.0034 },
      fogNear: { value: 1 },
      fogFar: { value: 2000 },
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const water = new Mesh(new PlaneGeometry(1600, 1600, 64, 64), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.35, 0);
  water.renderOrder = 1;
  scene.add(water);

  const grass = grassTexture();
  grass.repeat.set(28, 28);
  const island = new Mesh(
    new CylinderGeometry(214, 220, 1.1, 64),
    new MeshStandardMaterial({ map: grass, color: 0x6f8f62, roughness: 0.94, metalness: 0.02 }),
  );
  island.position.y = -0.58;
  island.receiveShadow = true;
  scene.add(island);

  const sand = new Mesh(
    new CylinderGeometry(228, 232, 0.35, 64),
    new MeshStandardMaterial({ color: 0xd7be86, roughness: 0.95 }),
  );
  sand.position.y = -0.72;
  scene.add(sand);

  buildTrack(scene);
  buildBarriers(scene);
  buildGantry(scene);
  buildStadium(scene);
  buildSkyline(scene);
  buildMountains(scene);
  buildPalms(scene);
  const palms = scene.userData.palms as Object3D[];
  buildLamps(scene);
  buildFloodlights(scene);
  buildBillboards(scene);
  buildInfieldToys(scene);
  const trainCars = buildMetro(scene);
  buildCourses(scene);
  buildPads(scene);

  const starGeo = new BufferGeometry();
  const starPos: number[] = [];
  for (let i = 0; i < 220; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.15 + Math.random() * 0.7;
    const r = 760;
    starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute('position', new Float32BufferAttribute(starPos, 3));
  const starPoints = new Points(
    starGeo,
    new PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.25, depthWrite: false }),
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
      scene.fog = new FogExp2(tod.fog, Math.min(tod.fogDensity, 0.0028));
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
        mat.roughness = 0.78 - tod.wetness * 0.42;
        mat.metalness = 0.04 + tod.wetness * 0.28;
        mat.envMapIntensity = 0.22 + tod.wetness * 0.7;
      }
      const facades = scene.userData.facades as MeshStandardMaterial[];
      for (const mat of facades) mat.emissiveIntensity = 0.35 + tod.neon * 0.7;
      const lamps = scene.userData.lamps as MeshStandardMaterial[];
      for (const mat of lamps) mat.emissiveIntensity = 0.5 + tod.neon * 1.1;
      (starPoints.material as PointsMaterial).opacity = tod.night > 0.6 ? 0.85 : tod.night * 0.28;
    },
    envFor(renderer, tod) {
      const hit = envCache.get(tod.id);
      if (hit) return hit;
      const baked = bakeEnvironment(renderer, tod);
      envCache.set(tod.id, baked);
      scene.environment = baked;
      scene.environmentIntensity = 0.8 + tod.night * 0.3;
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
  const sunMat = new MeshStandardMaterial({ color: 0x000000, emissive: new Color(tod.sunColor), emissiveIntensity: 10, toneMapped: false });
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

function buildTrack(scene: Scene): void {
  const asphalt = asphaltTexture();
  asphalt.anisotropy = 8;
  asphalt.repeat.set(1, 1);
  const roadMat = new MeshStandardMaterial({
    map: asphalt,
    color: 0x2a2e34,
    roughness: 0.82,
    metalness: 0.05,
    envMapIntensity: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: DoubleSide,
  });
  const road = new Mesh(ribbon(-CIRCUIT.halfWidth, CIRCUIT.halfWidth, 0.04, 192, 42), roadMat);
  road.receiveShadow = true;
  road.frustumCulled = false;
  scene.add(road);

  const edgeMat = new MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.48, metalness: 0.02 });
  scene.add(new Mesh(ribbon(-CIRCUIT.halfWidth + 0.25, -CIRCUIT.halfWidth + 0.55, 0.052, 192, 8), edgeMat));
  scene.add(new Mesh(ribbon(CIRCUIT.halfWidth - 0.55, CIRCUIT.halfWidth - 0.25, 0.052, 192, 8), edgeMat));
  const dashMat = new MeshStandardMaterial({ color: 0xf0d36a, roughness: 0.42, metalness: 0.04 });
  const dashes: BufferGeometry[] = [];
  for (let i = 0; i < 140; i++) {
    const pose = sampleCircuit(i / 140);
    const dash = new PlaneGeometry(0.28, 2.4);
    dash.rotateX(-Math.PI / 2);
    dash.rotateY(pose.heading);
    dash.translate(pose.x, 0.054, pose.z);
    dashes.push(dash);
  }
  const dashGeo = merged(dashes);
  if (dashGeo) scene.add(new Mesh(dashGeo, dashMat));

  const curbTex = curbTexture();
  const curbMat = new MeshStandardMaterial({ map: curbTex, roughness: 0.62, metalness: 0.04, side: DoubleSide });
  const innerCurb = new Mesh(ribbon(-CIRCUIT.halfWidth - CIRCUIT.curb, -CIRCUIT.halfWidth, 0.07, 192, 80), curbMat);
  const outerCurb = new Mesh(ribbon(CIRCUIT.halfWidth, CIRCUIT.halfWidth + CIRCUIT.curb, 0.07, 192, 80), curbMat);
  innerCurb.receiveShadow = true;
  outerCurb.receiveShadow = true;
  scene.add(innerCurb, outerCurb);

  const gravel = gravelTexture();
  gravel.repeat.set(8, 8);
  const runoffMat = new MeshStandardMaterial({ map: gravel, roughness: 0.95, metalness: 0, side: DoubleSide });
  scene.add(new Mesh(ribbon(CIRCUIT.halfWidth + CIRCUIT.curb, CIRCUIT.halfWidth + CIRCUIT.runoff, 0.02, 160, 24), runoffMat));
  scene.add(new Mesh(ribbon(-CIRCUIT.halfWidth - 8, -CIRCUIT.halfWidth - CIRCUIT.curb, 0.02, 160, 24), runoffMat));

  const pitMat = new MeshStandardMaterial({ map: asphaltTexture(), color: 0x3a3f46, roughness: 0.8 });
  const pit = new Mesh(new PlaneGeometry(118, 12), pitMat);
  pit.rotation.x = -Math.PI / 2;
  pit.position.set(0, 0.045, -CIRCUIT.rz + CIRCUIT.halfWidth + 8);
  pit.receiveShadow = true;
  scene.add(pit);

  const check = new Mesh(
    new PlaneGeometry(CIRCUIT.halfWidth * 2, 2.4),
    new MeshStandardMaterial({ map: checkeredTexture(), roughness: 0.5 }),
  );
  check.rotation.x = -Math.PI / 2;
  const start = sampleCircuit(CIRCUIT.startT);
  check.position.set(start.x, 0.06, start.z);
  check.rotation.z = -start.heading;
  scene.add(check);

  const apexMat = new MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.45 });
  for (const t of [0.08, 0.18, 0.42, 0.58, 0.92]) {
    const pose = sampleCircuit(t, CIRCUIT.halfWidth - 2.4);
    const arrow = new Mesh(new PlaneGeometry(1.6, 2.8), apexMat);
    arrow.rotation.x = -Math.PI / 2;
    arrow.rotation.z = -pose.heading;
    arrow.position.set(pose.x, 0.058, pose.z);
    scene.add(arrow);
  }

  scene.userData.roads = [roadMat, pitMat];
}

function buildBarriers(scene: Scene): void {
  const wallMat = new MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.55, metalness: 0.18 });
  const glow = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21f0ff, emissiveIntensity: 1.4, roughness: 0.3 });
  const tire = new MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
  const posts: BufferGeometry[] = [];
  for (let i = 0; i < 96; i++) {
    const t = i / 96;
    for (const lat of [CIRCUIT.halfWidth + CIRCUIT.runoff + 0.6, -CIRCUIT.halfWidth - 8.4]) {
      const pose = sampleCircuit(t, lat);
      const wall = new BoxGeometry(2.6, 1.15, 0.38);
      wall.rotateY(pose.heading);
      wall.translate(pose.x, 0.58, pose.z);
      posts.push(wall);
    }
  }
  const geo = merged(posts);
  if (geo) {
    const mesh = new Mesh(geo, wallMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  for (let i = 0; i < 48; i++) {
    const pose = sampleCircuit(i / 48, CIRCUIT.halfWidth + CIRCUIT.runoff + 0.6);
    const rail = new Mesh(new BoxGeometry(2.4, 0.08, 0.08), glow);
    rail.position.set(pose.x, 1.18, pose.z);
    rail.rotation.y = pose.heading;
    scene.add(rail);
  }
  for (let i = 0; i < 18; i++) {
    const pose = sampleCircuit(0.02 + i * 0.012, CIRCUIT.halfWidth + 2.2);
    for (let k = 0; k < 3; k++) {
      const stack = new Mesh(new CylinderGeometry(0.42, 0.42, 0.28, 10), tire);
      stack.rotation.z = Math.PI / 2;
      stack.position.set(pose.x, 0.2 + k * 0.28, pose.z);
      scene.add(stack);
    }
  }
  scene.userData.domeMats = [glow];
}

function buildGantry(scene: Scene): void {
  const start = sampleCircuit(CIRCUIT.startT);
  const metal = new MeshStandardMaterial({ color: 0x1c222c, metalness: 0.7, roughness: 0.32 });
  const led = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 2.4 });
  const group = new Group();
  for (const side of [-1, 1]) {
    const pillar = new Mesh(new BoxGeometry(0.7, 9.2, 0.7), metal);
    pillar.position.set(side * (CIRCUIT.halfWidth + 1.6), 4.6, 0);
    pillar.castShadow = true;
    group.add(pillar);
  }
  const beam = new Mesh(new BoxGeometry(CIRCUIT.halfWidth * 2 + 4.2, 1.1, 1.4), metal);
  beam.position.set(0, 9.1, 0);
  const strip = new Mesh(new BoxGeometry(CIRCUIT.halfWidth * 2 + 3.4, 0.16, 0.18), led);
  strip.position.set(0, 8.45, 0.7);
  const sign = new Mesh(
    new PlaneGeometry(10, 1.6),
    new MeshStandardMaterial({
      map: billboardTexture('START  FINISH', '#ffe27a'),
      emissiveMap: billboardTexture('START  FINISH', '#ffe27a'),
      emissive: 0xffffff,
      emissiveIntensity: 1.4,
    }),
  );
  sign.position.set(0, 9.15, 0.75);
  group.add(beam, strip, sign);
  group.position.set(start.x, 0, start.z);
  group.rotation.y = start.heading;
  scene.add(group);
}

function buildStadium(scene: Scene): void {
  const standTex = grandstandTexture();
  const standMat = new MeshStandardMaterial({ map: standTex, roughness: 0.7, metalness: 0.08 });
  const concrete = new MeshStandardMaterial({ map: concreteTexture(), roughness: 0.86 });
  for (let i = 0; i < 16; i++) {
    const t = 0.08 + i * 0.055;
    const pose = sampleCircuit(t, CIRCUIT.halfWidth + CIRCUIT.runoff + 16);
    const stand = new Mesh(new BoxGeometry(16, 7.5, 9), standMat);
    stand.position.set(pose.x, 3.6, pose.z);
    stand.rotation.y = pose.heading + Math.PI;
    stand.castShadow = true;
    stand.receiveShadow = true;
    const base = new Mesh(new BoxGeometry(16.4, 1.2, 9.4), concrete);
    base.position.set(pose.x, 0.6, pose.z);
    base.rotation.y = pose.heading;
    scene.add(stand, base);
  }
}

function buildSkyline(scene: Scene): void {
  const materials = new Map<string, MeshStandardMaterial>();
  const facades: MeshStandardMaterial[] = [];
  const roofMat = new MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.7, metalness: 0.2 });
  for (const style of ['deco', 'tower', 'plaza'] as const) {
    const maps = facadeTextures(style);
    const mat = new MeshStandardMaterial({
      map: maps.albedo,
      emissiveMap: maps.emissive,
      emissive: 0xffffff,
      emissiveIntensity: 0.7,
      roughness: 0.42,
      metalness: 0.28,
      envMapIntensity: 0.55,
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
    const roof = new Mesh(new BoxGeometry(b.w * 0.94, 0.8, b.d * 0.94), roofMat);
    roof.position.set(b.x, b.h + 0.3, b.z);
    scene.add(roof);
    if (b.billboard) {
      const board = new Mesh(
        new PlaneGeometry(Math.min(b.w * 0.9, 14), 2.8),
        new MeshStandardMaterial({
          map: billboardTexture(b.billboard, '#f0c15a'),
          emissiveMap: billboardTexture(b.billboard, '#f0c15a'),
          emissive: 0xffffff,
          emissiveIntensity: 1.1,
          roughness: 0.4,
        }),
      );
      board.position.set(b.x, b.h + 3.4, b.z + b.d / 2 + 0.2);
      scene.add(board);
      facades.push(board.material as MeshStandardMaterial);
    }
  }
  scene.userData.facades = facades;
}

function buildMountains(scene: Scene): void {
  const mat = new MeshStandardMaterial({ color: 0x4a5d6a, roughness: 1, metalness: 0, flatShading: true });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    const h = 38 + (i % 4) * 12;
    const m = new Mesh(new CylinderGeometry(8, 46 + (i % 3) * 8, h, 6), mat);
    m.position.set(Math.cos(a) * 340, h / 2 - 4, Math.sin(a) * 340);
    scene.add(m);
  }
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
  const bulbMat = new MeshStandardMaterial({ color: 0xfff2d2, emissive: 0xffe2a8, emissiveIntensity: 1.8 });
  const poles: BufferGeometry[] = [];
  const bulbs: BufferGeometry[] = [];
  const halo = haloTexture();
  for (const post of lampPosts()) {
    const pole = new CylinderGeometry(0.08, 0.1, 5.2, 5);
    pole.translate(post.x, 2.6, post.z);
    poles.push(pole);
    const bulb = new SphereGeometry(0.18, 8, 8);
    bulb.translate(post.x, 5.3, post.z);
    bulbs.push(bulb);
    const sprite = new Sprite(new SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.55 }));
    sprite.position.set(post.x, 5.35, post.z);
    sprite.scale.set(2.8, 2.8, 1);
    scene.add(sprite);
  }
  const poleGeo = merged(poles);
  const bulbGeo = merged(bulbs);
  if (poleGeo) scene.add(new Mesh(poleGeo, poleMat));
  if (bulbGeo) scene.add(new Mesh(bulbGeo, bulbMat));
  scene.userData.lamps = [bulbMat];
}

function buildFloodlights(scene: Scene): void {
  const poleMat = new MeshStandardMaterial({ color: 0x3a404c, metalness: 0.65, roughness: 0.35 });
  const lampMat = new MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe7b0, emissiveIntensity: 2.2 });
  for (let i = 0; i < 8; i++) {
    const pose = sampleCircuit(i / 8, CIRCUIT.halfWidth + CIRCUIT.runoff + 22);
    const pole = new Mesh(new CylinderGeometry(0.28, 0.4, 22, 8), poleMat);
    pole.position.set(pose.x, 11, pose.z);
    pole.castShadow = true;
    const head = new Mesh(new BoxGeometry(3.2, 0.5, 1.2), lampMat);
    head.position.set(pose.x, 22.1, pose.z);
    scene.add(pole, head);
  }
}

function buildBillboards(scene: Scene): void {
  const labels = ['SOLARIS GP', 'LUMEN FM', 'VICE NIGHT', 'APEX'];
  for (let i = 0; i < labels.length; i++) {
    const pose = sampleCircuit(0.12 + i * 0.22, CIRCUIT.halfWidth + CIRCUIT.runoff + 12);
    const board = new Mesh(
      new PlaneGeometry(12, 3.2),
      new MeshStandardMaterial({
        map: billboardTexture(labels[i], i % 2 ? '#39fff2' : '#ff4f9a'),
        emissiveMap: billboardTexture(labels[i], i % 2 ? '#39fff2' : '#ff4f9a'),
        emissive: 0xffffff,
        emissiveIntensity: 1.2,
      }),
    );
    board.position.set(pose.x, 5.2, pose.z);
    board.lookAt(0, 5.2, 0);
    scene.add(board);
  }
}

function buildInfieldToys(scene: Scene): void {
  const boost = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 1.6, roughness: 0.35 });
  for (const pad of boostPadSpots()) {
    const mesh = new Mesh(new PlaneGeometry(6.5, 3.2), boost);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -pad.heading;
    mesh.position.set(pad.x, 0.062, pad.z);
    scene.add(mesh);
  }
  const drift = driftPadSpot();
  const ring = new Mesh(
    new TorusGeometry(drift.r, 0.35, 8, 36),
    new MeshStandardMaterial({ color: 0xffc857, emissive: 0xffb703, emissiveIntensity: 1.3 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(drift.x, 0.12, drift.z);
  scene.add(ring);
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
    for (const side of [-1.3, 1.3]) verts.push(a.x + rightX * side, a.y, a.z + rightZ * side);
    if (i < samples.length - 2) indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const deck = new Mesh(geo, new MeshStandardMaterial({ color: 0x2a3140, metalness: 0.45, roughness: 0.4 }));
  deck.castShadow = true;
  scene.add(deck);
  const pillarMat = new MeshStandardMaterial({ color: 0x3a404c, metalness: 0.5, roughness: 0.45 });
  for (let i = 0; i < samples.length; i += 4) {
    const s = samples[i];
    const pillar = new Mesh(new CylinderGeometry(0.35, 0.5, s.y, 6), pillarMat);
    pillar.position.set(s.x, s.y / 2, s.z);
    scene.add(pillar);
  }
  const signMat = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 1.6 });
  for (const stop of metroStations()) {
    const plat = new Mesh(new BoxGeometry(7, 0.3, 10), new MeshStandardMaterial({ color: 0x2a3140, metalness: 0.35, roughness: 0.5 }));
    plat.position.set(stop.x, stop.y + 0.2, stop.z);
    const column = new Mesh(new CylinderGeometry(0.45, 0.55, stop.y, 8), pillarMat);
    column.position.set(stop.groundX, stop.y / 2, stop.groundZ);
    const ring = new Mesh(new TorusGeometry(2.2, 0.12, 8, 20), signMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(stop.groundX, 0.2, stop.groundZ);
    scene.add(plat, column, ring);
  }
  const cars: Group[] = [];
  const bodyMat = new MeshStandardMaterial({ color: 0xe8eef4, metalness: 0.55, roughness: 0.28 });
  const winMat = new MeshStandardMaterial({ color: 0x8fd4e8, emissive: 0x3aa0b8, emissiveIntensity: 0.6, roughness: 0.2 });
  for (let i = 0; i < 3; i++) {
    const car = new Group();
    const shell = new Mesh(new BoxGeometry(2.1, 1.5, 7.2), bodyMat);
    shell.position.y = 0.9;
    const glass = new Mesh(new BoxGeometry(1.7, 0.55, 5.6), winMat);
    glass.position.y = 1.45;
    car.add(shell, glass);
    scene.add(car);
    cars.push(car);
  }
  return cars;
}

function buildCourses(scene: Scene): void {
  const chevron = new MeshStandardMaterial({ color: 0xfff2c9, emissive: 0xffc857, emissiveIntensity: 1.6, roughness: 0.35 });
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
  const mat = new MeshStandardMaterial({ color: 0x3a4250, roughness: 0.5, metalness: 0.28 });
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
  const padMat = new MeshStandardMaterial({ color: 0x2a3140, roughness: 0.5, metalness: 0.35 });
  const ringMat = new MeshStandardMaterial({ color: 0xf0c15a, emissive: 0xffc857, emissiveIntensity: 1.4 });
  const doorMat = new MeshStandardMaterial({ color: 0x39fff2, emissive: 0x21ffe8, emissiveIntensity: 1.6 });
  for (const pad of elevatorPads()) {
    const deck = new Mesh(new CylinderGeometry(pad.radius, pad.radius, 0.35, 20), padMat);
    deck.position.set(pad.x, pad.roof + 0.2, pad.z);
    const ring = new Mesh(new TorusGeometry(pad.radius * 0.72, 0.12, 8, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(pad.x, pad.roof + 0.45, pad.z);
    const marker = new Mesh(new TorusGeometry(1.5, 0.1, 8, 18), doorMat);
    marker.rotation.x = Math.PI / 2;
    marker.position.set(pad.entranceX, 0.15, pad.entranceZ);
    scene.add(deck, ring, marker);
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

export function pulseDome(scene: Scene, hot: boolean, time: number): void {
  const mats = scene.userData.domeMats as MeshStandardMaterial[] | undefined;
  if (!mats) return;
  const shimmer = hot ? 2.2 + Math.abs(Math.sin(time * 8)) * 1.1 : 1.2 + Math.abs(Math.sin(time * 1.4)) * 0.25;
  for (const mat of mats) mat.emissiveIntensity = shimmer;
}

void WORLD;

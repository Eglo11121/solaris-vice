import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { checkpointTs, pointAlong, sampleTerrain, type TerrainData } from '../sim/terrain';
import type { BiomeId, LevelDef } from '../sim/levels';
import { hash2 } from '../sim/math';
import { biomeGroundMaps, makeAlbedo, trailMaps } from './textures';

export interface WorldVisual {
  root: Group;
  coins: Mesh[];
  boosts: Mesh[];
  banners: Mesh[];
  checkpoints: { t: number; x: number; z: number; y: number; heading: number }[];
  finish: { x: number; z: number; y: number; heading: number };
  start: { x: number; z: number; y: number; heading: number };
}

function groundColor(biome: BiomeId, surface: string, slope: number, onTrail: boolean): Color {
  if (surface === 'wood') return new Color(0xb07a42);
  if (surface === 'water') return new Color(0x3d7a86);
  if (onTrail) {
    if (surface === 'mud') return new Color(0x6a4a2c);
    if (surface === 'rock') return new Color(0xb09a7c);
    if (surface === 'snow' || surface === 'ice') return new Color(0xeef4f8);
    if (surface === 'sand') return new Color(0xd8b078);
    return new Color(0xb8884c);
  }
  if (slope > 0.62) {
    if (biome === 'canyon') return new Color(0xc46a40);
    if (biome === 'snow') return new Color(0xc5d2da);
    return new Color(0x8a8070);
  }
  if (biome === 'alpine') return new Color(0x6ea354);
  if (biome === 'forest') return new Color(0x4f7a42);
  if (biome === 'canyon') return new Color(0xc87848);
  return new Color(0xe4eef4);
}

function terrainMaterial(terrain: TerrainData): MeshStandardMaterial {
  const maps = biomeGroundMaps(terrain.level.biome);
  return new MeshStandardMaterial({
    vertexColors: true,
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });
}

function finishTerrainMesh(
  positions: number[],
  colors: number[],
  uvs: number[],
  indices: number[],
  terrain: TerrainData,
): Mesh {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new Mesh(geo, terrainMaterial(terrain));
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function buildBackgroundMesh(terrain: TerrainData): Mesh {
  const { minX, maxX, minZ, maxZ } = terrain.bounds;
  const segs = 72;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let iz = 0; iz <= segs; iz++) {
    const z = minZ + (iz / segs) * (maxZ - minZ);
    for (let ix = 0; ix <= segs; ix++) {
      const x = minX + (ix / segs) * (maxX - minX);
      const sample = sampleTerrain(terrain, x, z);
      positions.push(x, sample.height - 0.18, z);
      const c = groundColor(terrain.level.biome, sample.surface, sample.slope, sample.onTrail);
      colors.push(c.r, c.g, c.b);
      uvs.push(x * 0.08, z * 0.08);
    }
  }
  const stride = segs + 1;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * stride + ix;
      indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  return finishTerrainMesh(positions, colors, uvs, indices, terrain);
}

function buildTerrainMesh(terrain: TerrainData): Mesh {
  const stations = Math.min(340, Math.max(160, Math.round(terrain.length / 1.55)));
  const sides: number[] = [];
  for (let s = -130; s < -16; s += 5) sides.push(s);
  for (let s = -16; s <= 16; s += 0.85) sides.push(s);
  for (let s = 21; s <= 130; s += 5) sides.push(s);
  const lateral = sides.length - 1;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const p = pointAlong(terrain, t);
    const rx = Math.cos(p.heading);
    const rz = -Math.sin(p.heading);
    for (let j = 0; j <= lateral; j++) {
      const side = sides[j];
      const x = p.x + rx * side;
      const z = p.z + rz * side;
      const sample = sampleTerrain(terrain, x, z, Math.round(t * (terrain.points.length - 1)));
      positions.push(x, sample.height, z);
      const c = groundColor(terrain.level.biome, sample.surface, sample.slope, sample.onTrail);
      const n = hash2(i, j, terrain.level.seed);
      c.offsetHSL(0, 0, (n - 0.5) * 0.05);
      colors.push(c.r, c.g, c.b);
      uvs.push(x * 0.08, z * 0.08);
    }
  }

  const stride = lateral + 1;
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < lateral; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return finishTerrainMesh(positions, colors, uvs, indices, terrain);
}

function buildTrailRibbon(terrain: TerrainData): Mesh {
  const stations = Math.min(260, Math.max(120, Math.round(terrain.length / 2.2)));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const p = pointAlong(terrain, t);
    const rx = Math.cos(p.heading);
    const rz = -Math.sin(p.heading);
    const half = p.width * 0.56;
    for (const side of [-half, half]) {
      const x = p.x + rx * side;
      const z = p.z + rz * side;
      const sample = sampleTerrain(terrain, x, z);
      positions.push(x, sample.height + 0.04, z);
      uvs.push(side < 0 ? 0 : 1, t * 18);
    }
  }
  for (let i = 0; i < stations; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = terrain.level.biome === 'snow' ? 'snow' : terrain.level.biome === 'canyon' ? 'sand' : terrain.level.biome === 'forest' ? 'mud' : 'dirt';
  const maps = trailMaps(surface);
  maps.map.repeat.set(1, 8);
  const mesh = new Mesh(geo, new MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughness: 0.9,
    metalness: 0.02,
    color: terrain.level.biome === 'snow' ? 0xf2f6f8 : 0xffffff,
  }));
  mesh.receiveShadow = true;
  return mesh;
}

function makePine(biome: BiomeId): Group {
  const g = new Group();
  const bark = new MeshStandardMaterial({ map: makeAlbedo('bark', 3), roughness: 0.9 });
  const leafColor = biome === 'snow' ? 0x2f4a3a : biome === 'canyon' ? 0x4a5a32 : 0x2d5a30;
  const leaf = new MeshStandardMaterial({ color: leafColor, roughness: 0.78 });
  const trunk = new Mesh(new CylinderGeometry(0.12, 0.2, 1.6, 7), bark);
  trunk.position.y = 0.8;
  trunk.castShadow = true;
  g.add(trunk);
  const layers = biome === 'canyon' ? 3 : 4;
  for (let i = 0; i < layers; i++) {
    const cone = new Mesh(new ConeGeometry(1.15 - i * 0.18, 1.35, 8), leaf);
    cone.position.y = 1.5 + i * 0.72;
    cone.castShadow = true;
    g.add(cone);
  }
  return g;
}

function makeCypress(): Group {
  const g = new Group();
  const bark = new MeshStandardMaterial({ color: 0x5a3c28, roughness: 0.88 });
  const leaf = new MeshStandardMaterial({ color: 0x355832, roughness: 0.8 });
  const trunk = new Mesh(new CylinderGeometry(0.1, 0.16, 1.2, 6), bark);
  trunk.position.y = 0.6;
  g.add(trunk);
  const crown = new Mesh(new ConeGeometry(0.55, 3.4, 7), leaf);
  crown.position.y = 2.5;
  crown.castShadow = true;
  g.add(crown);
  return g;
}

function scatterTrees(terrain: TerrainData, root: Group): void {
  const pine = makePine(terrain.level.biome);
  const cypress = makeCypress();
  const count = terrain.level.biome === 'canyon' ? 70 : 140;
  const placed = Math.min(count, 110);
  for (let i = 0; i < placed; i++) {
    const t = (i + 0.5) / placed;
    const p = pointAlong(terrain, t);
    const side = (i % 2 === 0 ? 1 : -1) * (p.width * 0.5 + 4.5 + hash2(i, 2, terrain.level.seed) * 16);
    const x = p.x + Math.cos(p.heading) * side;
    const z = p.z - Math.sin(p.heading) * side;
    const sample = sampleTerrain(terrain, x, z);
    if (sample.onTrail || sample.onBridge || sample.inWater) continue;
    const tree = (terrain.level.biome === 'canyon' && i % 3 === 0 ? cypress : pine).clone();
    const s = 0.85 + hash2(i, 9, 4) * 0.7;
    tree.position.set(x, sample.height, z);
    tree.scale.setScalar(s);
    tree.rotation.y = hash2(i, 1, 7) * Math.PI * 2;
    root.add(tree);
  }
}

function scatterRocks(terrain: TerrainData, root: Group): void {
  const mat = new MeshStandardMaterial({
    color: terrain.level.biome === 'canyon' ? 0xd08a62 : terrain.level.biome === 'snow' ? 0xc8d2d8 : 0xb0a490,
    roughness: 0.86,
    map: makeAlbedo('rock', 5),
  });
  const geo = new SphereGeometry(1, 8, 6);
  const n = terrain.level.biome === 'canyon' || terrain.level.index >= 7 ? 70 : 42;
  const mesh = new InstancedMesh(geo, mat, n);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  let used = 0;
  for (let i = 0; i < n * 2 && used < n; i++) {
    const t = hash2(i, 3, terrain.level.seed);
    const p = pointAlong(terrain, t);
    const side = (hash2(i, 4, 2) > 0.5 ? 1 : -1) * (p.width * 0.5 + 1.6 + hash2(i, 5, 3) * 10);
    const x = p.x + Math.cos(p.heading) * side + (hash2(i, 6, 1) - 0.5) * 2;
    const z = p.z - Math.sin(p.heading) * side;
    const sample = sampleTerrain(terrain, x, z);
    if (sample.onBridge || sample.onTrail) continue;
    const s = 0.32 + hash2(i, 8, 9) * 0.55;
    mesh.setMatrixAt(used, new Matrix4().makeTranslation(x, sample.height + s * 0.28, z).scale(new Vector3(s * 1.15, s * 0.7, s)));
    used++;
  }
  mesh.count = used;
  mesh.instanceMatrix.needsUpdate = true;
  root.add(mesh);
}

function addFences(terrain: TerrainData, root: Group): void {
  const wood = new MeshStandardMaterial({ map: makeAlbedo('plank', 2), roughness: 0.78 });
  const cliffy = terrain.level.index === 3 || terrain.level.biome === 'canyon' || terrain.level.index === 10;
  if (!cliffy && terrain.level.index !== 2) return;
  for (let i = 4; i < terrain.points.length - 4; i += 5) {
    const p = terrain.points[i];
    if (p.surface === 'wood') continue;
    const side = terrain.level.biome === 'canyon' ? 1 : i % 10 < 5 ? 1 : -1;
    const x = p.x + Math.cos(p.heading) * (p.width * 0.5 + 0.7) * side;
    const z = p.z - Math.sin(p.heading) * (p.width * 0.5 + 0.7) * side;
    const sample = sampleTerrain(terrain, x, z);
    const post = new Mesh(new BoxGeometry(0.12, 0.95, 0.12), wood);
    post.position.set(x, sample.height + 0.48, z);
    post.castShadow = true;
    root.add(post);
    if (i + 5 < terrain.points.length) {
      const n = terrain.points[i + 5];
      const x2 = n.x + Math.cos(n.heading) * (n.width * 0.5 + 0.7) * side;
      const z2 = n.z - Math.sin(n.heading) * (n.width * 0.5 + 0.7) * side;
      const rail = new Mesh(new BoxGeometry(0.08, 0.08, Math.hypot(x2 - x, z2 - z)), wood);
      rail.position.set((x + x2) * 0.5, sample.height + 0.78, (z + z2) * 0.5);
      rail.lookAt(x2, sample.height + 0.78, z2);
      root.add(rail);
    }
  }
}

function addBridges(terrain: TerrainData, root: Group): void {
  const plank = new MeshStandardMaterial({ map: makeAlbedo('plank', 6), roughness: 0.7 });
  const beam = new MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
  for (const b of terrain.bridges) {
    const deck = new Mesh(new BoxGeometry(b.width, 0.18, b.length), plank);
    deck.position.set(b.x, b.y + 0.02, b.z);
    deck.rotation.y = b.heading;
    deck.castShadow = true;
    deck.receiveShadow = true;
    root.add(deck);
    for (const sx of [-1, 1]) {
      const rail = new Mesh(new BoxGeometry(0.1, 0.55, b.length), beam);
      const ox = Math.cos(b.heading) * (b.width * 0.5 - 0.08) * sx;
      const oz = -Math.sin(b.heading) * (b.width * 0.5 - 0.08) * sx;
      rail.position.set(b.x + ox, b.y + 0.38, b.z + oz);
      rail.rotation.y = b.heading;
      root.add(rail);
    }
    const water = new Mesh(
      new PlaneGeometry(b.width + 10, b.length + 6),
      new MeshStandardMaterial({ color: 0x2c5a66, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.82 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.rotation.z = -b.heading;
    water.position.set(b.x, b.y - 4.6, b.z);
    root.add(water);
  }
}

function addWaters(terrain: TerrainData, root: Group): void {
  for (const w of terrain.waters) {
    const mesh = new Mesh(
      new PlaneGeometry(w.radius * 1.6, w.radius * 1.15),
      new MeshStandardMaterial({
        color: 0x2f6470,
        roughness: 0.12,
        metalness: 0.42,
        transparent: true,
        opacity: 0.78,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(w.x, w.level, w.z);
    root.add(mesh);
  }
}

function addArch(
  x: number,
  y: number,
  z: number,
  heading: number,
  color: number,
  banners: Mesh[],
  root: Group,
): void {
  const postMat = new MeshStandardMaterial({ color: 0x5a4030, roughness: 0.7 });
  const cloth = new MeshStandardMaterial({ color, roughness: 0.55, side: DoubleSide });
  const postH = 6.8;
  for (const sx of [-1, 1]) {
    const post = new Mesh(new CylinderGeometry(0.12, 0.14, postH, 8), postMat);
    post.position.set(x + Math.cos(heading) * 3.3 * sx, y + postH * 0.5, z - Math.sin(heading) * 3.3 * sx);
    post.castShadow = true;
    root.add(post);
  }
  const beam = new Mesh(new BoxGeometry(6.8, 0.18, 0.18), postMat);
  beam.position.set(x, y + postH - 0.08, z);
  beam.rotation.y = heading;
  root.add(beam);
  const banner = new Mesh(new PlaneGeometry(1.45, 0.9), cloth);
  banner.position.set(x, y + postH - 1.15, z);
  banner.rotation.y = heading;
  root.add(banner);
  banners.push(banner);
}

function addMountains(terrain: TerrainData, root: Group): void {
  const mid = pointAlong(terrain, 0.5);
  const colors = terrain.level.biome === 'snow'
    ? [0x8aa0ae, 0xc5d2da, 0x6e8490]
    : terrain.level.biome === 'canyon'
      ? [0x8a4a32, 0xa85a38, 0x6e3a28]
      : [0x5a6e58, 0x6e7e62, 0x4a5a4c];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 380 + (i % 3) * 40;
    const h = 64 + (i % 5) * 16;
    const peak = new Mesh(
      new ConeGeometry(40 + (i % 4) * 10, h, 7),
      new MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.95, flatShading: true }),
    );
    peak.position.set(mid.x + Math.cos(a) * r, h * 0.18 - 6, mid.z + Math.sin(a) * r);
    root.add(peak);
  }
}

export function buildWorld(level: LevelDef, terrain: TerrainData): WorldVisual {
  const root = new Group();
  root.add(buildBackgroundMesh(terrain));
  root.add(buildTerrainMesh(terrain));
  root.add(buildTrailRibbon(terrain));
  scatterTrees(terrain, root);
  scatterRocks(terrain, root);
  addFences(terrain, root);
  addBridges(terrain, root);
  addWaters(terrain, root);
  addMountains(terrain, root);

  const banners: Mesh[] = [];
  const startP = pointAlong(terrain, 0.02);
  const startSample = sampleTerrain(terrain, startP.x, startP.z);
  addArch(startP.x, startSample.height, startP.z, startP.heading, 0x3d6b45, banners, root);

  const checkpoints = checkpointTs(level).map((t) => {
    const p = pointAlong(terrain, t);
    const s = sampleTerrain(terrain, p.x, p.z);
    addArch(p.x, s.height, p.z, p.heading, 0xd4a24a, banners, root);
    return { t, x: p.x, z: p.z, y: s.height, heading: p.heading };
  });

  const finishP = pointAlong(terrain, 0.985);
  const finishS = sampleTerrain(terrain, finishP.x, finishP.z);
  addArch(finishP.x, finishS.height, finishP.z, finishP.heading, 0xc45a32, banners, root);
  const gantry = new Mesh(
    new BoxGeometry(8.2, 0.28, 0.4),
    new MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.45 }),
  );
  gantry.position.set(finishP.x, finishS.height + 7.05, finishP.z);
  gantry.rotation.y = finishP.heading;
  root.add(gantry);

  const coins: Mesh[] = [];
  const coinMat = new MeshStandardMaterial({ color: 0xe0b040, metalness: 0.7, roughness: 0.28, emissive: 0x6a4a10, emissiveIntensity: 0.25 });
  for (let i = 0; i < level.coinCount; i++) {
    const t = 0.08 + (i / level.coinCount) * 0.84;
    const p = pointAlong(terrain, t);
    const side = ((i % 3) - 1) * 1.3;
    const x = p.x + Math.cos(p.heading) * side;
    const z = p.z - Math.sin(p.heading) * side;
    const s = sampleTerrain(terrain, x, z);
    const coin = new Mesh(new CylinderGeometry(0.38, 0.38, 0.08, 14), coinMat);
    coin.rotation.x = Math.PI / 2;
    coin.position.set(x, s.height + 1.15, z);
    coin.castShadow = true;
    root.add(coin);
    coins.push(coin);
  }

  const boosts: Mesh[] = [];
  const boostMat = new MeshStandardMaterial({ color: 0xd4652a, roughness: 0.4, metalness: 0.3 });
  for (let i = 0; i < level.boostCount; i++) {
    const t = 0.16 + (i / Math.max(1, level.boostCount)) * 0.7;
    const p = pointAlong(terrain, t);
    const s = sampleTerrain(terrain, p.x, p.z);
    const can = new Mesh(new CylinderGeometry(0.28, 0.28, 0.55, 10), boostMat);
    can.position.set(p.x, s.height + 0.4, p.z);
    can.castShadow = true;
    root.add(can);
    boosts.push(can);
  }

  const start = { x: startP.x, z: startP.z, y: startSample.height, heading: startP.heading };
  const finish = { x: finishP.x, z: finishP.z, y: finishS.height, heading: finishP.heading };
  return { root, coins, boosts, banners, checkpoints, finish, start };
}

export function flapBanners(banners: Mesh[], time: number): void {
  for (let i = 0; i < banners.length; i++) {
    banners[i].rotation.z = Math.sin(time * 2.4 + i) * 0.18;
  }
}

export function spinPickups(coins: Mesh[], boosts: Mesh[], time: number): void {
  for (const c of coins) {
    if (!c.visible) continue;
    c.rotation.z = time * 2.2;
    c.position.y += Math.sin(time * 3 + c.position.x) * 0.002;
  }
  for (const b of boosts) {
    if (!b.visible) continue;
    b.rotation.y = time * 1.4;
  }
}

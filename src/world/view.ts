import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hash01 } from "../engine/math";
import type { Snapshot } from "../engine/session";
import type { SkyParams } from "../engine/sky";
import { type Building, type CityData, type District } from "./city";

const ROAD_SLOTS = 20;

function windowTexture(glass: string, lit: string, threshold: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.fillStyle = glass;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 5; y < 128; y += 16) {
    for (let x = 5; x < 128; x += 14) {
      ctx.fillStyle = hash01(x, y) > threshold ? lit : "#091018";
      ctx.fillRect(x, y, 8, 9);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function signTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  if (!ctx) return tex;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = "700 68px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 68);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function scaledBox(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * Math.max(1, w / 5.5), uv.getY(i) * Math.max(1, h / 4.5));
  }
  return geo;
}

function paint(geo: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

function wedge(length: number, width: number, height: number): THREE.BufferGeometry {
  const hw = width / 2;
  // Slope faces up. Sides and the lip face outward. No floor, so the street stays visible beside the jump.
  const verts = [
    -hw, 0, 0, -hw, height, length, hw, height, length,
    -hw, 0, 0, hw, height, length, hw, 0, 0,
    -hw, 0, 0, -hw, 0, length, -hw, height, length,
    hw, 0, 0, hw, height, length, hw, 0, length,
    -hw, 0, length, hw, 0, length, hw, height, length,
    -hw, 0, length, hw, height, length, -hw, height, length,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

const DISTRICT_LOOK: Record<District, { glass: string; lit: string; threshold: number; emissive: number }> = {
  downtown: { glass: "#1a3148", lit: "#ffd2a8", threshold: 0.38, emissive: 0xffc89a },
  neon: { glass: "#1a0a24", lit: "#ff4ad8", threshold: 0.28, emissive: 0xff2bd6 },
  docks: { glass: "#3a2a22", lit: "#ffb15a", threshold: 0.55, emissive: 0xff9a3c },
  midtown: { glass: "#243044", lit: "#ffe0b0", threshold: 0.45, emissive: 0xffd7a1 },
  shop: { glass: "#240818", lit: "#7af6ff", threshold: 0.22, emissive: 0x3df0ff },
  skyline: { glass: "#16304a", lit: "#d5ecff", threshold: 0.5, emissive: 0xb7d7ff },
};

export interface WorldView {
  update: (time: number, snap: Snapshot) => void;
}

export function createWorld(
  scene: THREE.Scene,
  city: CityData,
  sun: THREE.DirectionalLight,
  hemi: THREE.HemisphereLight,
  renderer: THREE.WebGLRenderer,
): WorldView {
  const roads = Array.from({ length: ROAD_SLOTS }, () => new THREE.Vector4(9999, 9999, 9999, 9999));
  city.roads.slice(0, ROAD_SLOTS).forEach((road, index) => {
    roads[index].set(road.minX, road.minZ, road.maxX, road.maxZ);
  });
  const parks = [new THREE.Vector4(9999, 9999, 9999, 9999), new THREE.Vector4(9999, 9999, 9999, 9999)];
  city.parks.slice(0, 2).forEach((park, index) => parks[index].set(park.minX, park.minZ, park.maxX, park.maxZ));

  const groundMat = new THREE.ShaderMaterial({
    uniforms: {
      uRoads: { value: roads },
      uParks: { value: parks },
      uSand: { value: city.sandZ },
      uWater: { value: city.waterZ },
      uNight: { value: 0 },
      uGolden: { value: 1 },
      uFog: { value: new THREE.Color(0xffc9a0) },
      uCam: { value: new THREE.Vector2() },
    },
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vW = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vW;
      uniform vec4 uRoads[20];
      uniform vec4 uParks[2];
      uniform float uSand;
      uniform float uWater;
      uniform float uNight;
      uniform float uGolden;
      uniform vec3 uFog;
      uniform vec2 uCam;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        float a = hash(i); float b = hash(i+vec2(1.0,0.0));
        float c = hash(i+vec2(0.0,1.0)); float d = hash(i+vec2(1.0,1.0));
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
      }
      void main() {
        vec2 p = vW.xz;
        float n = noise(p * 0.08);
        vec3 col = vec3(0.33, 0.30, 0.28) + (n - 0.5) * 0.04;
        if (p.x < -112.0 && p.y > 84.0 && p.y < uWater) col = vec3(0.42, 0.40, 0.38);
        for (int i = 0; i < 2; i++) {
          vec4 park = uParks[i];
          if (p.x > park.x && p.x < park.z && p.y > park.y && p.y < park.w) {
            col = mix(vec3(0.16, 0.42, 0.24), vec3(0.28, 0.55, 0.22), n);
          }
        }
        if (p.y > uSand && p.y < uWater + 8.0) {
          float wet = smoothstep(uWater - 10.0, uWater + 2.0, p.y);
          vec3 sand = mix(vec3(0.86, 0.74, 0.48), vec3(0.62, 0.48, 0.32), wet);
          col = sand + (n - 0.5) * 0.06;
        }
        float roadHits = 0.0;
        float sidewalk = 0.0;
        float lane = 0.0;
        for (int i = 0; i < 20; i++) {
          vec4 r = uRoads[i];
          bool inRoad = p.x >= r.x && p.x <= r.z && p.y >= r.y && p.y <= r.w;
          bool near = p.x >= r.x - 3.1 && p.x <= r.z + 3.1 && p.y >= r.y - 3.1 && p.y <= r.w + 3.1;
          if (near && !inRoad) sidewalk = 1.0;
          if (!inRoad) continue;
          roadHits += 1.0;
          bool vertical = (r.w - r.y) > (r.z - r.x);
          float cx = (r.x + r.z) * 0.5;
          float cz = (r.y + r.w) * 0.5;
          if (vertical && abs(p.x - cx) < 0.14 && fract(p.y * 0.09) > 0.48) lane = 1.0;
          if (!vertical && abs(p.y - cz) < 0.14 && fract(p.x * 0.09) > 0.48) lane = 1.0;
        }
        if (sidewalk > 0.5 && roadHits < 0.5 && p.y < uSand) col = vec3(0.62, 0.58, 0.54);
        if (roadHits > 0.5) {
          col = vec3(0.16, 0.16, 0.18);
          if (roadHits > 1.5) {
            float zebra = step(0.5, fract((p.x + p.y) * 0.42));
            col = mix(col, vec3(0.78, 0.78, 0.8), zebra * 0.85);
          } else if (lane > 0.5) {
            col = vec3(0.92, 0.84, 0.45);
          }
          float edge = 0.0;
          col = mix(col, vec3(0.05, 0.05, 0.06), edge);
        }
        col *= mix(1.0, 0.42, uNight);
        col += vec3(0.05, 0.02, 0.0) * uGolden * (1.0 - uNight);
        float fog = smoothstep(80.0, 330.0, length(p - uCam));
        col = mix(col, uFog, fog);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 480), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, 5);
  ground.receiveShadow = true;
  scene.add(ground);

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uNight: { value: 0 },
      uGolden: { value: 1 },
      uCam: { value: new THREE.Vector3() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vW;
      varying vec3 vN;
      void main() {
        vec3 pos = position;
        float w = sin(pos.x * 0.08 + uTime * 1.3) * 0.28 + sin(pos.y * 0.06 - uTime * 0.9) * 0.22;
        pos.z += w;
        vec4 world = modelMatrix * vec4(pos, 1.0);
        vW = world.xyz;
        float dx = cos(pos.x * 0.08 + uTime * 1.3) * 0.08;
        float dy = cos(pos.y * 0.06 - uTime * 0.9) * 0.06;
        vN = normalize(mat3(modelMatrix) * vec3(-dx, -dy, 1.0));
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vW;
      varying vec3 vN;
      uniform vec3 uSun;
      uniform float uNight;
      uniform float uGolden;
      uniform vec3 uCam;
      void main() {
        vec3 viewDir = normalize(uCam - vW);
        float fres = pow(1.0 - max(dot(viewDir, normalize(vN)), 0.0), 3.0);
        vec3 deep = mix(vec3(0.02, 0.28, 0.42), vec3(0.01, 0.04, 0.12), uNight);
        vec3 shallow = mix(vec3(0.15, 0.72, 0.78), vec3(0.05, 0.18, 0.32), uNight);
        vec3 col = mix(deep, shallow, fres);
        float spec = pow(max(dot(reflect(-normalize(uSun), normalize(vN)), viewDir), 0.0), 48.0);
        col += vec3(1.0, 0.72, 0.4) * spec * (0.35 + uGolden);
        float neon = sin(vW.x * 0.21 + vW.z * 0.05) * 0.5 + 0.5;
        col += mix(vec3(1.0, 0.15, 0.65), vec3(0.2, 0.9, 1.0), neon) * uNight * fres * 0.45;
        gl_FragColor = vec4(col, 0.92);
      }
    `,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(540, 180, 70, 28), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.12, city.waterZ + 86);
  scene.add(water);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color() },
      uNight: { value: 0 },
      uGolden: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform vec3 uSun;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uBottom;
      uniform float uNight;
      uniform float uGolden;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = mix(uBottom, uHorizon, smoothstep(-0.12, 0.12, h));
        col = mix(col, uTop, smoothstep(0.0, 0.65, h));
        float sunDot = max(dot(dir, normalize(uSun)), 0.0);
        float disc = smoothstep(0.9986, 0.9995, sunDot);
        float glow = pow(sunDot, 18.0);
        vec3 sunCol = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.48, 0.18), max(uGolden, smoothstep(0.2, 0.0, uSun.y)));
        col += sunCol * (disc * 2.4 + glow * 0.65) * (1.0 - uNight * 0.85);
        float star = step(0.9978, hash(floor(dir * 240.0)));
        col += vec3(0.85, 0.9, 1.0) * star * uNight * smoothstep(0.02, 0.35, h);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 28, 18), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  const materials = new Map<District, THREE.MeshStandardMaterial>();
  const ensureMat = (district: District, windows: boolean) => {
    const key = district;
    const existing = materials.get(key);
    if (existing && windows) return existing;
    const look = DISTRICT_LOOK[district];
    const map = windows ? windowTexture(look.glass, look.lit, look.threshold) : null;
    const mat = new THREE.MeshStandardMaterial({
      color: windows ? 0xffffff : look.emissive,
      emissive: new THREE.Color(look.emissive),
      emissiveIntensity: windows ? 0.85 : 0.15,
      roughness: windows ? 0.38 : 0.55,
      metalness: windows ? 0.42 : 0.7,
    });
    if (map) {
      mat.map = map;
      mat.emissiveMap = map;
    }
    if (windows) materials.set(key, mat);
    return mat;
  };

  const placeBuilding = (building: Building) => {
    const w = building.maxX - building.minX;
    const d = building.maxZ - building.minZ;
    const windows = building.style === "tower" || building.style === "shop" || building.style === "skyline";
    const mat = ensureMat(building.district, windows);
    const mesh = new THREE.Mesh(windows ? scaledBox(w, building.height, d) : new THREE.BoxGeometry(w, building.height, d), mat);
    mesh.position.set((building.minX + building.maxX) / 2, building.height / 2, (building.minZ + building.maxZ) / 2);
    mesh.castShadow = building.solid && building.height > 8;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  for (const building of city.buildings) placeBuilding(building);

  for (const sign of city.signs) {
    const mat = new THREE.MeshStandardMaterial({
      map: signTexture(sign.text, sign.bg, sign.fg),
      emissive: new THREE.Color(sign.fg),
      emissiveMap: signTexture(sign.text, "#000000", sign.fg),
      emissiveIntensity: 2.4,
      roughness: 0.32,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sign.w, sign.h), mat);
    mesh.position.set(sign.x, sign.y, sign.z);
    if (sign.face === "nz") mesh.rotation.y = Math.PI;
    if (sign.face === "px") mesh.rotation.y = Math.PI / 2;
    if (sign.face === "nx") mesh.rotation.y = -Math.PI / 2;
    scene.add(mesh);
  }

  const trunk = paint(new THREE.CylinderGeometry(0.16, 0.28, 4.4, 5), new THREE.Color(0x6b4428));
  trunk.translate(0, 2.2, 0);
  const parts: THREE.BufferGeometry[] = [trunk];
  for (let i = 0; i < 6; i += 1) {
    const frond = paint(new THREE.ConeGeometry(0.28, 2.5, 4), new THREE.Color(0x1f8f4e));
    frond.translate(0, 1.15, 0);
    frond.rotateZ(Math.PI / 2.35);
    frond.rotateY((i / 6) * Math.PI * 2);
    frond.translate(0, 4.3, 0);
    parts.push(frond);
  }
  const palmGeo = mergeGeometries(parts, false);
  const palms = city.props.filter((prop) => prop.kind === "palm");
  if (palmGeo && palms.length) {
    const mesh = new THREE.InstancedMesh(
      palmGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 }),
      palms.length,
    );
    const dummy = new THREE.Object3D();
    palms.forEach((palm, index) => {
      dummy.position.set(palm.x, 0, palm.z);
      dummy.rotation.y = palm.rot;
      dummy.scale.setScalar(palm.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }

  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1c2, emissive: 0xffc56a, emissiveIntensity: 1.6, roughness: 0.3 });
  for (const lamp of city.props.filter((prop) => prop.kind === "lamp")) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 4.2, 5),
      new THREE.MeshStandardMaterial({ color: 0x2a2c33, metalness: 0.7, roughness: 0.35 }),
    );
    pole.position.set(lamp.x, 2.1, lamp.z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), bulbMat);
    bulb.position.set(lamp.x, 4.25, lamp.z);
    scene.add(pole, bulb);
  }
  for (const shade of city.props.filter((prop) => prop.kind === "umbrella")) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5), new THREE.MeshStandardMaterial({ color: 0x222 }));
    pole.position.set(shade.x, 0.8, shade.z);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.45, 8), new THREE.MeshStandardMaterial({ color: indexColor(shade.x), roughness: 0.5 }));
    top.position.set(shade.x, 1.7, shade.z);
    scene.add(pole, top);
  }

  const rampMat = new THREE.MeshStandardMaterial({
    color: 0x6d7582,
    roughness: 0.62,
    metalness: 0.18,
    emissive: 0xffb703,
    emissiveIntensity: 0.18,
    side: THREE.DoubleSide,
  });
  for (const ramp of city.ramps) {
    const mesh = new THREE.Mesh(wedge(ramp.length, ramp.width, ramp.height), rampMat);
    mesh.position.set(ramp.x, 0.02, ramp.z);
    mesh.rotation.y = Math.atan2(ramp.dirX, ramp.dirZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd8c7a2, roughness: 0.8 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(12, 0.45, 84), deckMat);
  pier.position.set(0, 0.4, 120);
  pier.receiveShadow = true;
  scene.add(pier);
  for (let z = 88; z <= 156; z += 14) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x6d5a48 }));
    pylon.position.set(0, -0.4, z);
    scene.add(pylon);
  }
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(5.5, 0.18, 8, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xff2bd6, emissive: 0xff2bd6, emissiveIntensity: 1.8, roughness: 0.3 }),
  );
  arch.position.set(0, 5.2, 92);
  arch.rotation.y = Math.PI;
  scene.add(arch);

  const dock = new THREE.Mesh(
    new THREE.BoxGeometry(82, 0.35, 30),
    new THREE.MeshStandardMaterial({ color: 0x8d8580, roughness: 0.86, metalness: 0.08 }),
  );
  dock.position.set(-152, 0.2, 99);
  dock.receiveShadow = true;
  scene.add(dock);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 28, 6), new THREE.MeshStandardMaterial({ color: 0xd7dde8, metalness: 0.8, roughness: 0.25 }));
  mast.position.set(-25, 14, -25);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0xff2244, emissiveIntensity: 2 }));
  beacon.position.set(-25, 28.2, -25);
  scene.add(mast, beacon);

  const neonA = new THREE.PointLight(0xff2bd6, 0, 36, 1.6);
  neonA.position.set(120, 7, -30);
  const neonB = new THREE.PointLight(0x3df0ff, 0, 32, 1.6);
  neonB.position.set(70, 5, 64);
  const neonC = new THREE.PointLight(0xff8a3c, 0, 28, 1.6);
  neonC.position.set(-40, 6, -70);
  scene.add(neonA, neonB, neonC);

  return {
    update(time, snap) {
      const skyState: SkyParams = snap.sky;
      sky.position.set(snap.player.x, 0, snap.player.z);
      (skyMat.uniforms.uSun.value as THREE.Vector3).set(skyState.sunDir.x, skyState.sunDir.y, skyState.sunDir.z);
      (skyMat.uniforms.uTop.value as THREE.Color).setRGB(skyState.skyTop.r, skyState.skyTop.g, skyState.skyTop.b);
      (skyMat.uniforms.uHorizon.value as THREE.Color).setRGB(skyState.skyHorizon.r, skyState.skyHorizon.g, skyState.skyHorizon.b);
      (skyMat.uniforms.uBottom.value as THREE.Color).setRGB(skyState.skyBottom.r, skyState.skyBottom.g, skyState.skyBottom.b);
      skyMat.uniforms.uNight.value = skyState.night;
      skyMat.uniforms.uGolden.value = skyState.golden;
      waterMat.uniforms.uTime.value = time;
      (waterMat.uniforms.uSun.value as THREE.Vector3).set(skyState.sunDir.x, Math.max(0.05, skyState.sunDir.y), skyState.sunDir.z);
      waterMat.uniforms.uNight.value = skyState.night;
      waterMat.uniforms.uGolden.value = skyState.golden;
      (waterMat.uniforms.uCam.value as THREE.Vector3).set(snap.player.x, 8, snap.player.z);
      groundMat.uniforms.uNight.value = skyState.night;
      groundMat.uniforms.uGolden.value = skyState.golden;
      (groundMat.uniforms.uFog.value as THREE.Color).setRGB(skyState.fog.r, skyState.fog.g, skyState.fog.b);
      (groundMat.uniforms.uCam.value as THREE.Vector2).set(snap.player.x, snap.player.z);
      const fog = scene.fog as THREE.Fog;
      fog.color.setRGB(skyState.fog.r, skyState.fog.g, skyState.fog.b);
      fog.near = skyState.fogNear;
      fog.far = skyState.fogFar;
      for (const mat of materials.values()) mat.emissiveIntensity = 0.55 + skyState.night * 1.7 + skyState.golden * 0.25;
      bulbMat.emissiveIntensity = 0.4 + skyState.night * 2.4;
      const glow = skyState.night * 8 + skyState.golden * 1.5;
      neonA.intensity = glow;
      neonB.intensity = glow * 0.8;
      neonC.intensity = glow * 0.55;
      const dir = skyState.sunDir.y > 0.05 ? skyState.sunDir : { x: 0.25, y: 0.72, z: -0.35 };
      sun.position.set(snap.player.x + dir.x * 70, dir.y * 80 + 10, snap.player.z + dir.z * 70);
      sun.target.position.set(snap.player.x, 0, snap.player.z);
      sun.intensity = skyState.sunDir.y > 0 ? 0.45 + skyState.sunDir.y * 1.45 : 0.16;
      sun.color.setRGB(skyState.sunColor.r, skyState.sunColor.g, skyState.sunColor.b);
      hemi.color.setRGB(skyState.hemiSky.r, skyState.hemiSky.g, skyState.hemiSky.b);
      hemi.groundColor.setRGB(skyState.hemiGround.r, skyState.hemiGround.g, skyState.hemiGround.b);
      hemi.intensity = 0.35 + (1 - skyState.night) * 0.4;
      renderer.toneMappingExposure = skyState.exposure;
      (beacon.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 + Math.abs(Math.sin(time * 3)) * 1.6;
    },
  };
}

function indexColor(x: number): number {
  const palette = [0xff4f8b, 0x3df0ff, 0xffd23f, 0xff6a3d];
  return palette[Math.abs(Math.round(x / 30)) % palette.length];
}

import {
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from 'three';
import type { LevelDef } from '../sim/levels';

export interface Atmosphere {
  sun: DirectionalLight;
  hemi: HemisphereLight;
  sky: Mesh;
  sunDir: Vector3;
}

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDir = normalize(world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 ground;
uniform vec3 sunColor;
uniform vec3 sunDir;
void main() {
  float h = vDir.y;
  vec3 col = mix(horizon, zenith, smoothstep(0.02, 0.62, h));
  col = mix(ground, col, smoothstep(-0.18, 0.08, h));
  float sun = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 280.0);
  float glow = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 8.0);
  col += sunColor * sun * 1.4;
  col += sunColor * glow * 0.18;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function applyRendererLook(renderer: WebGLRenderer): void {
  renderer.shadowMap.enabled = true;
  renderer.toneMappingExposure = 1.22;
  renderer.setClearColor(0x9eb8cc, 1);
}

export function createAtmosphere(scene: Scene, sky: LevelDef['sky']): Atmosphere {
  const sunDir = new Vector3(0.46, 0.72, 0.38).normalize();
  const mat = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new Color(sky.zenith) },
      horizon: { value: new Color(sky.horizon) },
      ground: { value: new Color(0x6d7a58) },
      sunColor: { value: new Color(sky.sun) },
      sunDir: { value: sunDir.clone() },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
  });
  const dome = new Mesh(new SphereGeometry(900, 32, 20), mat);
  dome.frustumCulled = false;
  scene.add(dome);

  scene.fog = new FogExp2(sky.fog, 0.0024);
  scene.background = new Color(sky.horizon);

  const hemi = new HemisphereLight(0xd8ecff, 0x7a6844, 1.05);
  scene.add(hemi);

  const sun = new DirectionalLight(sky.sun, Math.max(1.55, sky.sunIntensity + 0.35));
  sun.position.copy(sunDir.clone().multiplyScalar(120));
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 260;
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  scene.add(sun.target);

  return { sun, hemi, sky: dome, sunDir };
}

export function followSun(atmo: Atmosphere, x: number, y: number, z: number): void {
  atmo.sun.target.position.set(x, y, z);
  atmo.sun.position.set(x + atmo.sunDir.x * 90, y + atmo.sunDir.y * 90, z + atmo.sunDir.z * 90);
  atmo.sky.position.set(x, 0, z);
}

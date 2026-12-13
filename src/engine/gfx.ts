import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

export interface Gfx {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  bloom: { strength: number } | null;
  render: () => void;
  resize: () => void;
}

export function createGfx(host: HTMLElement, camera: THREE.PerspectiveCamera): Gfx {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id = "game";
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffc9a0, 90, 340);
  scene.background = new THREE.Color(0x070014);

  const hemi = new THREE.HemisphereLight(0xc5dcff, 0x3a2918, 0.62);
  const amb = new THREE.AmbientLight(0xfff2e4, 0.18);
  const sun = new THREE.DirectionalLight(0xfff0d4, 1.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 160;
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0004;
  scene.add(hemi, amb, sun, sun.target);

  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.38, 0.42, 0.84);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch {
    composer = null;
    bloom = null;
  }

  const resize = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    composer?.setSize(width, height);
  };
  window.addEventListener("resize", resize);

  return {
    renderer,
    scene,
    sun,
    hemi,
    bloom,
    render: () => {
      if (composer && bloom) {
        try {
          composer.render();
          return;
        } catch {
          composer = null;
        }
      }
      renderer.render(scene, camera);
    },
    resize,
  };
}

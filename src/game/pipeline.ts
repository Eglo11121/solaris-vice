import {
  ACESFilmicToneMapping,
  HalfFloatType,
  PCFSoftShadowMap,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FloatTargetCaps, GraphicsSettings, shouldUsePostProcessing } from '../sim/quality';

export function probeFloatTargets(renderer: WebGLRenderer): FloatTargetCaps {
  const gl = renderer.getContext() as WebGLRenderingContext | WebGL2RenderingContext;
  const is2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const floatColorBuffer = is2 ? !!gl.getExtension('EXT_color_buffer_float') : !!gl.getExtension('WEBGL_color_buffer_float');
  const halfFloatColorBuffer = is2
    ? !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
    : !!gl.getExtension('EXT_color_buffer_half_float');
  let framebufferFloatOk = false;
  const rt = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
  try {
    renderer.setRenderTarget(rt);
    renderer.clear();
    framebufferFloatOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  } catch {
    framebufferFloatOk = false;
  } finally {
    renderer.setRenderTarget(null);
    rt.dispose();
  }
  return { floatColorBuffer, halfFloatColorBuffer, framebufferFloatOk };
}

export class RendererStack {
  readonly renderer: WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private renderPass: RenderPass | null = null;
  usePost = false;
  private failed = false;

  constructor(canvas: HTMLCanvasElement, preserve: boolean) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: preserve,
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.setClearColor(0x140818, 1);
  }

  configure(scene: import('three').Scene, camera: import('three').Camera, settings: GraphicsSettings, caps: FloatTargetCaps): void {
    this.usePost = !this.failed && shouldUsePostProcessing(settings.id, caps);
    if (!this.usePost) return;
    if (!this.composer || !this.renderPass || !this.bloom) {
      try {
        this.renderPass = new RenderPass(scene, camera);
        this.bloom = new UnrealBloomPass(new Vector2(1, 1), settings.bloomStrength, settings.bloomRadius, settings.bloomThreshold);
        const output = new OutputPass();
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(this.renderPass);
        this.composer.addPass(this.bloom);
        this.composer.addPass(output);
      } catch {
        this.usePost = false;
        this.failed = true;
        this.composer = null;
      }
    } else {
      this.renderPass.scene = scene;
      this.renderPass.camera = camera;
    }
    if (this.bloom) {
      this.bloom.strength = settings.bloomStrength;
      this.bloom.radius = settings.bloomRadius;
      this.bloom.threshold = settings.bloomThreshold;
      this.bloom.enabled = settings.bloom;
    }
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer?.setSize(width, height);
    this.bloom?.resolution.set(width, height);
  }

  setExposure(value: number): void {
    this.renderer.toneMappingExposure = value;
  }

  render(scene: import('three').Scene, camera: import('three').Camera): void {
    if (this.usePost && this.composer) {
      try {
        this.composer.render();
        return;
      } catch {
        this.usePost = false;
        this.failed = true;
      }
    }
    this.renderer.render(scene, camera);
  }
}

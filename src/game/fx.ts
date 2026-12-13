import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  NormalBlending,
  Object3D,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { softParticleTexture } from './textures';

const VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (220.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = `
varying float vAlpha;
varying vec3 vColor;
uniform sampler2D uMap;
void main() {
  float m = texture2D(uMap, gl_PointCoord).a;
  if (m < 0.04 || vAlpha < 0.01) discard;
  gl_FragColor = vec4(vColor, m * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class ParticlePool {
  readonly points: Points;
  private positions: Float32Array;
  private velocities: Float32Array;
  private colors: Float32Array;
  private sizes: Float32Array;
  private alphas: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private kind: Uint8Array;
  private cursor = 0;
  readonly capacity: number;

  constructor(capacity: number, additive: boolean) {
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.velocities = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.alphas = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.kind = new Uint8Array(capacity);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(this.positions, 3));
    geo.setAttribute('aColor', new BufferAttribute(this.colors, 3));
    geo.setAttribute('aSize', new BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new BufferAttribute(this.alphas, 1));
    const mat = new ShaderMaterial({
      uniforms: { uMap: { value: softParticleTexture() } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
    });
    this.points = new Points(geo, mat);
    this.points.frustumCulled = false;
    for (let i = 0; i < capacity; i++) this.positions[i * 3 + 1] = -50;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number, kind: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    const p = i * 3;
    this.positions[p] = x;
    this.positions[p + 1] = y;
    this.positions[p + 2] = z;
    this.velocities[p] = vx;
    this.velocities[p + 1] = vy;
    this.velocities[p + 2] = vz;
    this.colors[p] = r;
    this.colors[p + 1] = g;
    this.colors[p + 2] = b;
    this.sizes[i] = size;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.alphas[i] = 1;
    this.kind[i] = kind;
  }

  update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) {
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const p = i * 3;
      const gravity = this.kind[i] === 1 ? -14 : 1.6;
      this.velocities[p + 1] += gravity * dt;
      this.positions[p] += this.velocities[p] * dt;
      this.positions[p + 1] += this.velocities[p + 1] * dt;
      this.positions[p + 2] += this.velocities[p + 2] * dt;
      const fade = Math.max(0, this.life[i] / this.maxLife[i]);
      this.alphas[i] = fade;
      if (this.kind[i] === 0) this.sizes[i] = (1.1 - fade) * 2.4;
    }
    const geo = this.points.geometry;
    (geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aAlpha') as BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aSize') as BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aColor') as BufferAttribute).needsUpdate = true;
  }
}

export class SkidPool {
  readonly mesh: InstancedMesh;
  private cursor = 0;
  private dummy = new Object3D();
  private quat = new Quaternion();
  private up = new Vector3(0, 1, 0);
  private matrix = new Matrix4();

  constructor(count: number) {
    const geo = new PlaneGeometry(0.32, 0.7);
    geo.rotateX(-Math.PI / 2);
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        void main() {
          gl_FragColor = vec4(0.02, 0.02, 0.025, 0.45);
        }
      `,
    });
    this.mesh = new InstancedMesh(geo, mat, count);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.dummy.position.set(0, -20, 0);
    this.dummy.updateMatrix();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  lay(x: number, z: number, heading: number): void {
    this.quat.setFromAxisAngle(this.up, heading);
    this.matrix.compose(this.dummy.position.set(x, 0.045, z), this.quat, this.dummy.scale.set(1, 1, 1));
    this.mesh.setMatrixAt(this.cursor, this.matrix);
    this.cursor = (this.cursor + 1) % this.mesh.count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

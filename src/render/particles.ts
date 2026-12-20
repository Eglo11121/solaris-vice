import { BufferAttribute, BufferGeometry, Points, PointsMaterial, type Scene } from 'three';

export class DustCloud {
  readonly points: Points;
  private positions: Float32Array;
  private life: Float32Array;
  private readonly max: number;

  constructor(scene: Scene, max = 180) {
    this.max = max;
    this.positions = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(this.positions, 3));
    const mat = new PointsMaterial({
      color: 0xc2b092,
      size: 0.38,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.points = new Points(geo, mat);
    scene.add(this.points);
  }

  burst(x: number, y: number, z: number, color: number, count = 4): void {
    (this.points.material as PointsMaterial).color.setHex(color);
    for (let n = 0; n < count; n++) {
      let slot = -1;
      for (let i = 0; i < this.max; i++) {
        if (this.life[i] <= 0) {
          slot = i;
          break;
        }
      }
      if (slot < 0) slot = Math.floor(Math.random() * this.max);
      this.life[slot] = 0.45 + Math.random() * 0.35;
      this.positions[slot * 3] = x + (Math.random() - 0.5) * 0.8;
      this.positions[slot * 3 + 1] = y + Math.random() * 0.3;
      this.positions[slot * 3 + 2] = z + (Math.random() - 0.5) * 0.8;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -999;
        continue;
      }
      this.life[i] -= dt;
      this.positions[i * 3 + 1] += dt * 0.8;
    }
    (this.points.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }
}

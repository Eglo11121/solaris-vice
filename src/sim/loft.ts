export interface LoftSection {
  z: number;
  /** Right-side profile from the underbody center, out around the sill, up to the roof center. x >= 0. */
  ring: Array<[number, number]>;
}

export interface LoftMesh {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

function ringStride(points: number): number {
  return points * 2 - 2;
}

/** Closed lofted hull. Winding is flipped so the widest vertex normal points outward (+X). */
export function buildLoft(sections: LoftSection[]): LoftMesh {
  if (sections.length < 2) throw new Error('loft needs two sections');
  const n = sections[0].ring.length;
  if (n < 4) throw new Error('loft ring is too small');
  for (const section of sections) {
    if (section.ring.length !== n) throw new Error('loft rings must match');
  }
  const stride = ringStride(n);
  const vertCount = sections.length * stride;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  sections.forEach((section, si) => {
    const verts: Array<[number, number]> = [];
    for (const p of section.ring) verts.push([p[0], p[1]]);
    for (let i = n - 2; i >= 1; i--) verts.push([-section.ring[i][0], section.ring[i][1]]);
    for (let i = 0; i < stride; i++) {
      const o = (si * stride + i) * 3;
      positions[o] = verts[i][0];
      positions[o + 1] = verts[i][1];
      positions[o + 2] = section.z;
      const u = (si * stride + i) * 2;
      uvs[u] = i / stride;
      uvs[u + 1] = si / (sections.length - 1);
    }
  });

  const sideQuads = (sections.length - 1) * stride;
  const capTris = (stride - 2) * 2;
  const indices = new Uint32Array(sideQuads * 6 + capTris * 3);
  let k = 0;
  for (let s = 0; s < sections.length - 1; s++) {
    for (let i = 0; i < stride; i++) {
      const i2 = (i + 1) % stride;
      const a = s * stride + i;
      const b = s * stride + i2;
      const c = (s + 1) * stride + i2;
      const d = (s + 1) * stride + i;
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = a;
      indices[k++] = c;
      indices[k++] = d;
    }
  }
  for (let i = 1; i < stride - 1; i++) {
    indices[k++] = 0;
    indices[k++] = i;
    indices[k++] = i + 1;
  }
  const last = (sections.length - 1) * stride;
  for (let i = 1; i < stride - 1; i++) {
    indices[k++] = last;
    indices[k++] = last + i + 1;
    indices[k++] = last + i;
  }

  const normals = new Float32Array(vertCount * 3);
  const accumulate = () => {
    normals.fill(0);
    for (let t = 0; t < indices.length; t += 3) {
      const ia = indices[t];
      const ib = indices[t + 1];
      const ic = indices[t + 2];
      const ax = positions[ia * 3];
      const ay = positions[ia * 3 + 1];
      const az = positions[ia * 3 + 2];
      const bx = positions[ib * 3] - ax;
      const by = positions[ib * 3 + 1] - ay;
      const bz = positions[ib * 3 + 2] - az;
      const cx = positions[ic * 3] - ax;
      const cy = positions[ic * 3 + 1] - ay;
      const cz = positions[ic * 3 + 2] - az;
      const nx = by * cz - bz * cy;
      const ny = bz * cx - bx * cz;
      const nz = bx * cy - by * cx;
      for (const idx of [ia, ib, ic]) {
        normals[idx * 3] += nx;
        normals[idx * 3 + 1] += ny;
        normals[idx * 3 + 2] += nz;
      }
    }
  };
  accumulate();

  let maxX = -Infinity;
  let maxI = 0;
  const mid = Math.floor(sections.length / 2) * stride;
  for (let i = mid; i < mid + stride; i++) {
    if (positions[i * 3] > maxX) {
      maxX = positions[i * 3];
      maxI = i;
    }
  }
  if (normals[maxI * 3] < 0) {
    for (let t = 0; t < indices.length; t += 3) {
      const tmp = indices[t + 1];
      indices[t + 1] = indices[t + 2];
      indices[t + 2] = tmp;
    }
    accumulate();
  }

  for (let i = 0; i < vertCount; i++) {
    const nx = normals[i * 3];
    const ny = normals[i * 3 + 1];
    const nz = normals[i * 3 + 2];
    const len = Math.hypot(nx, ny, nz) || 1;
    normals[i * 3] = nx / len;
    normals[i * 3 + 1] = ny / len;
    normals[i * 3 + 2] = nz / len;
  }
  return { positions, normals, uvs, indices };
}

export function profile(
  bottom: number,
  sillX: number,
  beltX: number,
  beltY: number,
  shoulderX: number,
  shoulderY: number,
  roofY: number,
): Array<[number, number]> {
  return [
    [0.02, bottom],
    [sillX * 0.78, bottom + 0.015],
    [sillX, bottom + 0.09],
    [beltX, beltY],
    [shoulderX, shoulderY],
    [Math.max(0.08, shoulderX * 0.45), roofY],
    [0.02, roofY],
  ];
}

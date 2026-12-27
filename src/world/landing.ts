import * as THREE from 'three';

const known = new WeakMap<THREE.BufferGeometry, THREE.Vector3>();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Vector3();

/** Où un insecte se pose sur cette plante : la face la plus haute qui regarde le ciel, sans rien au-dessus. */
export function landingOn(geometry: THREE.BufferGeometry): THREE.Vector3 {
  const seen = known.get(geometry);
  if (seen) return seen;
  const at = geometry.attributes.position as THREE.BufferAttribute, faces: { x: number; y: number; z: number; flat: number }[] = [];
  const corners = (f: number) => [A, B, C].forEach((v, k) => v.fromBufferAttribute(at, f * 3 + k));
  const count = at.count / 3;
  for (let f = 0; f < count; f++) {
    corners(f);
    N.subVectors(B, A).cross(M.subVectors(C, A));
    const area = N.length() / 2, flat = Math.abs(N.y) / (area * 2 || 1);
    if (area < (flat > 0.9 ? 0.00008 : 0.0006) || flat < 0.55) continue;
    M.copy(A).add(B).add(C).divideScalar(3);
    faces.push({ x: M.x, y: M.y, z: M.z, flat });
  }
  // Une face bien à plat vaut mieux qu'une autre un peu plus haute.
  faces.sort((a, b) => b.y + b.flat * 0.12 - a.y - a.flat * 0.12);
  const covered = (p: { x: number; y: number; z: number }) => {
    for (let f = 0; f < count; f++) {
      corners(f);
      const area = (B.x - A.x) * (C.z - A.z) - (C.x - A.x) * (B.z - A.z);
      if (Math.abs(area) < 1e-9) continue;
      const u = ((p.x - A.x) * (C.z - A.z) - (C.x - A.x) * (p.z - A.z)) / area, v = ((B.x - A.x) * (p.z - A.z) - (p.x - A.x) * (B.z - A.z)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1 && A.y + (B.y - A.y) * u + (C.y - A.y) * v > p.y + 0.004) return true;
    }
    return false;
  };
  const best = faces.find((p) => !covered(p)), spot = best ? new THREE.Vector3(best.x, best.y, best.z) : new THREE.Vector3(0, 0.5, 0);
  known.set(geometry, spot);
  return spot;
}

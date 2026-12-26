import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface Place {
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
}

/** Assemble des formes simples colorées en une seule géométrie, donc un seul appel de rendu. */
export class MeshBuilder {
  private parts: THREE.BufferGeometry[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  add(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, place: Place = {}): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    g.applyMatrix4(matrixOf(place)).applyMatrix4(this.stack[this.stack.length - 1]);
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }

  /** Tout ce qui est ajouté dans `run` est placé par rapport à ce repère. */
  group(place: Place, run: () => void): this {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(matrixOf(place)));
    run();
    this.stack.pop();
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, place?: Place) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, place);
  }

  cylinder(top: number, bottom: number, h: number, sides: number, color: THREE.ColorRepresentation, place?: Place) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color, place);
  }

  ball(r: number, color: THREE.ColorRepresentation, place?: Place, detail = 1) {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, place);
  }

  /** Profil tourné autour de l'axe vertical : liste de [rayon, hauteur]. */
  lathe(profile: [number, number][], sides: number, color: THREE.ColorRepresentation, place?: Place) {
    return this.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), color, place);
  }

  /** Tuyau, câble ou branche passant par une suite de points. */
  tube(points: [number, number, number][], r: number, color: THREE.ColorRepresentation, segments = 12, sides = 5) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return this.add(new THREE.TubeGeometry(curve, segments, r, sides), color);
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return merged;
  }
}

function matrixOf({ at = [0, 0, 0], rot = [0, 0, 0], scale = 1 }: Place): THREE.Matrix4 {
  const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    s,
  );
}

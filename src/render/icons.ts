import * as THREE from 'three';
import { sketchImage } from '@shared/sketch';
import { ITEMS, Item } from '../gameplay/inventory';
import { createBird, createHedgehog, createInsect } from '../gameplay/fauna';
import { createSkater } from '../actors/insect';
import { createFish, createFrog } from '../gameplay/pond-life';
import { createFox, createOwl, createSquirrel, createStag } from '../gameplay/forest-life';
import { Animal, FAUNA } from '../gameplay/bestiary';
import { treeOfFruit } from '../gameplay/trees';
import { Species, speciesOfSeed } from '../gameplay/species';
import type { Tree } from '../gameplay/trees';
import { createTree } from '../world/plants';
import { createItem, createPlant } from '../gameplay/things';

const SIZE = 168;

/** Dessine chaque objet d'après son vrai modèle : le croquis de la malle suit toujours le jeu. */
export function photographItems(renderer: THREE.WebGLRenderer): Record<Item, string> {
  const icons = {} as Record<Item, string>;
  for (const item of Object.keys(ITEMS) as Item[]) {
    const mesh = createItem(item);
    const seed = !!speciesOfSeed(item) || !!treeOfFruit(item);
    if (item === 'graine') mesh.material = glowing();
    mesh.rotation.set(0.35, -0.6, 0.12);
    icons[item] = toDrawing(photograph(renderer, mesh, SIZE, seed ? 1.15 : 0.84), SIZE, item.length * 7 + 3, true);
  }
  return icons;
}

/** Planche d'herbier : la même plante au crayon seul, puis à l'aquarelle. */
export function drawPlant(renderer: THREE.WebGLRenderer, species: Species): { pencil: string; color: string } {
  const size = 440, plant = createPlant(species);
  plant.update(0, 1);
  plant.group.rotation.set(0.12, -0.45, 0);
  if (species === 'lueur') (plant.group.children[1] as THREE.Mesh).material = glowing();
  const pixels = photograph(renderer, plant.group, size, species === 'quenouille' ? 1.04 : 0.84);
  return { pencil: toDrawing(pixels, size, 71, false), color: toDrawing(pixels, size, 71, true) };
}

/** Arbre entier, au crayon puis à l'aquarelle. */
export function drawTree(renderer: THREE.WebGLRenderer, tree: Tree): { pencil: string; color: string } {
  const size = 440, pixels = photograph(renderer, createTree(tree), size, tree === 'veilleur' ? 1.02 : 0.92);
  return { pencil: toDrawing(pixels, size, 72, false), color: toDrawing(pixels, size, 72, true) };
}

/** Animal à l'aquarelle : la page le montre flou tant qu'on ne l'a pas vu de près. */
export function drawAnimal(renderer: THREE.WebGLRenderer, animal: Animal): { pencil: string; color: string } {
  const group = new THREE.Group();
  const { family } = FAUNA[animal];
  if (family === 'insecte') {
    const body = createInsect(animal), { group: insect } = body, open = animal === 'papillon' || animal === 'phalene' || animal === 'libellule';
    // Vu de trois quarts, un peu du dessus. Le voltillon a les ailes ouvertes.
    for (let i = 0; i < 60; i++) body.pose(1 / 60, { air: false });
    insect.rotation.set(open ? 0.95 : 0.5, open ? 0.5 : 0.75, 0);
    group.add(insect);
  } else if (family === 'bete') {
    const wild = { ecureuil: createSquirrel, hibou: createOwl, renard: createFox, cerf: createStag } as Partial<Record<Animal, () => { group: THREE.Group }>>;
    const beast = wild[animal] ? wild[animal]!().group : animal === 'grenouille' ? createFrog().group : animal === 'poisson' ? createFish().group : animal === 'gerris' ? createSkater() : createHedgehog().group;
    beast.rotation.set(animal === 'gerris' ? 0.7 : animal === 'poisson' ? 0.12 : 0.2, animal === 'poisson' ? 1.25 : animal === 'hibou' ? 0.35 : 0.9, 0);
    group.add(beast);
  } else {
    const { group: bird } = createBird(animal);
    bird.rotation.y = 0.95;
    group.add(bird);
  }
  const pixels = photograph(renderer, group, 360, 0.95);
  return { pencil: toDrawing(pixels, 360, 63, false), color: toDrawing(pixels, 360, 63, true) };
}

const glowing = () => new THREE.MeshLambertMaterial({ color: '#7fe8cc', emissive: '#2c8f7a', flatShading: true });

function photograph(renderer: THREE.WebGLRenderer, object: THREE.Object3D, size: number, margin: number): Uint8Array {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#ffe9c4', 3.4);
  sun.position.set(-2, 3, 3);
  scene.add(sun, new THREE.HemisphereLight('#c9d8ee', '#7a6a50', 2), object);
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  object.traverse((o) => {
    // Les matières du jeu dépendent de la brume et de la lumière du moment : on pose un modèle neutre.
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshLambertMaterial && !o.material.vertexColors)) o.material = plain;
  });
  object.updateMatrixWorld(true);
  const sphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80);
  camera.position.copy(sphere.center).add(new THREE.Vector3(0, 0, (sphere.radius / Math.sin(THREE.MathUtils.degToRad(14))) * margin));
  const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  renderer.setRenderTarget(target);
  renderer.setClearColor(0, 0);
  renderer.clear();
  renderer.render(scene, camera);
  const pixels = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  renderer.setRenderTarget(null);
  target.dispose();
  return pixels;
}

function toDrawing(pixels: Uint8Array, size: number, seed: number, painted: boolean): string {
  const image = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = ((size - 1 - y) * size + x) * 4, to = (y * size + x) * 4;
    const alpha = pixels[from + 3] / 255;
    // La carte graphique rend en lumière linéaire, l'écran attend du sRGB.
    for (let c = 0; c < 3; c++) image[to + c] = 255 * Math.pow(pixels[from + c] / 255 / Math.max(alpha, 0.01), 1 / 2.2);
    image[to + 3] = pixels[from + 3];
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d')!.putImageData(sketchImage(image, size, seed, painted), 0, 0);
  return canvas.toDataURL();
}

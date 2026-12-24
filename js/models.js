import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COLORED } from './builder.js?v=20261229-worldwide';
import { PROPS } from './props.js?v=20261229-worldwide';
import { rimLight } from './shading.js?v=20261229-worldwide';
import { shared } from './cleanup.js?v=20261229-worldwide';

const loader = new GLTFLoader();
const files = new Map();     // path -> promise, so every file is fetched once
const materials = new Map(); // one shared material per texture keeps draw state changes low

// The 8x8 pixel colour squares along the bottom of every texture, in the order of PALETTE in blender/models.py
const SWATCHES = ['red', 'red_dark', 'cream', 'yellow', 'tyre', 'metal', 'metal_dark', 'seat', 'fur', 'fur_shade', 'fur_stripe',
  'pink', 'ink', 'white', 'teal', 'teal_dark', 'tan', 'tan_dark', 'brown', 'frog', 'frog_dark', 'frog_belly', 'bone', 'bone_dark',
  'grape', 'sky', 'glow', 'bark', 'pine', 'pine_dark', 'leaf', 'leaf_dark', 'stone', 'stone_dark', 'wood', 'wood_light', 'cone', 'iron',
  'skin', 'skin_shade', 'feather', 'beak', 'blue', 'sloth', 'sloth_dark', 'otter', 'otter_dark', 'otter_light',
  'alien', 'alien_dark', 'alien_light', 'tabby', 'tabby_dark', 'tabby_belly', 'amber', 'nose'];

// paint: { swatch name: new colour } gives the same model another colour scheme
function retroMaterial(source, paint = {}) {
  const key = source.uuid + JSON.stringify(paint);
  if (!materials.has(key)) {
    let { map } = source;
    if (map?.image?.width > 128) { // a finely painted model (Starsky): smooth close up, and no shimmer far away
      map.magFilter = THREE.LinearFilter;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.generateMipmaps = true;
      map.anisotropy = 4;
      map.needsUpdate = true;
    }
    if (Object.keys(paint).length) {
      const canvas = document.createElement('canvas');
      const size = canvas.width = canvas.height = map.image.width;
      const pen = canvas.getContext('2d');
      pen.drawImage(map.image, 0, 0);
      for (const [name, color] of Object.entries(paint)) {
        const i = SWATCHES.indexOf(name), columns = size / 8;
        if (i < 0) continue;
        pen.fillStyle = color;
        pen.fillRect(i % columns * 8, size - 8 - Math.floor(i / columns) * 8, 8, 8);
      }
      map = new THREE.CanvasTexture(canvas);
      map.flipY = false;
      map.colorSpace = THREE.SRGBColorSpace;
      map.magFilter = map.minFilter = THREE.NearestFilter;
    }
    if (source.name.endsWith('_glow')) { materials.set(key, shared(new THREE.MeshBasicMaterial({ name: source.name, map }))); return materials.get(key); } // eyes and crystals that shine by themselves
    materials.set(key, shared(rimLight(new THREE.MeshLambertMaterial({ name: source.name, map, flatShading: true, vertexColors: source.vertexColors }))));
  }
  return materials.get(key);
}

// A missing file must be obvious: a pink wireframe with the file name floating above it.
function placeholder(path) {
  const group = new THREE.Group();
  const shape = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0xff3fa4, wireframe: true }));
  shape.position.y = 0.7;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#ff3fa4';
  pen.fillRect(0, 0, 512, 64);
  pen.fillStyle = '#fff';
  pen.font = 'bold 30px sans-serif';
  pen.textAlign = 'center';
  pen.fillText(`MISSING ${path}`, 256, 43, 500);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas) }));
  label.scale.set(4, 0.5, 1);
  label.position.y = 2;
  group.add(shape, label);
  return group;
}

// name is 'drivers/cat', 'vehicles/kart', 'props/pine'... Every call returns a fresh copy.
const missing = new Set(); // asked for once and not there: don't ask the server again
export async function loadModel(name, paint) {
  const path = `models/${name}.glb?v=20261229-worldwide`;
  if (missing.has(path)) return placeholder(path);
  if (!files.has(path)) files.set(path, loader.loadAsync(path));
  try {
    const scene = (await files.get(path)).scene.clone();
    scene.traverse((o) => { if (o.isMesh) o.material = retroMaterial(o.material, paint); });
    return scene;
  } catch (error) {
    files.delete(path);
    missing.add(path);
    console.error(`Missing model file: ${path}`, error);
    return placeholder(path);
  }
}

const dummy = new THREE.Object3D(), yaw = new THREE.Quaternion();
// puts copy i of an instanced prop at its spot, and remembers which mesh and copy it is so it can be smashed later
function place(mesh, spot, i) {
  const { x, y = 0, z, turn = 0, size = 1, normal } = spot;
  dummy.position.set(x, y, z);
  yaw.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
  dummy.quaternion.identity();
  if (normal) dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal);
  dummy.quaternion.multiply(yaw);
  dummy.scale.setScalar(size);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
  Object.assign(spot, { mesh, index: i, quaternion: dummy.quaternion.clone() });
}

// Many copies of one prop, one draw call per colour scheme. spots: [{ x, y, z, turn, size, normal }]
// paint: { swatch name: [colours] }, the first colours go together, then the second ones...
// Spread over map squares, so a square full of trees that nobody is looking at isn't drawn at all.
const SQUARE = 55; // metres
const drawn = {};
function squares(spots) {
  const found = new Map();
  for (const spot of spots) {
    const key = `${Math.floor(spot.x / SQUARE)},${Math.floor(spot.z / SQUARE)}`;
    if (!found.has(key)) found.set(key, []);
    found.get(key).push(spot);
  }
  return [...found.values()];
}
function bounds(mesh, spots) {
  mesh.computeBoundingSphere();
  if (spots.some((s) => s.breakable)) mesh.boundingSphere.radius += 14; // smashed bits fly off
}
export async function instancedProp(name, spots, paint = {}) {
  const schemes = name === 'round_tree' || name === 'bush' || name === 'pine' ? Math.max(1, ...Object.values(paint).map((c) => c.length)) : 1;
  const group = new THREE.Group();
  if (PROPS[name]) { // made in code, see props.js
    const shape = drawn[name] ??= PROPS[name](); // drawn once, used by every track
    for (const near of squares(spots)) {
      const mesh = new THREE.InstancedMesh(shape, COLORED, near.length);
      near.forEach((spot, i) => place(mesh, spot, i));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bounds(mesh, near);
      group.add(mesh);
    }
    return group;
  }
  for (let k = 0; k < schemes; k++) {
    const mine = spots.filter((_, i) => i % schemes === k);
    if (!mine.length) continue;
    const model = await loadModel(`props/${name}`, Object.fromEntries(Object.entries(paint).map(([swatch, colors]) => [swatch, colors[k % colors.length]])));
    const source = model.getObjectByName('mesh');
    if (!source) {
      model.position.set(mine[0].x, mine[0].y ?? 0, mine[0].z);
      return model;
    }
    for (const near of squares(mine)) {
      const mesh = new THREE.InstancedMesh(source.geometry, source.material, near.length);
      near.forEach((spot, i) => place(mesh, spot, i));
      mesh.castShadow = name !== 'boost_pad';
      mesh.receiveShadow = true;
      bounds(mesh, near);
      group.add(mesh);
    }
  }
  return group;
}


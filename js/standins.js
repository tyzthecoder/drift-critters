import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLORED } from './builder.js';

// Stand-in drivers for the characters that don't have a Blender model yet (see NOTES.md).
// Same size and pose as the real ones: bum on the origin, facing +Z, paws reaching for the wheel.
// As soon as models/drivers/<id>.glb exists, the game uses that instead.

const piece = (geometry, color, [x, y, z], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  const c = new THREE.Color(color), colors = [];
  for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
};
const ball = (r, color, at, scale, rot) => piece(new THREE.SphereGeometry(r, 8, 6), color, at, rot, scale);
const cone = (r, h, color, at, rot, sides = 6) => piece(new THREE.ConeGeometry(r, h, sides), color, at, rot);
const tube = (r0, r1, h, color, at, rot, sides = 6) => piece(new THREE.CylinderGeometry(r1, r0, h, sides), color, at, rot);

// the body every critter shares: a bean in a jumper, arms out to the wheel, legs forward
function body(jumper, limb, paw, stripe) {
  const parts = [ball(0.19, jumper, [0, 0.27, -0.02], [1, 1.35, 0.95]), tube(0.19, 0.2, 0.05, stripe, [0, 0.2, -0.02])];
  for (const s of [1, -1]) {
    parts.push(tube(0.055, 0.06, 0.34, jumper, [s * 0.18, 0.28, 0.14], [Math.PI / 2.4, 0, -s * 0.35]));
    parts.push(ball(0.07, paw, [s * 0.165, 0.31, 0.33]));
    parts.push(tube(0.07, 0.08, 0.36, limb, [s * 0.13, 0.09, 0.2], [Math.PI / 2.1, 0, 0]));
    parts.push(ball(0.085, paw, [s * 0.15, 0.1, 0.39], [1, 0.8, 1.2]));
  }
  return parts;
}
const eyes = (y, z, spread, white = '#ffffff', size = 0.045) => [1, -1].flatMap((s) => [
  ball(size, white, [s * spread, y, z]), ball(size * 0.55, '#2f2836', [s * spread, y, z + size * 0.7]),
]);

export const STANDINS = {
  // Tinsel the elf: green jumper, pointy ears, a floppy hat with a bell
  elf: () => [
    ...body('#3f8f5a', '#c9463d', '#f1c9a5', '#f3e6cc'),
    ball(0.24, '#f1c9a5', [0, 0.6, 0], [1, 0.95, 0.95]),
    ...eyes(0.62, 0.21, 0.085),
    ball(0.035, '#e5959e', [0, 0.56, 0.23]),
    ...[1, -1].map((s) => cone(0.06, 0.26, '#f1c9a5', [s * 0.27, 0.66, -0.02], [0, 0, -s * 1.15])),
    tube(0.25, 0.24, 0.08, '#f3e6cc', [0, 0.76, 0]),
    cone(0.22, 0.5, '#c9463d', [0, 1.0, -0.08], [-0.5, 0, 0]),
    ball(0.06, '#ffd65a', [0, 1.1, -0.3]),
  ],
  // Mango the toucan: black feathers, white bib, a giant orange beak
  toucan: () => [
    ...body('#2f2836', '#2f2836', '#f0b93a', '#f7efdf'),
    ball(0.16, '#f7efdf', [0, 0.3, 0.12], [1, 1.3, 0.5]),
    ball(0.23, '#2f2836', [0, 0.62, 0], [1, 1, 0.95]),
    ball(0.12, '#f7efdf', [0, 0.56, 0.12], [1.2, 0.9, 0.8]),
    ...[1, -1].map((s) => ball(0.06, '#58aea6', [s * 0.15, 0.68, 0.16])),
    ...eyes(0.68, 0.2, 0.15, '#ffffff', 0.035),
    cone(0.11, 0.42, '#ff9a3d', [0, 0.62, 0.42], [Math.PI / 2 + 0.25, 0, 0]),
    cone(0.07, 0.16, '#d66a60', [0, 0.57, 0.6], [Math.PI / 2 + 0.4, 0, 0]),
    tube(0.1, 0.09, 0.06, '#ffd65a', [0, 0.65, 0.24], [Math.PI / 2, 0, 0]),
    cone(0.08, 0.3, '#2f2836', [0, 0.18, -0.3], [-2.1, 0, 0]),
  ],
  // Drowsy the sloth: shaggy grey-brown, pale face mask with dark eye stripes, long arms
  sloth: () => [
    ...body('#8a7a66', '#8a7a66', '#5e5244', '#7a6b58'),
    ball(0.26, '#8a7a66', [0, 0.6, 0], [1.05, 0.95, 0.95]),
    ball(0.17, '#e3d3b3', [0, 0.59, 0.12], [1.15, 0.85, 0.7]),
    ...[1, -1].map((s) => ball(0.06, '#4a3f34', [s * 0.08, 0.62, 0.22], [1.4, 0.7, 0.6], [0, 0, s * 0.4])),
    ...[1, -1].map((s) => ball(0.022, '#ffffff', [s * 0.075, 0.625, 0.255])),
    ball(0.035, '#2f2836', [0, 0.56, 0.255]),
    ...[1, -1].map((s) => ball(0.07, '#7a6b58', [s * 0.22, 0.8, -0.05], [1, 0.5, 1])),
  ],
  // Pebble the otter: glossy brown, cream face, tiny round ears, whiskers
  otter: () => [
    ...body('#58aea6', '#7a5236', '#5e3c27', '#f3e6cc'),
    ball(0.23, '#7a5236', [0, 0.6, 0], [1.05, 0.95, 1]),
    ball(0.14, '#efe0c4', [0, 0.54, 0.13], [1.2, 0.8, 0.75]),
    ...eyes(0.66, 0.2, 0.09, '#2f2836', 0.04),
    ball(0.04, '#2f2836', [0, 0.57, 0.27]),
    ...[1, -1].map((s) => ball(0.055, '#5e3c27', [s * 0.18, 0.78, -0.02], [1, 0.8, 0.6])),
    ...[1, -1].flatMap((s) => [0.53, 0.56].map((y) => tube(0.005, 0.005, 0.2, '#f7efdf', [s * 0.15, y, 0.23], [0, 0, Math.PI / 2 + s * (y - 0.545) * 6]))),
    tube(0.08, 0.04, 0.5, '#7a5236', [0.15, 0.15, -0.3], [-1.3, 0, -0.3]),
  ],
};

// a little sign floating above the stand-in, so nobody mistakes it for the finished model
function label() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 48;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#ff3fa4';
  pen.fillRect(0, 0, 256, 48);
  pen.fillStyle = '#fff';
  pen.font = 'bold 26px sans-serif';
  pen.textAlign = 'center';
  pen.fillText('placeholder model', 128, 33);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false }));
  sprite.scale.set(1.2, 0.225, 1);
  sprite.position.y = 1.35;
  sprite.name = 'placeholder-label';
  sprite.renderOrder = 5;
  return sprite;
}

const cache = new Map();
export function standIn(id) {
  if (!STANDINS[id]) return null;
  if (!cache.has(id)) {
    const geometry = mergeGeometries(STANDINS[id]());
    geometry.computeVertexNormals();
    cache.set(id, geometry);
  }
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(cache.get(id), COLORED);
  mesh.name = 'body';
  group.add(mesh, label());
  group.userData.placeholder = true;
  return group;
}

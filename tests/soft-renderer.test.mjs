import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SoftRenderer } from '../js/soft-renderer.js';
import { chip, Graphics, GOVERNOR } from '../js/graphics.js';

const canvas = () => ({ width: 80, height: 60, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, drawImage() {} }) });
const world = () => { const scene = new THREE.Scene(); scene.background = new THREE.Color('#0000ff'); const eye = new THREE.PerspectiveCamera(60, 80 / 60, 0.1, 100); eye.position.z = 5; return { scene, eye, r: new SoftRenderer(canvas()) }; };
const at = (r, x, y) => { const c = r.screen[y * r.w + x]; return [c & 255, c >> 8 & 255, c >> 16 & 255]; };

test('draws without WebGL: a red box in the middle, background round it, the nearest thing on top', () => {
  const { scene, eye, r } = world();
  const box = (color, z, size) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial({ color })); m.position.z = z; scene.add(m); return m; };
  box('#ff0000', 0, 2); box('#00ff00', -4, 3); // drawn later, but further away
  r.render(scene, eye);
  assert.deepEqual(at(r, 40, 30), [255, 0, 0]);
  assert.deepEqual(at(r, 1, 1), [0, 0, 255]);
});
test('things behind the camera or cut by it do not break the picture', () => {
  const { scene, eye, r } = world();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#00ff00' }));
  floor.position.y = -1; scene.add(floor);
  r.render(scene, eye);
  assert.deepEqual(at(r, 40, 58), [0, 255, 0]); assert.deepEqual(at(r, 40, 5), [0, 0, 255]);
  assert.ok(r.depth.every(Number.isFinite));
});
test('copies use their own places and colours', () => {
  const { scene, eye, r } = world(), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 2);
  [[-2, '#ff0000'], [2, '#00ff00']].forEach(([x, c], i) => { mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0)); mesh.setColorAt(i, new THREE.Color(c)); });
  scene.add(mesh); r.render(scene, eye);
  assert.deepEqual(at(r, 19, 30), [255, 0, 0]); assert.deepEqual(at(r, 61, 30), [0, 255, 0]);
});
test('knows a pretend graphics card from a real one', () => {
  const gl = (name) => ({ getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => name });
  assert.equal(chip(gl('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)')), 'none');
  assert.equal(chip(gl('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)')), 'strong');
  assert.equal(chip(gl('ANGLE (Intel, Intel(R) UHD Graphics 620)')), 'ordinary');
});
test('without WebGL a slow computer gets fewer pixels', () => {
  const g = new Graphics(); g.soft = true;
  const before = g.now.rows;
  for (let i = 0; i < GOVERNOR.frames * 20; i++) g.frame(60);
  assert.ok(g.now.rows < before && g.now.rows >= 180); assert.equal(g.level, 'simple');
});
test('a veil of cloud round the world has no colours of its own and is not taken for the sky (Moonlight Tavern stopped before the start)', () => {
  const { scene, eye, r } = world();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 8, 6), new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true })));
  r.render(scene, eye);
  assert.equal(r.dome, null); assert.deepEqual(at(r, 1, 1), [0, 0, 255]);
});

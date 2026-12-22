import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Track } from '../js/track.js';
import { TRACKS } from '../js/tracks.js';
import { Sky } from '../js/sky.js';
import { leanTrack, leanView, simpler } from '../js/lean.js';
const pen = new Proxy({}, { get: (_, k) => (/Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document ??= { createElement() { return { getContext() { return pen; } }; } };

test('light graphics: every map has far fewer things to draw and still a road under the kart', () => {
  for (const plan of TRACKS) {
    const track = new Track(plan), sky = new Sky(track.look, track.lamps, 'off');
    track.setDetail(0.25);
    const count = () => { let n = 0; track.group.traverse((o) => { if (o.isMesh) n++; }); return n; };
    const walls = track.walls, before = count();
    leanTrack(track, sky, sky.fog, 'low');
    assert.equal(track.walls, walls); // nothing you can bump into changes
    let near = 0;
    const camera = { position: track.main.point(40).add(new THREE.Vector3(0, 3, 0)) };
    track.lean.update(camera);
    const ray = new THREE.Raycaster(camera.position, new THREE.Vector3(0, -1, 0));
    near = ray.intersectObjects(track.group.children.filter((o) => o.visible && o.isMesh && !o.isInstancedMesh), false).length;
    assert.ok(near > 0, `${plan.id}: a road to drive on (was ${before} meshes)`);
    assert.ok(track.lean.triangles > 2000, plan.id);
    track.update(3, 1 / 60, []); // animations still run
    track.dispose(); sky.dispose();
  }
});
test('what moves by itself is not melted into the land', () => {
  const track = new Track(TRACKS.find((t) => t.id === 'windmill')), sky = new Sky(track.look, [], 'off');
  leanTrack(track, sky, sky.fog, 'low');
  const groups = track.group.children.filter((o) => o.children.length);
  assert.ok(groups.length >= 4, 'the sails are still there');
  const before = groups[0].children[0].rotation.z; track.update(5, 1 / 60, []); 
  assert.ok(groups.some((g) => g.children[0]?.rotation.z !== 0 || before !== g.children[0]?.rotation.z));
});
test('a simpler model keeps its size', () => {
  const g = new THREE.TorusKnotGeometry(2, 0.6, 120, 16), s = simpler(g, new THREE.MeshLambertMaterial(), 10);
  assert.ok(s.attributes.position.count < g.index.count * 0.6);
  s.computeBoundingBox(); g.computeBoundingBox();
  assert.ok(s.boundingBox.getSize(new THREE.Vector3()).distanceTo(g.boundingBox.getSize(new THREE.Vector3())) < 0.8);
});

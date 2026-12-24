// Stickers of every driver for the menus, photographed from the game's own models and cut out whole, never at the edge of the picture:
// models/portraits/face-<id>.webp (head and shoulders, for lists) and full-<id>.webp (all of them, for the loading screen).
//   node tools/driver-pictures.mjs      after a new driver or a changed model (needs what tests/browser needs, see NOTES.md)
import { writeFileSync } from 'node:fs';
import { newPage, ROOT, serve, launch } from '../tests/browser/harness.mjs';
import { DRIVERS } from '../js/roster.js';
// how they sit for it: turn (their whole body), then the head by itself. wink: where that eye is on their face
const POSES = {
  cat: { turn: -0.3, headRoll: 0.12, headPitch: 0.03 }, dog: { turn: 0.28, headRoll: -0.12 }, skeleton: { turn: -0.3, headRoll: 0.16 }, elf: { turn: 0.25, headRoll: -0.06, headYaw: -0.1 },
  toucan: { turn: -0.3, headRoll: 0.08 }, sloth: { turn: 0.25, headRoll: -0.15 }, frog: { turn: 0.22, headRoll: -0.1, wink: [0.102, 0.018] }, otter: { turn: -0.25, headRoll: 0.14 }, starsky: { turn: 0.2, headRoll: -0.04 }, merlor: { turn: 0.2, headRoll: -0.03 },
};
const server = await serve(), browser = await launch(), page = await newPage(browser, { viewport: { width: 640, height: 360 } });
await page.goto(`${server.url}?test`); await page.waitForFunction(() => window.game);
const stamp = await page.evaluate(() => document.querySelector('link[rel=stylesheet]').href.split('?')[1]);
for (const { id } of DRIVERS) for (const [kind, size, floor] of [['face', 160, 0.2], ['full', 288, -1]]) {
  const data = await page.evaluate(async ({ id, stamp, pose, size: S, floor }) => {
    const THREE = await import('three'), { loadModel } = await import(`${location.origin}/js/models.js?${stamp}`), { DriverPose } = await import(`${location.origin}/js/driver-pose.js?${stamp}`);
    const model = await loadModel(`drivers/${id}`), scene = new THREE.Scene(), root = new THREE.Group(), wheel = new THREE.Object3D(), edge = 6;
    wheel.position.set(0, 0.3, 0.42); root.add(model, wheel); root.rotation.y = pose.turn;
    scene.add(root, new THREE.HemisphereLight('#fff3dc', '#7a6a86', 2.2)); const sun = new THREE.DirectionalLight('#ffe7c2', 2.6); sun.position.set(-3, 5, 4); scene.add(sun);
    const body = new DriverPose(model, wheel, new THREE.Vector3()); for (let i = 0; i < 60; i++) body.update({ headPitch: 0, headYaw: 0, ...pose }, 1 / 60); // until nothing swings any more
    if (floor >= 0) for (const [name, bone] of Object.entries(body.bones)) if (/^(thigh|shin|foot|tail)/.test(name)) { bone.position.copy(body.bones.hips.position); bone.scale.setScalar(0.001); } // no legs or tail peeping out underneath
    const meshes = []; model.traverse((o) => { if (o.isMesh) meshes.push(o); });
    if (pose.wink) for (const m of meshes) { // a closed eye, on a copy of the paint
      const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), pen = c.getContext('2d'), old = m.material.map, x = 128 + pose.wink[0] * 320, y = 128 - pose.wink[1] * 320;
      if (old?.image?.width !== 512) continue;
      pen.drawImage(old.image, 0, 0); const skin = pen.getImageData(Math.round(x), Math.round(y + 21), 1, 1).data;
      pen.fillStyle = `rgb(${skin[0]},${skin[1]},${skin[2]})`; pen.beginPath(); pen.ellipse(x, y, 20, 16, 0, 0, 7); pen.fill(); pen.strokeStyle = '#4a2f22'; pen.lineWidth = 3; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(x - 15, y); pen.quadraticCurveTo(x, y + 9, x + 15, y - 1); pen.stroke();
      const map = new THREE.CanvasTexture(c); for (const k of ['flipY', 'colorSpace', 'magFilter', 'minFilter']) map[k] = old[k]; m.material = m.material.clone(); m.material.map = map;
    }
    scene.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(14, 1, 0.1, 50); camera.position.set(0, 1.05, 6); camera.lookAt(0, 0.6, 0); camera.updateMatrixWorld();
    const box = new THREE.Box2(), p = new THREE.Vector3(); // all of them that is in the picture
    for (const m of meshes) for (let i = 0; i < m.geometry.attributes.position.count; i++) { m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld); const low = p.y < floor; if (p.y < floor - 0.1) continue; p.project(camera); if (low) p.y = 0; box.expandByPoint(p); }
    const mid = box.getCenter(new THREE.Vector2()), half = box.getSize(new THREE.Vector2()), room = S - 2 * edge, zoom = 2 * room / S / Math.max(half.x, half.y);
    const bottom = floor < 0 ? S : S / 2 + half.y * zoom * S / 4; // the lowest thing in the picture
    camera.zoom = zoom; camera.updateProjectionMatrix(); camera.projectionMatrix.elements[8] += mid.x * zoom; camera.projectionMatrix.elements[9] += mid.y * zoom; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); gl.setSize(S, S); gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -floor)]; gl.render(scene, camera);
    const cut = Object.assign(document.createElement('canvas'), { width: S, height: S }), pic = cut.getContext('2d', { willReadFrequently: true }); pic.drawImage(gl.domElement, 0, 0); gl.dispose();
    const all = pic.getImageData(0, 0, S, S); // hard pixels, and head and shoulders end in a curve instead of at the edge
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4 + 3; all.data[k] = all.data[k] > 110 && y < bottom - (floor < 0 ? 0 : 16 * ((x - S / 2) / (S / 2)) ** 2) ? 255 : 0; }
    pic.putImageData(all, 0, 0);
    const flat = (color) => { const c = Object.assign(document.createElement('canvas'), { width: S, height: S }), x = c.getContext('2d'); x.drawImage(cut, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, S, S); return c; };
    const out = Object.assign(document.createElement('canvas'), { width: S * 2, height: S * 2 }), pen = out.getContext('2d'); pen.imageSmoothingEnabled = false; pen.scale(2, 2);
    for (const [color, r] of [['#2a1a2e', edge - 1], ['#fff3ea', edge - 2]]) { const shape = flat(color); for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) if (x * x + y * y <= r * r + 1) pen.drawImage(shape, x, y); }
    pen.drawImage(cut, 0, 0);
    const d = pen.getImageData(0, 0, S * 2, S * 2).data; let touches = 0; for (let i = 0; i < S * 2; i++) for (const k of [i, (S * 2 - 1) * S * 2 + i, i * S * 2, i * S * 2 + S * 2 - 1]) touches += d[k * 4 + 3] > 0;
    if (touches) throw Error(`${id} touches the edge of the picture`);
    return out.toDataURL('image/webp', 0.9);
  }, { id, stamp, pose: POSES[id] ?? {}, size, floor });
  writeFileSync(`${ROOT}/models/portraits/${kind}-${id}.webp`, Buffer.from(data.split(',')[1], 'base64')); console.log(kind, id, Math.round(data.length * 0.75 / 1024), 'kB');
}
await browser.close(); server.close();

// Stickers of every ride for the menus, photographed from the game's own models: models/vehicles/side-<id>.webp
//   node tools/ride-pictures.mjs      after a new vehicle or a changed model (needs what tests/browser needs, see NOTES.md)
import { writeFileSync } from 'node:fs';
import { newPage, ROOT, serve, launch } from '../tests/browser/harness.mjs';
import { VEHICLES } from '../js/roster.js';
const server = await serve(), browser = await launch(), page = await newPage(browser, { viewport: { width: 640, height: 360 } });
await page.goto(`${server.url}?test`); await page.waitForFunction(() => window.game);
const stamp = await page.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet]')][0].href.split('?')[1]);
for (const { id, paint } of VEHICLES) {
  const data = await page.evaluate(async ({ id, paint, stamp }) => {
    const THREE = await import('three'), { loadModel } = await import(`${location.origin}/js/models.js?${stamp}`);
    const W = 480, H = 270, car = (await loadModel(`vehicles/${id}`, paint)), scene = new THREE.Scene(), root = car.scene ?? car.root ?? car;
    scene.add(root, new THREE.HemisphereLight('#fff3dc', '#7a6a86', 2.2)); const sun = new THREE.DirectionalLight('#ffe7c2', 2.6); sun.position.set(-3, 5, 4); scene.add(sun);
    root.rotation.y = -0.98; root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), mid = box.getCenter(new THREE.Vector3()), camera = new THREE.PerspectiveCamera(20, W / H, 0.1, 50);
    camera.position.copy(mid).add(new THREE.Vector3(0, 1.7, 7.2)); camera.lookAt(mid); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    let wide = 0, tall = 0; const p = new THREE.Vector3(); // as big as fits, whatever shape it is
    root.traverse((o) => { const at = o.geometry?.attributes.position; if (at) for (let i = 0; i < at.count; i += 3) { p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(camera); wide = Math.max(wide, Math.abs(p.x)); tall = Math.max(tall, Math.abs(p.y)); } });
    camera.zoom = 0.88 / Math.max(wide, tall); camera.updateProjectionMatrix();
    const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); gl.setSize(W, H); gl.render(scene, camera);
    const flat = (color) => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d'); x.drawImage(gl.domElement, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, W, H); return c; };
    const out = Object.assign(document.createElement('canvas'), { width: W, height: H }), pen = out.getContext('2d');
    for (const [color, r] of [['#2a1a2e', 8], ['#fff3ea', 6]]) { const shape = flat(color); for (let a = 0; a < 32; a++) pen.drawImage(shape, Math.cos(a / 16 * Math.PI) * r, Math.sin(a / 16 * Math.PI) * r); } // the cut edge, like the drivers' stickers
    pen.drawImage(gl.domElement, 0, 0); gl.dispose();
    return out.toDataURL('image/webp', 0.86);
  }, { id, paint: paint[0], stamp });
  writeFileSync(`${ROOT}/models/vehicles/side-${id}.webp`, Buffer.from(data.split(',')[1], 'base64')); console.log(id, Math.round(data.length * 0.75 / 1024), 'kB');
}
await browser.close(); server.close();

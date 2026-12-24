// The picture of every map for the menus, taken in the game itself at three sizes: models/maps/<id>.webp (800 wide, for cards), <id>-1600.webp and
// <id>-2880.webp (for a whole window, the browser picks one that fits, see mapPicture in js/cup-screen.js).
//   node tools/map-pictures.mjs [map ...]      after a map changed (needs what tests/browser needs, see NOTES.md)
import { writeFileSync } from 'node:fs';
import { newPage, ROOT, serve, launch } from '../tests/browser/harness.mjs';
// where the camera hangs: metres along the main road, metres aside, height, looks this far ahead, and this much above the road, angle of view
const SPOTS = {
  lakeside: [512, 0, 7.5, 36, 1, 60], windmill: [345, 0, 7.5, 36, 1, 60], autumn: [936, 0, 7.5, 36, 1, 60], cove: [296, 0, 8, 36, 0.5, 60], oasis: [190, 0, 7.5, 36, 2, 60],
  dunes: [104, 0, 6.5, 36, 1.5, 60], tomb: [112, 0, 7.5, 36, 2, 60], canyon: [328, 0, 7.5, 36, 1.5, 60], mushroom: [305, 0, 7.5, 36, 1, 60], sakura: [1168, 0, 6.5, 36, 1.5, 60],
  moonlight: [540, 0, 7, 36, 3, 60],
  abyss: [290.9, -0.5, 6, 38, 1.9, 62], aviator: [75, -1.7, 11, 48, 1.8, 56], city: [653.7, 1.7, 6.4, 37, 2, 62], neon: [799.6, -0.4, 8.6, 47, 1.5, 64], skyway: [120.6, -6, 8.7, 61, -0.8, 62], wreck: [784, -2.8, 7.3, 33, 1.6, 57],
};
const wanted = process.argv.slice(2), server = await serve(), browser = await launch(), page = await newPage(browser, { viewport: { width: 1280, height: 720 } });
for (const [map, spot] of Object.entries(SPOTS)) {
  if (wanted.length && !wanted.includes(map)) continue;
  await page.goto(`${server.url}?test&quick=${map}&driver=starsky&vehicle=kart&mode=single&level=hard`);
  await page.waitForFunction(() => window.game?.track && window.game.race?.player, null, { timeout: 60000 });
  const files = await page.evaluate(async ([at, side, up, ahead, look, fov]) => {
    game.settings.pixels = false; game.settings.fancy = true; game.settings.shadowQuality = 'high'; game.graphics.choose('high');
    const { race, track, camera, renderer, sky } = game, L = track.length, W = 2880, H = 1620;
    const pack = () => race.racers.filter((r) => !r.player).map((r) => r.progress).sort((a, b) => b - a)[2]; // the third of them is well in the picture
    for (let i = 0; i < 1400 && pack() < (at > L - 60 ? at - L : at) + 34; i++) game.advance(0.05, false);
    renderer.setSize(W, H, false);
    const c = track.main.point(at, side), q = track.main.point((at + ahead) % L, 0);
    camera.position.set(c.x, c.y + up, c.z); camera.fov = fov; camera.aspect = W / H; camera.updateProjectionMatrix(); camera.lookAt(q.x, q.y + look, q.z); camera.updateMatrixWorld();
    const near = race.racers.map((r) => r.view).sort((a, b) => a.root.position.distanceTo(camera.position) - b.root.position.distanceTo(camera.position))[0];
    sky.update(camera, near, race.time); game.drawAt();
    const big = Object.assign(document.createElement('canvas'), { width: W, height: H }); big.getContext('2d').drawImage(renderer.domElement, 0, 0);
    return [800, 1600, W].map((w) => { const small = Object.assign(document.createElement('canvas'), { width: w, height: w * 9 / 16 }), pen = small.getContext('2d'); pen.imageSmoothingQuality = 'high'; pen.drawImage(big, 0, 0, w, w * 9 / 16); return [w, small.toDataURL('image/webp', 0.82)]; });
  }, spot);
  for (const [w, data] of files) writeFileSync(`${ROOT}/models/maps/${map}${w === 800 ? '' : `-${w}`}.webp`, Buffer.from(data.split(',')[1], 'base64'));
  console.log(map, files.map(([w, d]) => `${w}: ${Math.round(d.length * 0.75 / 1024)} kB`).join(', '));
}
if (page.problems.length) console.log(page.problems.join('\n'));
await browser.close(); server.close();

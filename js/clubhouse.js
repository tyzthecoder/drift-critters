// The Drift Critters Motor Club: the room behind choosing a driver, a ride, the garage and the online lobby.
// The room is one shape with the lamplight already worked out in its corners, so it costs two draw calls and no lights at all.
// Only the kart in the middle is lit for real.
import * as THREE from 'three';
import { Builder } from './builder.js?v=20261229-worldwide';
import { ball, block, lathe, tube, v, wheel } from './shapes.js?v=20261229-worldwide';
import { Acting } from './acting.js?v=20261229-worldwide';
import { fileOf } from './club-files.js?v=20261229-worldwide';
import { blinkFrames } from './faces.js?v=20261229-worldwide';

const { clamp, damp, lerp } = THREE.MathUtils;
const ROOM = { left: -11, right: 11, back: -4.6, front: 3.4, top: 4.3 };
const DOOR = { x0: 1.9, x1: 4.9, top: 2.55 };
const PARK = -0.42; // which way a parked kart points: nose towards the name on the left

// Where the camera stands for each screen. at: what it looks at, which ends up in the middle of the free part of the screen.
// wide, tall: metres that must fit in there, so a narrow window steps back instead of cutting the kart off
export const SHOTS = {
  driver: { eye: [0.95, 1.35, 4.6], at: [0.02, 0.86, 0.1], wide: 1.5, tall: 1.42 },
  vehicle: { eye: [2.1, 1.75, 5.6], at: [0, 0.62, 0], wide: 2.6, tall: 2.3 },
  garage: { eye: [-2.6, 1.5, 5.4], at: [0, 0.58, 0], wide: 2.6, tall: 2.3 },
  online: { eye: [0.4, 1.9, 6.4], at: [0, 0.75, 0], wide: 2.5, tall: 2.4 },
};

// lamps: where, what colour, how strong, how far
const LAMPS = [
  { at: v(-0.2, 3.3, 0.6), color: [1, .74, .42], power: 1.5, reach: 3.6 },
  { at: v(.6, 2.9, -2.9), color: [1, .78, .5], power: 1.25, reach: 2.9 }, // the string lights along the wall
  { at: v(-6.6, 2.0, -3.4), color: [1, .6, .3], power: 1.5, reach: 2.5 },  // the standing lamp by the sofa
  { at: v(7.0, 3.0, -2.6), color: [1, .82, .56], power: 1.6, reach: 3.0 }, // over the workbench
  { at: v(3.4, 1.4, -5.6), color: [.55, .5, 1], power: 1.15, reach: 2.6 }, // dusk through the door
  { at: v(-9.2, 2.3, -5.2), color: [.6, .5, .95], power: .7, reach: 2.2 }, // and the window
];
const AMBIENT = [.44, .38, .46];

function bake(builder) {
  const { positions: p, colors: c } = builder, a = v(), b = v(), d = v(), n = v(), at = v(), to = v();
  for (let i = 0; i < p.length; i += 9) {
    a.fromArray(p, i); b.fromArray(p, i + 3); d.fromArray(p, i + 6);
    n.copy(b).sub(a).cross(d.sub(a)).normalize();
    for (let k = 0; k < 9; k += 3) {
      at.fromArray(p, i + k);
      const light = AMBIENT.map((x) => x * (.8 + .2 * n.y));
      for (const lamp of LAMPS) {
        to.copy(lamp.at).sub(at); const far = to.length();
        const power = lamp.power * Math.max(0, n.dot(to) / far * .8 + .2) / (1 + (far / lamp.reach) ** 2.4);
        lamp.color.forEach((x, j) => { light[j] += x * power; });
      }
      const corner = Math.min(1, .62 + Math.min(at.y + .02, at.z - ROOM.back) * .8); // dark where walls and floor meet
      for (let j = 0; j < 3; j++) c[i + k + j] *= light[j] * Math.max(.4, corner);
    }
  }
}

const ink = '#2a1a2e';
// everything that stands in the room. g: things that shine by themselves
function furnish(b, g) {
  const { left, right, back, front, top } = ROOM;
  const tile = .55, box = (x0, x1, y0, y1, z0, z1, color, bevel = .03) => block(b, x0, x1, y0, y1, z0, z1, color, bevel);
  const wall = (x0, x1, y0, y1, z, color, into = b) => into.quad(v(x0, y0, z), v(x1, y0, z), v(x1, y1, z), v(x0, y1, z), color, v(0, 0, 1));
  // chequered lino, worn
  for (let i = 0, x = left; x < right; x += tile, i++) for (let j = 0, z = back; z < front + 1; z += tile, j++) {
    const worn = ((i * 7 + j * 13) % 5) * .018, tone = new THREE.Color((i + j) % 2 ? '#d9b8a2' : '#8d4a4a').multiplyScalar(1 - worn);
    b.quad(v(x, 0, z), v(x + tile, 0, z), v(x + tile, 0, z + tile), v(x, 0, z + tile), tone);
  }
  // walls: painted boards below, plaster above
  const holes = [[DOOR.x0, DOOR.x1, 0, DOOR.top], [-10.4, -7.9, 1.25, 2.95]]; // the door and the window
  const open = (x, y) => holes.some(([x0, x1, y0, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
  for (let x = left; x < right - .01; x += .3125) for (let y = 0; y < top; y += y < 1.24 ? .3125 : .425) {
    const h = y < 1.24 ? .3125 : .425, low = y < 1.24;
    if (open(x + .15, y + h / 2)) continue;
    const tone = new THREE.Color(low ? '#3b776d' : '#86b3a4').multiplyScalar(low && Math.round((x - left) / .3125) % 2 ? .9 : 1);
    wall(x, x + .3125, y, y + h, back, tone);
  }
  box(left, DOOR.x0 - .12, 1.22, 1.32, back, back + .09, '#e9cfae'); box(DOOR.x1 + .12, right, 1.22, 1.32, back, back + .09, '#e9cfae');
  box(left, DOOR.x0 - .12, 0, .16, back, back + .06, '#e9cfae', 0); box(DOOR.x1 + .12, right, 0, .16, back, back + .06, '#e9cfae', 0);
  for (const s of [left, right]) for (let z = back; z < front; z += .8) for (let y = 0; y < top; y += .5) // the ends
    b.quad(v(s, y, z), v(s, y, z + .8), v(s, y + .5, z + .8), v(s, y + .5, z), y < 1.2 ? '#3b776d' : '#86b3a4', v(-s, 0, 0));
  for (let x = -9; x <= 9; x += 3) box(x - .11, x + .11, top - .3, top - .02, back, front, '#7a4a33', .02); // beams
  for (let x = left; x < right; x += 1.1) for (let z = back; z < front; z += 1.1) b.quad(v(x, top, z), v(x + 1.1, top, z), v(x + 1.1, top, z + 1.1), v(x, top, z + 1.1), '#5b3a35', v(0, -1, 0));

  // the roller door, half up, and the road at dusk behind it
  for (const x of [DOOR.x0 - .12, DOOR.x1]) box(x, x + .12, 0, DOOR.top + .1, back - .05, back + .12, '#e8bd3e', .01);
  for (let i = 0; i < 5; i++) box(DOOR.x0, DOOR.x1, DOOR.top - .15 * (i + 1), DOOR.top - .15 * i - .015, back - .02, back + .05, '#c9d3d0', .02);
  box(DOOR.x0 - .2, DOOR.x1 + .2, DOOR.top, DOOR.top + .34, back, back + .32, '#4d6f70', .06);
  const sky = ['#ff9d6b', '#f0788a', '#a765a8', '#5f4f9e', '#3a3a80'];
  sky.forEach((color, i) => { wall(DOOR.x0 - 1.4, DOOR.x1 + 1.4, .72 + i * .4, 1.12 + i * .4, back - 2.4, color, g); wall(-11.2, -7.2, 1.3 + i * .36, 1.66 + i * .36, back - .6, color, g); });
  for (const [x, w, h] of [[1.2, 1.6, .5], [2.6, 1.9, .8], [4.2, 2, .55], [5.4, 1.4, .8]]) g.tri(v(x - w, .7, back - 2.3), v(x + w, .7, back - 2.3), v(x, .7 + h, back - 2.3), '#46386f');
  for (const [x, w, h] of [[-10.4, 1.3, .45], [-9.2, 1.1, .62], [-8, 1.2, .4]]) g.tri(v(x - w, 1.25, back - .5), v(x + w, 1.25, back - .5), v(x, 1.25 + h, back - .5), '#46386f');
  g.quad(v(DOOR.x0 - 1.4, 0, back), v(DOOR.x1 + 1.4, 0, back), v(DOOR.x1 + .2, .72, back - 2.35), v(DOOR.x0 + .8, .72, back - 2.35), '#54457a');
  for (let i = 0; i < 4; i++) { const t = i / 4, z = back - 2.3 * t, y = .72 * t; g.quad(v(3.2 + t * .3, y + .01, z), v(3.42 + t * .25, y + .01, z), v(3.45 + t * .28, y + .11, z - .32), v(3.27 + t * .3, y + .11, z - .32), '#ffd9a8'); }

  // window frame and string lights
  for (const x of [-10.45, -9.2, -7.95]) box(x, x + .1, 1.22, 2.98, back - .04, back + .08, '#e9cfae', .01);
  for (const y of [1.2, 2.05, 2.9]) box(-10.45, -7.85, y, y + .1, back - .04, back + .1, '#e9cfae', .01);
  const bulbs = ['#ffd978', '#ff8f6b', '#8fe0c8', '#ffd978', '#f59ac0'];
  for (let i = 0; i <= 44; i++) { const x = left + i * .5, sag = Math.abs(Math.sin(i / 44 * Math.PI * 6)) * .3, y = 3.72 - sag; if (i < 44) { const y2 = 3.72 - Math.abs(Math.sin((i + 1) / 44 * Math.PI * 6)) * .3; tube(b, [[x, y + .05, back + .22, .012], [x + .5, y2 + .05, back + .22, .012]], ink, 3); } ball(g, v(x, y - .03, back + .22), .05, bulbs[i % 5], { sides: 5, rings: 3 }); }

  // the lounge: sofa, blanket, lamp, a table with mugs
  box(-9.9, -6.9, .12, .55, -4.2, -3.1, '#c2543c', .1); box(-9.9, -6.9, .5, 1.12, -4.45, -4.0, '#b04834', .12);
  for (const x of [-10.1, -7.0]) box(x, x + .34, .1, .82, -4.35, -3.05, '#a8412f', .1);
  box(-9.6, -8.5, .52, .68, -4.02, -3.16, '#d0654a', .06); box(-8.42, -7.05, .52, .68, -4.02, -3.16, '#d0654a', .06);
  ['#f1c75b', '#3f8f86', '#f3e2cf', '#7657c2'].forEach((c, i) => box(-7.95 + i * .2, -7.75 + i * .2, .66, 1.18 - i * .012, -4.3, -3.02, c, .02));
  tube(b, [[-6.55, 0, -4.0, .16], [-6.55, .06, -4.0, .03], [-6.55, 1.8, -4.0, .03]], '#3a2a3c'); lathe(g, [[.32, 1.68], [.17, 2.12]], '#ffcf87', { at: v(-6.55, 0, -4.0), sides: 8 });
  lathe(b, [[.42, .4], [.44, .46], [.42, .48]], '#7a4a33', { at: v(-7.7, 0, -2.2), sides: 9 }); tube(b, [[-7.7, 0, -2.2, .09], [-7.7, .42, -2.2, .05]], '#4a2f2a');
  for (const [x, z, c] of [[-7.85, -2.1, '#e5432d'], [-7.5, -2.3, '#3f8f86']]) lathe(b, [[.055, .48], [.06, .6]], c, { at: v(x, 0, z), sides: 7 });

  // trophies on a shelf, and a rack of helmets
  box(-5.9, -3.2, 2.32, 2.4, back, back + .42, '#7a4a33', .01); box(-5.9, -3.2, 1.72, 1.8, back, back + .42, '#7a4a33', .01);
  for (const [i, x] of [-5.6, -5.05, -4.4, -3.85, -3.45].entries()) { const s = [1, .72, 1.15, .66, .85][i], c = ['#f2c14e', '#cfd8dd', '#f2c14e', '#d08a55', '#f2c14e'][i]; lathe(b, [[.13 * s, 0], [.12 * s, .05 * s], [.03 * s, .1 * s], [.035 * s, .2 * s], [.13 * s, .3 * s], [.16 * s, .5 * s]], c, { at: v(x, 2.4, back + .22), sides: 8 }); }
  for (const [i, x] of [-5.55, -4.9, -4.25, -3.6].entries()) { ball(b, v(x, 1.99, back + .24), [.19, .19, .2], ['#e5432d', '#f3e2cf', '#3d63cf', '#f2c230'][i], { sides: 9, rings: 5 }); box(x - .13, x + .13, 1.95, 2.05, back + .34, back + .46, ink, .02); }
  box(-6.0, -3.1, .1, .95, back, back + .5, '#7a4a33', .02); for (let i = 0; i < 3; i++) { box(-5.9 + i * .95, -5.02 + i * .95, .18, .87, back + .48, back + .54, '#94603f', .02); ball(b, v(-5.46 + i * .95, .55, back + .57), .035, '#f2c14e', { sides: 5, rings: 3 }); }
  // the club television: always the same race
  box(-5.2, -4.2, .95, 1.62, back + .04, back + .5, '#4a3340', .06); tube(b, [[-4.7, 1.62, -4.4, .01], [-4.95, 1.95, -4.4, .01]], '#cfd8dd', 3); 

  // the workshop: bench, tool wall, a red cabinet, lockers, tyres
  box(5.7, 9.2, .82, .94, back, back + .95, '#b98350', .02); for (const x of [5.75, 9.0]) box(x, x + .14, 0, .82, back + .1, back + .85, '#7a4a33', .01); box(5.9, 9.0, .3, .36, back + .1, back + .8, '#8d5c3c', .01);
  box(5.75, 9.15, 1.42, 2.75, back, back + .05, '#e2bd8d', .01);
  const tool = (x, y, h, c, head) => { box(x - .03, x + .03, y - h, y, back + .06, back + .1, c, .01); if (head) box(x - .1, x + .1, y - .04, y + .08, back + .05, back + .13, '#aab6bd', .02); };
  for (const [i, x] of [6.0, 6.3, 6.6, 6.9, 7.2].entries()) tool(x, 2.5 - (i % 2) * .05, .42 + i * .05, ['#e5432d', '#f2c230', '#3d63cf'][i % 3], i % 2 === 0);
  for (const [i, x] of [7.6, 7.95, 8.25, 8.5, 8.7].entries()) lathe(b, [[.17 - i * .022, 0], [.17 - i * .022, .02]], '#aab6bd', { at: v(x, 2.42 - (i % 2) * .4, back + .08), sides: 8 });
  for (const [i, x] of [6.1, 6.5, 7.0].entries()) lathe(b, [[.09, .94], [.09, 1.16]], ['#3f8f86', '#f2c230', '#e5432d'][i], { at: v(x, 0, -4.15), sides: 7 });
  box(7.7, 8.5, .94, 1.2, -4.3, -3.95, '#3d63cf', .04); tube(b, [[7.9, 1.28, -4.12, .02], [8.3, 1.28, -4.12, .02]], ink, 4);
  box(9.35, 10.3, .1, 1.15, back + .05, back + .75, '#d23c2b', .03); for (let i = 0; i < 5; i++) box(9.42, 10.23, .18 + i * .19, .33 + i * .19, back + .74, back + .79, '#e85a42', .015);
  for (const [i, z] of [[0, 0], [1, 0], [2, 0], [0, .72], [1, .72]]) lathe(b, [[.2, 0], [.34, .02], [.36, .1], [.34, .2], [.2, .22]], i % 2 ? '#3a2f42' : '#30263a', { at: v(5.35, i * .23, -3.2 + z), sides: 11 });
  for (const [i, x] of [10.5, 10.75].entries()) box(x, x + .06, .16, 1.9 - i * .1, back + .06, back + .1, i ? '#f3e2cf' : '#e5432d', .01); // brooms
  // pendant lamps
  for (const [x, z] of [[-.2, .6], [7, -2.6]]) { tube(b, [[x, top, z, .012], [x, 3.62, z, .012]], ink, 3); lathe(b, [[.05, 3.62], [.12, 3.56], [.36, 3.32]], '#2f8f5b', { at: v(x, 0, z), sides: 10 }); ball(g, v(x, 3.34, z), .1, '#fff0bd', { sides: 6, rings: 4 }); }
  // near the camera, for wide screens: an oil drum and tyres on the right, a crate of bottles on the left
  lathe(b, [[.36, 0], [.38, .04], [.36, .32], [.385, .36], [.36, .4], [.36, .7], [.38, .74], [.33, .76]], '#1f8a86', { at: v(4.75, 0, .4), sides: 12 });
  for (let i = 0; i < 3; i++) lathe(b, [[.22, 0], [.38, .02], [.41, .12], [.38, .24], [.22, .26]], '#30263a', { at: v(5.7, i * .27, 0), sides: 12 });
  wheel(b, 5.35, .4, .95, .4, .24, { tyre: '#30263a', rim: '#f2c14e', hub: '#d23c2b' });
  box(-4.6, -3.9, 0, .4, -.9, -.4, '#c9945a', .02); for (let i = 0; i < 6; i++) lathe(b, [[.055, .3], [.055, .5], [.022, .56], [.022, .62]], i % 2 ? '#5b8c37' : '#7a4326', { at: v(-4.45 + (i % 3) * .2, 0, -.78 + Math.floor(i / 3) * .25), sides: 6 });
  // the rug the kart stands on
  const rug = [['#7a2e3a', 1.86], ['#f3e2cf', 1.7], ['#1f8a86', 1.6], ['#f2c14e', 1.24], ['#c2543c', 1.14]];
  rug.forEach(([color, r], i) => { const y = .008 + i * .004, n = 28; for (let k = 0; k < n; k++) { const p = (a, s) => v(Math.sin(a) * r * 1.12 * s, y, Math.cos(a) * r * .92 * s), a = k / n * Math.PI * 2, c = (k + 1) / n * Math.PI * 2; b.tri(p(a, .5), p(a, 1), p(c, 1), color); b.tri(p(a, .5), p(c, 1), p(c, .5), color); b.tri(v(0, y, 0), p(a, .5), p(c, .5), color); } });
}

// Paint on the wall: the driver's number, as big as a person. A driver you haven't signed has only the outline.
function numberSign() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 192;
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; map.minFilter = THREE.LinearFilter; map.generateMipmaps = false;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.72, 2.04), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  mesh.position.set(.72, 1.06, ROOM.back + .1);
  const paint = (id, outline) => {
    const pen = canvas.getContext('2d'), { number, ink: color, second } = fileOf(id);
    pen.clearRect(0, 0, 256, 192);
    pen.font = `${number.length > 1 ? 206 : 226}px "Jersey 25", "Barlow Condensed", sans-serif`; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'miter';
    if (!outline) { pen.fillStyle = second; pen.fillText(number, 136, 108); }
    pen.strokeStyle = '#fff1e4'; pen.lineWidth = outline ? 7 : 12; pen.strokeText(number, 128, 100);
    if (outline) { pen.globalCompositeOperation = 'destination-out'; pen.fillText(number, 128, 100); pen.globalCompositeOperation = 'source-over'; } else { pen.fillStyle = color; pen.fillText(number, 128, 100); }
    map.needsUpdate = true;
  };
  return { mesh, paint };
}

export class Clubhouse {
  constructor() {
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#2a1a2e');
    this.camera = new THREE.PerspectiveCamera(30, 1, .1, 40);
    const room = new Builder(), shine = new Builder();
    furnish(room, shine); bake(room);
    this.walls = room.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })); this.glow = shine.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.walls.receiveShadow = this.glow.receiveShadow = false;
    for (const o of [this.walls, this.glow]) { o.matrixAutoUpdate = false; o.frustumCulled = false; }
    this.sign = numberSign();
    // the television: a road with a kart on it, four pictures long
    const tv = document.createElement('canvas'); tv.width = 32; tv.height = 20; this.tv = { canvas: tv, map: new THREE.CanvasTexture(tv), shown: -1 };
    this.tv.map.magFilter = THREE.NearestFilter; this.tv.map.minFilter = THREE.NearestFilter; this.tv.map.generateMipmaps = false; this.tv.map.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(.74, .46, 16, 10), new THREE.MeshBasicMaterial({ map: this.tv.map })); screen.position.set(-4.76, 1.29, ROOM.back + .505);
    // light for the kart itself
    this.fill = new THREE.HemisphereLight('#ffe6cc', '#6b4a63', 1.7);
    this.key = new THREE.DirectionalLight('#ffd9a0', 2.7); this.key.position.set(2.4, 5, 4.2); this.key.castShadow = true;
    Object.assign(this.key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 12 }); this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.radius = 3; this.key.shadow.bias = -.0006;
    this.rim = new THREE.DirectionalLight('#a99bff', 1.5); this.rim.position.set(3.5, 2.6, -4.5);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#1c0f22', opacity: .5 })); this.floor.position.y = .034; this.floor.receiveShadow = true;
    // a soft dark spot under each kart, also without shadows
    const spot = document.createElement('canvas'); spot.width = spot.height = 32; const pen = spot.getContext('2d'), shade = pen.createRadialGradient(16, 16, 3, 16, 16, 16); shade.addColorStop(0, '#1c0f22d0'); shade.addColorStop(.55, '#1c0f2290'); shade.addColorStop(1, '#1c0f2200'); pen.fillStyle = shade; pen.fillRect(0, 0, 32, 32);
    const dark = new THREE.DataTexture(new Uint8Array(pen.getImageData(0, 0, 32, 32).data), 32, 32); dark.magFilter = THREE.LinearFilter; dark.needsUpdate = true; // plain data: the software renderer knows it as a shadow
    this.under = new THREE.MeshBasicMaterial({ color: '#1c0f22', map: dark, transparent: true, depthWrite: false }); this.underShape = new THREE.PlaneGeometry(1.9, 2.9).rotateX(-Math.PI / 2);
    this.scene.add(this.walls, this.glow, this.sign.mesh, screen, this.fill, this.key, this.rim, this.floor);
    this.guests = []; this.time = 0; this.turn = 0; this.turnGoal = 0; this.hold = 0; this.dim = 0; this.dimGoal = 0; this.punch = 0; this.pointer = { x: 0, y: 0 };
    this.eye = new THREE.Vector3(); this.at = new THREE.Vector3(); this.lens = { x: .5, y: .5, slope: .3 }; this.shot = null; this.bits = null;
    globalThis.document?.fonts?.load?.('40px "Jersey 25"').then(() => { if (this.shown) this.sign.paint(...this.shown); }, () => {});
  }

  get parked() { return this.guests.find((g) => !g.leaving) ?? null; }

  // a new kart for the middle of the room. same: only the paint changed, so it stays where it is. still: reduced motion
  bring(view, driver, { same = false, still = false } = {}) {
    const old = this.parked, guest = { view, id: driver, at: still || same ? 0 : -5.4, speed: 0, leaving: false, nose: 0, noseSpeed: 0, acting: same && old?.id === driver ? old.acting : new Acting(driver), blink: null };
    for (const g of [...this.guests]) if (same || still) this.drop(g); else { g.leaving = true; g.acting.running.length = 0; }
    guest.under = new THREE.Mesh(this.underShape, this.under); guest.under.position.y = .032; view.root.add(guest.under);
    guest.blink = blinkFrames(view.driver, driver);
    this.guests.push(guest); this.scene.add(view.root);
    if (same) guest.noseSpeed = .5; else if (still) guest.acting.hello(); else this.greetAt = guest;
    this.punch = same ? .25 : 1;
    if (!same) { this.turnGoal = 0; this.hold = 0; }
  }
  drop(g) { g.blink?.dispose(); this.scene.remove(g.view.root); g.view.pose.dispose(); this.guests.splice(this.guests.indexOf(g), 1); }
  hello() { this.parked?.acting.hello(); this.punch = 1; }
  // locked: the big lights go down and one lamp stays on. A free agent is something to look at
  spotlight(id, locked) { this.dimGoal = locked ? 1 : 0; if (this.shown?.[0] !== id || this.shown?.[1] !== locked) { this.shown = [id, locked]; this.sign.paint(id, locked); this.signIn = 0; } }
  rotate(by) { this.turnGoal += by; this.hold = 6; }

  animate(dt, still) {
    this.time += dt;
    this.hold = Math.max(0, this.hold - dt);
    if (!this.hold && this.turnGoal) { this.turnGoal = 0; this.turn = ((this.turn + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; } // back to the front, the short way round
    this.turn = still ? this.turnGoal : damp(this.turn, this.turnGoal, 6, dt);
    this.dim = still ? this.dimGoal : damp(this.dim, this.dimGoal, 5, dt);
    this.punch = damp(this.punch, 0, 3.2, dt);
    this.signIn = still ? 1 : Math.min(1, (this.signIn ?? 1) + dt * 3.5);
    for (const g of [...this.guests]) {
      const { view } = g, before = g.speed;
      if (g.leaving) { g.speed = Math.min(13, g.speed + 21 * dt); g.at += g.speed * dt; }
      else { const wish = -g.at * 4.4; g.speed = g.at < -.004 ? clamp(wish, 0, 9) : 0; g.at = g.at < -.004 ? Math.min(0, g.at + g.speed * dt) : 0; }
      if (g.at > 6.2) { this.drop(g); continue; }
      if (g === this.greetAt && g.at > -.5) { g.acting.hello(); this.greetAt = null; }
      const push = dt > 0 ? clamp((g.speed - before) / dt, -24, 24) : 0; // braking dips the nose, pulling away lifts it
      const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps;
      for (let i = 0; i < steps; i++) { g.noseSpeed += (-g.nose * 190 - g.noseSpeed * 13 - push * .5) * h; g.nose += g.noseSpeed * h; }
      const yaw = PARK + (g.leaving ? 0 : this.turn);
      view.root.rotation.y = yaw; view.root.position.set(Math.sin(PARK) * g.at, .036, Math.cos(PARK) * g.at);
      const gaze = Math.atan2(this.eye.x - view.root.position.x, this.eye.z - view.root.position.z) - yaw;
      const pose = g.acting.update(dt, Math.atan2(Math.sin(gaze), Math.cos(gaze)), still), t = g.acting.time;
      view.chassis.position.y = (still ? 0 : .003 * Math.sin(t * 13)) + pose.rev * .008 * Math.sin(t * 34);
      view.chassis.rotation.set(clamp(g.nose, -.08, .08) - pose.rev * .02, 0, pose.rev * .008 * Math.sin(t * 11));
      for (const w of view.wheels) { w.part.rotation.x = (w.part.rotation.x + g.speed / w.radius * dt) % (Math.PI * 2); }
      view.pose.update({ ...pose, pitch: pose.pitch + g.nose * 1.6, headPitch: pose.headPitch + g.nose * .7, time: still ? 0 : t, pace: clamp(g.speed / 26, 0, .4) }, dt);
      const { ear_L, ear_R, tail_1, tail_2, tail_3 } = view.pose.bones;
      ear_L?.rotateZ(pose.ear[0]); ear_R?.rotateZ(-pose.ear[1]);
      if (tail_1 && tail_3) { // the bones aren't chained: carry each one along with the one before it
        tail_1.rotateX(pose.tail[1]); tail_1.rotateY(.42 * pose.tail[0]); view.pose.follow(tail_2, tail_1); tail_2.rotateX(.2); tail_2.rotateY(.3 * pose.tail[0]); view.pose.follow(tail_3, tail_2); tail_3.rotateX(.18); tail_3.rotateY(.2 * pose.tail[0]);
      }
      g.blink?.show(pose.shut, pose.wink);
    }
    const level = 1 - this.dim * .62;
    this.walls.material.color.setRGB(level, level * (1 - this.dim * .03), level * (1 + this.dim * .12)); this.glow.material.color.setScalar(1 - this.dim * .45);
    this.fill.intensity = 1.7 - this.dim * .75; this.rim.intensity = 1.5 + this.dim * 1.6;
    this.sign.mesh.material.opacity = this.signIn * (1 - this.dim * .25) * .94;
    const picture = Math.floor(this.time * 5) % 4;
    if (picture !== this.tv.shown) { this.tv.shown = picture; this.paintTv(picture); }
    if (this.bits) this.bits.update(dt);
  }
  paintTv(n) {
    const pen = this.tv.canvas.getContext('2d');
    pen.fillStyle = '#8fd0e8'; pen.fillRect(0, 0, 32, 8); pen.fillStyle = '#6fae5c'; pen.fillRect(0, 8, 32, 12);
    for (let y = 8; y < 20; y++) { const w = (y - 6) * 1.7, bend = Math.sin(this.time * .7) * (20 - y) * .5; pen.fillStyle = (y + n) % 4 < 2 ? '#e5432d' : '#fff1e4'; pen.fillRect(15 - w / 2 + bend, y, w + 2, 1); pen.fillStyle = '#4a4058'; pen.fillRect(16 - w / 2 + bend, y, w, 1); }
    pen.fillStyle = '#f2c230'; pen.fillRect(14 + n % 2, 15, 5, 3); pen.fillStyle = '#2a1a2e'; pen.fillRect(13 + n % 2, 17, 2, 2); pen.fillRect(18 + n % 2, 17, 2, 2);
    this.tv.map.needsUpdate = true;
  }

  // aims the camera for a screen; glides there from wherever it was. free: the part of the picture no menu covers, as fractions
  frame(name, w, h, dt, still, { x = .5, y = .5, wide = 1, tall = 1 } = {}) {
    const shot = SHOTS[name] ?? SHOTS.vehicle, first = !this.shot, k = first || still ? 1 : 1 - Math.exp(-4.6 * dt), { camera, lens } = this, t = this.time, sway = still ? 0 : 1;
    this.shot = name;
    this.eye.lerp(point.fromArray(shot.eye), k); this.at.lerp(point.fromArray(shot.at), k);
    const far = this.eye.distanceTo(this.at), slope = Math.min(1.2, Math.max(shot.tall / tall, shot.wide / wide / (w / h)) / 2 / far);
    lens.x = lerp(lens.x, x, k); lens.y = lerp(lens.y, y, k); lens.slope = lerp(lens.slope, slope, k);
    camera.aspect = w / h; camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(lens.slope));
    camera.position.copy(this.eye).add(point.set((.05 * Math.sin(t * .31) + .1 * this.pointer.x) * sway, (.03 * Math.sin(t * .43) - .05 * this.pointer.y) * sway, -.3 * this.punch * sway));
    camera.lookAt(this.at);
    camera.setViewOffset(w, h, (.5 - lens.x) * w, (.5 - lens.y) * h, w, h);
    camera.updateProjectionMatrix();
  }
}
const point = new THREE.Vector3();

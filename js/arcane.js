import * as THREE from 'three';

// Arcane Ascension: rings of runes that turn round Merlor's kart while it hangs in the air, and drift apart when it's over.
// One little texture and one geometry for all of them; made the first time somebody does the trick.
let shared = null;
function runes() {
  if (shared) return shared;
  const plate = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  if (typeof document === 'undefined') return shared = { map: null, plate }; // the tests have no canvas
  const SIZE = 256, canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d');
  pen.translate(SIZE / 2, SIZE / 2);
  pen.lineCap = 'square';
  const circle = (r, width, color) => { pen.lineWidth = width; pen.strokeStyle = color; pen.beginPath(); pen.arc(0, 0, r, 0, Math.PI * 2); pen.stroke(); };
  circle(120, 4, '#7fb0ff'); circle(88, 3, '#a78bff'); circle(60, 2, '#5c7dff');
  // invented letters: strokes between nine points
  const spots = [[-7, -11], [0, -11], [7, -11], [-7, 0], [0, 0], [7, 0], [-7, 11], [0, 11], [7, 11]];
  const LETTERS = ['71 13 15', '06 02 34', '17 30 32', '60 04 42 28', '71 35', '08 26', '61 18 35', '02 24 40 47', '06 05 53', '17 68 13'];
  for (let k = 0; k < 16; k++) {
    pen.save();
    pen.rotate(k / 16 * Math.PI * 2);
    pen.translate(0, -104);
    pen.lineWidth = 3; pen.strokeStyle = k % 4 ? '#bfe4ff' : '#ffffff';
    pen.beginPath();
    for (const [a, b] of LETTERS[k * 7 % 10].split(' ')) { pen.moveTo(...spots[a]); pen.lineTo(...spots[b]); }
    pen.stroke();
    pen.restore();
  }
  pen.lineWidth = 2; pen.strokeStyle = '#8f9bff';
  for (const turn of [0, Math.PI / 4]) { pen.save(); pen.rotate(turn); pen.strokeRect(-61, -61, 122, 122); pen.restore(); }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter; // the same chunky pixels as the rest of the night
  shared = { map, plate };
  return shared;
}

const RINGS = [[1.75, 0.1, 1], [1.3, 0.95, -1.6], [0.8, 1.75, 2.4]]; // size, height, how fast it turns
export class Arcane {
  constructor(root) {
    const { map, plate } = runes();
    this.group = new THREE.Group();
    this.level = 0; this.time = 0;
    this.rings = RINGS.map(([size, height, speed]) => {
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0, fog: false });
      const mesh = new THREE.Mesh(plate, material);
      mesh.renderOrder = 4;
      this.group.add(mesh);
      return { mesh, size, height, speed };
    });
    root.add(this.group);
  }

  // power 0..1 while the trick lasts; afterwards the rings open up and fade
  update(power, dt) {
    this.time += dt;
    const falling = power < this.level;
    this.level = falling ? Math.max(power, this.level - dt * 3.2) : power;
    this.open = falling ? (this.open ?? 0) + dt * 2.4 : 0;
    this.group.visible = this.level > 0.01;
    if (!this.group.visible) return;
    this.rings.forEach(({ mesh, size, height, speed }, i) => {
      mesh.rotation.y = this.time * speed * 2.2;
      mesh.rotation.x = Math.sin(this.time * 2 + i) * 0.12;
      mesh.position.y = height + (falling ? this.open * 0.5 * (i - 1) : (1 - this.level) * -0.5);
      mesh.scale.setScalar(size * (falling ? 1 + this.open * 0.7 : 0.4 + 0.6 * this.level));
      mesh.material.opacity = this.level * (i ? 0.85 : 1);
    });
  }

  dispose() { this.group.removeFromParent(); for (const { mesh } of this.rings) mesh.material.dispose(); }
}

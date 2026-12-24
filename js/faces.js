// Blinking for drivers whose eyes are painted. Nothing in the model files changes: these are copies of the face with the lids down.
import * as THREE from 'three';

// where the eyes are on the 512 pixel picture, as in blender/models.py: beside the nose, up, half width, half height
const EYES = { cat: [.128, .022, .07, .06], starsky: [.128, .022, .072, .058], dog: [.128, .03, .06, .05], sloth: [.122, .002, .043, .04], frog: [.102, .018, .052, .04], toucan: [.102, .014, .05, .042], elf: [.102, .016, .05, .04], otter: [.128, -.008, .105, .082] };
const MIDDLE = 128, SCALE = 320;

function lids(image, [ex, ez, rx, rz], shut, sides) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0);
  for (const side of sides) {
    const x = MIDDLE + side * ex * SCALE, y = MIDDLE - ez * SCALE, w = rx * SCALE + 3, h = rz * SCALE + 3;
    const around = Array.from({ length: 16 }, (_, i) => pen.getImageData(Math.round(x + Math.cos(i / 8 * Math.PI) * w * 1.2), Math.max(0, Math.round(y + Math.sin(i / 8 * Math.PI) * h * 1.2)), 1, 1).data);
    const [r, g, b] = [0, 1, 2].map((c) => around.map((p) => p[c]).sort((a, z) => a - z)[8]); // the fur or skin round the eye, whatever the eyebrow does
    pen.save(); pen.beginPath(); pen.ellipse(x, y, w, h, 0, 0, Math.PI * 2); pen.clip();
    pen.fillStyle = `rgb(${r},${g},${b})`;
    const low = y - h + 2 * h * shut * .92;
    pen.beginPath(); pen.moveTo(x - w, y - h); pen.lineTo(x + w, y - h); pen.lineTo(x + w, low - h * .25); pen.quadraticCurveTo(x, low + h * .3, x - w, low - h * .25); pen.closePath(); pen.fill();
    pen.strokeStyle = '#3a2620'; pen.lineWidth = 3; pen.lineCap = 'round'; pen.beginPath(); pen.moveTo(x - w + 3, low - h * .25); pen.quadraticCurveTo(x, low + h * .3, x + w - 3, low - h * .25); pen.stroke();
    pen.restore();
  }
  return canvas;
}
const drawn = new Map(); // driver -> its three pictures, painted once

// model: the driver as drawn. Gives back show(shut, wink) and dispose(), or null for somebody without lids
export function blinkFrames(model, id) {
  const eyes = EYES[id], faces = [];
  if (!eyes) return null;
  model.traverse((o) => { if (o.isSkinnedMesh && o.material.map?.image?.width === 512) faces.push(o); });
  if (!faces.length) return null;
  const original = faces[0].material.map, shared = faces[0].material, textures = [];
  if (!drawn.has(id)) drawn.set(id, [lids(original.image, eyes, .5, [-1, 1]), lids(original.image, eyes, 1, [-1, 1]), lids(original.image, eyes, 1, [1])]);
  const material = shared.clone(); // models share materials: never change the map of the original
  material.onBeforeCompile = shared.onBeforeCompile; material.customProgramCacheKey = shared.customProgramCacheKey;
  for (const o of faces) if (o.material === shared) o.material = material;
  const texture = (i) => (textures[i] ??= Object.assign(new THREE.CanvasTexture(drawn.get(id)[i]), { flipY: original.flipY, colorSpace: original.colorSpace, magFilter: original.magFilter, minFilter: original.minFilter, anisotropy: original.anisotropy }));
  return {
    show(shut, wink = 0) { const map = wink ? texture(2) : shut > .72 ? texture(1) : shut > .3 ? texture(0) : original; if (material.map !== map) material.map = map; },
    dispose() { for (const t of textures) t?.dispose(); material.dispose(); },
  };
}

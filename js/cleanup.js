// Materials that every race uses again (made once, kept in a module) stay on the graphics chip: building their programs takes long.
// A list instead of a mark on the material, because a clone (a ghost, somebody's shiny visor) would inherit the mark.
const SHARED = new WeakSet();
export const shared = (material) => { SHARED.add(material); return material; };

// Gives back everything a race put on the graphics chip. JavaScript tidies up its own memory, but not that: without this
// every race left a bit behind, until a console ran out and showed a white screen. Models used again are simply sent again.
export function freeScene(scene, renderer) {
  const geometries = new Set(), materials = new Set();
  scene.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.isInstancedMesh) o.dispose();
    if (o.isSkinnedMesh) o.skeleton?.dispose();
    if (o.material) for (const m of [o.material].flat()) if (!SHARED.has(m)) materials.add(m);
    if (o.isLight) o.dispose?.();
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) { material.map?.dispose(); material.dispose(); } // a picture that something else uses too is simply sent again
  scene.clear();
  renderer?.renderLists?.dispose();
}

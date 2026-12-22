// Gives back everything a race put on the graphics chip. JavaScript tidies up its own memory, but not that: without this
// every race left a bit behind, until a console ran out and showed a white screen. Models used again are simply sent again.
export function freeScene(scene, renderer) {
  const geometries = new Set();
  scene.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.isInstancedMesh) o.dispose();
    if (o.isSkinnedMesh) o.skeleton?.dispose();
    if (o.isSprite) { o.material.map?.dispose(); o.material.dispose(); } // name tags
    if (o.isLight) o.dispose?.();
  });
  for (const geometry of geometries) geometry.dispose();
  scene.clear();
  renderer?.renderLists?.dispose();
}

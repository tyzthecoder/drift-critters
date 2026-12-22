import * as THREE from 'three';
import { instancedProp } from './models.js?v=20261222-driftcoins';
import { World } from './track.js?v=20261222-driftcoins';

// Flat ground made of ordinary meshes. Only test.html uses this map.
class TestWorld extends World {
  constructor() {
    super();
    this.ground = [];
    this.ray = new THREE.Raycaster();
    this.ray.ray.direction.set(0, -1, 0);
    this.hits = [];
    this.found = { y: 0, normal: new THREE.Vector3() };
  }

  addGround(mesh) {
    mesh.receiveShadow = true;
    mesh.updateMatrixWorld();
    this.ground.push(mesh);
    this.group.add(mesh);
  }

  raycastDown(x, y, z, reach) {
    this.ray.ray.origin.set(x, y, z);
    this.ray.far = reach;
    this.hits.length = 0;
    this.ray.intersectObjects(this.ground, false, this.hits);
    if (!this.hits.length) return null;
    const { point, face, object } = this.hits[0];
    this.found.y = point.y;
    this.found.normal.copy(face.normal).transformDirection(object.matrixWorld);
    return this.found.normal.y > 0.3 ? this.found : null;
  }
}

function pixelTexture(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Flat playground: ramps, bumps, walls and cones.
export async function createTestTrack() {
  const world = new TestWorld();
  const HALF = 90;
  const lambert = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

  const tiles = pixelTexture(32, (pen) => {
    pen.fillStyle = '#93b783';
    pen.fillRect(0, 0, 32, 32);
    pen.fillStyle = '#89ad7a';
    pen.fillRect(0, 0, 16, 16);
    pen.fillRect(16, 16, 16, 16);
  });
  tiles.repeat.set(HALF / 5, HALF / 5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tiles }));
  world.addGround(floor);

  const barrier = (x, z, length, depth, height) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, height, depth), lambert('#a6a5a8'));
    mesh.position.set(x, height / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    world.solids.push(mesh);
    world.barriers.push(mesh);
    world.group.add(mesh);
    return mesh;
  };
  for (const side of [1, -1]) {
    barrier(0, side * (HALF + 0.5), HALF * 2 + 2, 1, 1.3);
    barrier(side * (HALF + 0.5), 0, HALF * 2 + 2, 1, 1.3).rotation.y = Math.PI / 2;
    world.addWall(-HALF, side * HALF, HALF, side * HALF);
    world.addWall(side * HALF, -HALF, side * HALF, HALF);
  }

  // free-standing walls to scrape along
  for (const [x, z, length, depth] of [[-38, 30, 26, 1.5], [-52, 12, 1.5, 24], [42, -40, 20, 1.5], [30, -52, 1.5, 14]]) {
    barrier(x, z, length, depth, 1.6);
    const l = x - length / 2, r = x + length / 2, n = z - depth / 2, f = z + depth / 2;
    world.addWall(l, n, r, n);
    world.addWall(l, f, r, f);
    world.addWall(l, n, l, f);
    world.addWall(r, n, r, f);
  }

  // ramps, climbing towards +Z (or the other way when flipped)
  const ramp = (x, z, width, length, height, flip) => {
    const w = width / 2, l = length / 2;
    const shape = new THREE.BufferGeometry();
    const A = [-w, 0, -l], B = [w, 0, -l], C = [w, height, l], D = [-w, height, l], E = [w, 0, l], F = [-w, 0, l];
    shape.setAttribute('position', new THREE.Float32BufferAttribute([A, D, C, A, C, B, B, C, E, A, F, D, D, F, E, D, E, C].flat(), 3));
    shape.computeVertexNormals();
    const mesh = new THREE.Mesh(shape, lambert('#e8bd66'));
    mesh.position.set(x, 0, z);
    mesh.rotation.y = flip ? Math.PI : 0;
    mesh.castShadow = true;
    world.addGround(mesh);
    world.solids.push(mesh);
    const s = flip ? -1 : 1;
    world.addWall(x - w, z - l * s, x - w, z + l * s, 0, height);
    world.addWall(x + w, z - l * s, x + w, z + l * s, 0, height);
    world.addWall(x - w, z + l * s, x + w, z + l * s, height);
  };
  ramp(0, 30, 7, 9, 1.5);
  ramp(14, 30, 7, 12, 3);
  ramp(60, 20, 8, 10, 2.2, true);

  // a patch of soft bumps that fades out at its edges
  const bumps = new THREE.PlaneGeometry(22, 44, 22, 66).rotateX(-Math.PI / 2);
  const spot = bumps.attributes.position;
  for (let i = 0; i < spot.count; i++) {
    const x = spot.getX(i), z = spot.getZ(i);
    const edge = Math.min(1, (11 - Math.abs(x)) / 3, (22 - Math.abs(z)) / 4);
    spot.setY(i, 0.01 + Math.max(0, edge) * 0.55 * (1 - Math.cos(z * 0.75)));
  }
  bumps.computeVertexNormals();
  const bumpMesh = new THREE.Mesh(bumps, lambert('#c9a878'));
  bumpMesh.position.set(-25, 0, -45);
  world.addGround(bumpMesh);

  const cones = [];
  for (const [cx, cz, radius] of [[45, 55, 9], [-60, -50, 14]]) {
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      cones.push({ x: cx + Math.sin(a) * radius, z: cz + Math.cos(a) * radius, turn: a });
    }
  }
  world.group.add(await instancedProp('cone', cones));
  world.group.updateMatrixWorld(true);
  return world;
}

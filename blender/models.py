"""Builds the Drift Critters models and exports them to /models as .glb.

Run inside Blender:  exec(compile(open(PATH).read(), PATH, "exec"), {"__file__": PATH, "__name__": "models"})
Models face -Y here, which becomes +Z in three.js. The driver's left is +X in both.

Style: chunky cute shapes, few segments, flat shaded, one small pixel texture per model. Each object is
modelled as simple overlapping solids which are then fused, so it ends up as one watertight skin.
"""
import bpy, bmesh, json, math, os
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREVIEWS = os.path.join(ROOT, "blender", "previews")

PALETTE = {
    "red": "D66A60", "red_dark": "AC4B4E", "cream": "F3E6CC", "yellow": "E8BD66",
    "tyre": "443F4E", "metal": "A5AEBB", "metal_dark": "6E7486", "seat": "59658C",
    "fur": "E89B5A", "fur_shade": "CF8347", "fur_stripe": "BC6C3F", "pink": "E5959E", "ink": "2F2836",
    "white": "FAF6EE", "teal": "58AEA6", "teal_dark": "418886",
    "tan": "DDB88C", "tan_dark": "C29A6E", "brown": "94664B", "frog": "8DB96B", "frog_dark": "6A9653",
    "frog_belly": "DCE0A8", "bone": "EEE7D3", "bone_dark": "C9BDA4", "grape": "8573A8", "sky": "7FB2CC",
    "glow": "FFE29A", "bark": "8A6450", "pine": "5F9070", "pine_dark": "4C7A62", "leaf": "8FB765",
    "leaf_dark": "719B55", "stone": "A6A5A8", "stone_dark": "817F88", "wood": "8F6B52", "wood_light": "B58D68",
    "cone": "E88B4E", "iron": "4F5063",
    "skin": "F1C9A5", "skin_shade": "D9A988", "feather": "38323F", "beak": "F59A3C", "blue": "5F9BD3",
    "sloth": "8E7D69", "sloth_dark": "5E5143", "otter": "7E5539", "otter_dark": "5A3A26", "otter_light": "9E7150",
    # new colours go at the end: js/models.js finds them by position (SWATCHES)
    "alien": "86CF62", "alien_dark": "5BA548", "alien_light": "BCEB8C", "tabby": "9A7D5C", "tabby_dark": "3D3029",
    "tabby_belly": "C2925F", "amber": "D9B344", "nose": "B8705A",
}


# ---------------------------------------------------------------- textures

class Canvas:
    """One model's pixel texture. Flat colour swatches, 8 px each, sit along the bottom."""

    def __init__(self, name, size):
        self.name, self.size = name, size
        self.px = np.ones((size, size, 4), dtype=np.float32)
        for i, color in enumerate(PALETTE):
            row, col = divmod(i, size // 8)
            self.rect(col * 8, row * 8, 8, 8, color)

    def rect(self, x, y, w, h, color):
        self.px[y:y + h, x:x + w, :3] = [int(PALETTE[color][i:i + 2], 16) / 255 for i in (0, 2, 4)]

    def ellipse(self, cx, cy, rx, ry, color, above=-999):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if y >= above and ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1:
                    self.rect(x, y, 1, 1, color)

    def swatch(self, color):
        row, col = divmod(list(PALETTE).index(color), self.size // 8)
        return (col * 8 + 4) / self.size, (row * 8 + 4) / self.size

    def material(self):
        for store in (bpy.data.materials, bpy.data.images):
            if store.get(self.name):
                store.remove(store[self.name])
        img = bpy.data.images.new(self.name, self.size, self.size)
        img.pixels.foreach_set(self.px.ravel())
        img.pack()
        mat = bpy.data.materials.new(self.name)
        mat.use_nodes = True
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image, tex.interpolation = img, "Closest"
        bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Roughness"].default_value = 1
        bsdf.inputs["Specular IOR Level"].default_value = 0
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        return mat


FACES = ("derpy", "sleepy", "shocked", "smug")


def paint_face(c, cx, cy, look, lid, nose="pink", eye="white", pupil="ink", mouth_drop=11):
    """Eyes, nose and mouth around pixel (cx, cy), the point between the eyes. lid is the eyelid colour."""
    my = cy - mouth_drop
    def dots(color, *points):
        for x, y in points:
            c.rect(cx + x, cy + y, 1, 1, color)
    # per eye: pupil offset x, y and the eyelid's bottom edge, all relative to the eye centre
    eyes = {
        "derpy": ((-4, -4, 1), (1, -2, 2)),       # pupils drift apart, lids at uneven heights
        "sleepy": ((-1, -4, -2), (-1, -4, -2)),
        "shocked": ((-1, -1, 99), (-1, -1, 99)),
        "smug": ((1, -2, 1), (1, -2, 1)),
    }[look]
    big = look == "shocked"
    for ex, (px, py, edge) in zip((-11, 11), eyes):
        rx, ry = (6, 6.5) if look in ("shocked", "derpy") else (5.5, 5)
        c.ellipse(cx + ex, cy, rx, ry, eye)
        size = 2 if big else 4
        c.ellipse(cx + ex + px + size / 2, cy + py + size / 2, size / 2, size / 2, pupil)
        if not big:
            c.ellipse(cx + ex, cy, rx, ry, lid, above=cy + edge)
            half = int(rx * math.sqrt(max(0, 1 - (edge / ry) ** 2)))
            c.rect(cx + ex - half, cy + edge, half * 2, 1, "fur_stripe" if look == "derpy" else "ink")
    if nose:
        c.rect(cx - 2, cy - 7, 4, 2, nose)
    if look == "derpy":        # tiny wobbly smile
        dots("ink", (-6, -9), (-5, -10), (-4, -11), (-3, -11), (-2, -11), (-1, -10), (0, -10), (1, -11), (2, -11),
             (3, -11), (4, -10), (5, -9))
    elif look == "sleepy":
        dots("ink", (-2, -11), (-1, -11), (0, -11), (1, -11))
    elif look == "shocked":
        c.ellipse(cx, my, 2.2, 2.6, "ink")
    elif look == "smug":       # one-sided smirk
        dots("ink", (-3, -11), (-2, -11), (-1, -11), (0, -11), (1, -11), (2, -10), (3, -10), (4, -9))


# ---------------------------------------------------------------- shapes

def smooth_path(points, steps):
    """Catmull-Rom through points; each point is (x, y, z, radius)."""
    p = [Vector(q) for q in points]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                              + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]


def superellipse(a, b, power, n):
    for j in range(n):
        t = math.tau * (j + .5) / n
        c, s = math.cos(t), math.sin(t)
        yield a * math.copysign(abs(c) ** (2 / power), c), b * math.copysign(abs(s) ** (2 / power), s)


class Project:
    """Paint by projecting onto the texture instead of using a flat swatch."""

    def __init__(self, to_pixel):
        self.to_pixel = to_pixel


class Solid:
    """Overlapping closed shapes that build() fuses into one mesh.

    A colour is a swatch name, f(band, segment) -> name, or a Project.
    """

    def __init__(self, canvas):
        self.canvas, self.shapes = canvas, []
        self.rig = "head"    # which bone the next shapes follow: a name, or f(point) -> {bone: weight}

    def _paint(self, face, uv, color):
        flat = None if isinstance(color, Project) else self.canvas.swatch(color)
        mid = face.calc_center_median()
        for loop in face.loops:
            loop[uv].uv = flat or [p / self.canvas.size for p in color.to_pixel(loop.vert.co, mid)]

    def loft(self, rings, color, closed=False):
        """Skin a list of point rings, capped both ends, or joined end to end when closed."""
        bm = bmesh.new()
        self.shapes.append((bm, self.rig))
        uv = bm.loops.layers.uv.new("UVMap")
        loops = [[bm.verts.new(p) for p in ring] for ring in rings]
        n = len(loops[0])
        pick = color if callable(color) else lambda i, j: color
        for i, (a, b) in enumerate(zip(loops, loops[1:] + loops[:1] if closed else loops[1:])):
            for j in range(n):
                k = (j + 1) % n
                self._paint(bm.faces.new((a[j], a[k], b[k], b[j])), uv, pick(i, j))
        if not closed:
            self._paint(bm.faces.new(loops[0]), uv, pick(0, 0))
            self._paint(bm.faces.new(loops[-1]), uv, pick(len(loops) - 1, 0))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    def tube(self, points, color, n=6, steps=2, squash=1.0, up=(0, 0, 1)):
        """Limb or pipe through (x, y, z, radius) points; squash flattens it along up."""
        path, rings = smooth_path(points, steps), []
        for i, p in enumerate(path):
            fwd = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).to_3d().normalized()
            side = fwd.cross(Vector(up)).normalized()
            top = side.cross(fwd)
            rings.append([p.to_3d() + p.w * (side * math.cos(a) + top * math.sin(a) * squash)
                          for a in (math.tau * (j + .5) / n for j in range(n))])
        self.loft(rings, color)

    def ball(self, center, size, color, n=8, rings=5, shape=lambda v: v):
        """Squashed low-segment sphere. shape(v) may push unit-sphere points around first."""
        def point(i, j):
            t, a = math.pi * (i + .6) / (rings + .2), math.tau * (j + .5) / n
            v = shape(Vector((math.sin(t) * math.sin(a), -math.sin(t) * math.cos(a), math.cos(t))))
            return Vector(center) + Vector(p * q for p, q in zip(v, size))
        self.loft([[point(i, j) for j in range(n)] for i in range(rings)], color)

    def lathe(self, profile, color, n=10, matrix=Matrix()):
        """Spin (radius, height) points around Z."""
        self.loft([[matrix @ Vector((r * math.cos(a), r * math.sin(a), h))
                    for a in (math.tau * j / n for j in range(n))] for r, h in profile], color)

    def hull(self, sections, color, n=10, power=3, x=0, smooth=1):
        """Loft along Y. Each section is (y, half width, z bottom, z top). smooth: extra sections in between, on a curve."""
        if smooth > 1: sections = [tuple(q) for q in smooth_path(sections, smooth)]
        self.loft([[(x + px, y, (lo + hi) / 2 + pz) for px, pz in superellipse(w, (hi - lo) / 2, power, n)]
                   for y, w, lo, hi in sections], color)

    def build(self, name, parent, material, location=(0, 0, 0)):
        col, objs, sources = parent.users_collection[0], [], []
        for bm, rig in self.shapes:
            if parent.type == "ARMATURE":
                sources.append((BVHTree.FromBMesh(bm), rig))
            mesh = bpy.data.meshes.new("dc_tmp")
            bm.to_mesh(mesh)
            bm.free()
            mesh.materials.append(material)
            objs.append(bpy.data.objects.new("dc_tmp", mesh))
            col.objects.link(objs[-1])
        for other in objs[1:]:
            mod = objs[0].modifiers.new("fuse", "BOOLEAN")
            mod.operation, mod.solver, mod.object = "UNION", ("MANIFOLD" if bpy.app.version >= (4, 5, 0) else "EXACT"), other
        mesh = bpy.data.meshes.new_from_object(objs[0].evaluated_get(bpy.context.evaluated_depsgraph_get()))
        for o in objs:
            tmp = o.data
            bpy.data.objects.remove(o)
            bpy.data.meshes.remove(tmp)
        check(mesh, f"{parent.name}/{name}")
        mesh.name = name
        mesh.shade_flat()
        obj = bpy.data.objects.new(name, mesh)
        obj.location, obj.parent = location, parent
        col.objects.link(obj)
        if sources:
            skin(obj, parent, sources)


def skin(obj, armature, sources):
    """Each vertex follows the shape(s) it came from, so an arm can never drag a thigh along."""
    groups = {bone.name: obj.vertex_groups.new(name=bone.name) for bone in armature.data.bones}
    for v in obj.data.vertices:
        found = sorted(((tree.find_nearest(v.co)[3], i) for i, (tree, _) in enumerate(sources)))
        total = {}
        near = [i for d, i in found if d < found[0][0] + 1e-4]
        for i in near:
            rig = sources[i][1]
            for bone, w in (rig(v.co) if callable(rig) else {rig: 1}).items():
                total[bone] = total.get(bone, 0) + w / len(near)
        top = sorted(total.items(), key=lambda t: -t[1])[:4]    # the game blends four bones per vertex
        for bone, w in top:
            groups[bone].add([v.index], w / sum(t[1] for t in top), "REPLACE")
    obj.modifiers.new("rig", "ARMATURE").object = armature


def pieces_of(bm):
    left, pieces = set(bm.verts), []
    while left:
        piece = [left.pop()]
        for v in piece:     # grows while we walk it
            for e in v.link_edges:
                o = e.other_vert(v)
                if o in left:
                    left.remove(o)
                    piece.append(o)
        pieces.append(piece)
    return pieces


def volume(piece):
    total = 0
    for f in {f for v in piece for f in v.link_faces}:
        a, *rest = [v.co for v in f.verts]
        total += sum(a.dot(b.cross(c)) for b, c in zip(rest, rest[1:]))
    return total / 6


def check(mesh, label):
    """Watertight, and says so when something is not joined on."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # fusing can trap sealed air pockets inside the model; nobody can see them, so fill them in
    pockets = [v for p in pieces_of(bm) if volume(p) < 0 for v in p]
    if pockets:
        bmesh.ops.delete(bm, geom=pockets, context="VERTS")
        bm.to_mesh(mesh)
    assert all(len(e.link_faces) == 2 for e in bm.edges), f"{label}: open or doubled edges"
    found = [(len(p), tuple(round(x, 2) for x in p[0].co)) for p in pieces_of(bm)]
    bm.free()
    if len(found) > 1:      # fine for small trimmings that touch, but have a look at them
        print(f"{label}: {len(found)} separate pieces, smallest first: {sorted(found)[:6]}")


# ---------------------------------------------------------------- objects and files

def clear(name):
    col = bpy.data.collections.get(name)
    if col:
        for o in list(col.objects):
            mesh = o.data
            bpy.data.objects.remove(o)
            if mesh and not mesh.users:
                bpy.data.batch_remove((mesh,))    # a mesh, or a driver's armature
        bpy.data.collections.remove(col)


def new_root(name):
    col = bpy.data.collections.new(name)
    SCENE.collection.children.link(col)
    root = bpy.data.objects.new(name, None)
    root.empty_display_size = .2
    col.objects.link(root)
    return root


def marker(name, parent, location):
    e = bpy.data.objects.new(name, None)
    e.location, e.parent, e.empty_display_size = location, parent, .1
    parent.users_collection[0].objects.link(e)


def shade_corners(root, reach, power=.62, rays=28):
    """Ambient occlusion baked into vertex colours: creases, gaps and undersides get darker. js/models.js multiplies it with the texture."""
    rng = np.random.default_rng(3)
    dirs = [Vector(v).normalized() for v in rng.normal(size=(rays, 3))]
    parts = [o for o in root.children_recursive if o.type == "MESH"]
    bodies = {o.name: BVHTree.FromPolygons([v.co + o.location for v in o.data.vertices], [p.vertices for p in o.data.polygons]) for o in parts}
    for o in parts:
        turns = o.name.startswith(("wheel_", "steering"))      # these move, so only their own shape counts
        near = [bodies[o.name]] if turns else [t for n, t in bodies.items() if not n.startswith(("wheel_", "steering"))]
        colors = o.data.color_attributes.new("shade", "FLOAT_COLOR", "CORNER")
        done, values = {}, np.ones(len(o.data.loops) * 4, dtype=np.float32)
        for p in o.data.polygons:
            n = p.normal
            for li in p.loop_indices:
                v = o.data.loops[li].vertex_index
                key = v, round(n.x, 1), round(n.y, 1), round(n.z, 1)
                if key not in done:
                    at = o.data.vertices[v].co.lerp(p.center, .12) + o.location + n * .004
                    hit = 0
                    for d in dirs:
                        d = d if d.dot(n) > 0 else -d
                        found = [q[3] for q in (t.ray_cast(at, d, reach) for t in near) if q[0]]
                        if found: hit += (1 - min(found) / reach) * d.dot(n) * 2
                    done[key] = max(.3, 1 - power * min(1, 1.35 * hit / rays))
                values[li * 4:li * 4 + 3] = done[key]
        colors.data.foreach_set("color", values)
        o.data.color_attributes.active_color = colors


def export(root, folder, budget):
    if folder != "drivers": shade_corners(root, .35 if folder == "vehicles" else .8)
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in root.children_recursive if o.type == "MESH"}
    total = sum(tris.values())
    assert budget[0] <= total <= budget[1], f"{root.name}: {total} triangles, wanted {budget}: {tris}"
    path = os.path.join(ROOT, "models", folder, root.name + ".glb")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        o.select_set(o == root or o in root.children_recursive)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, use_active_scene=True, export_yup=True,
                              export_vertex_color="ACTIVE" if folder != "drivers" else "MATERIAL", export_all_vertex_colors=False,
                              export_image_format="WEBP" if folder == "drivers" else "AUTO", export_image_quality=88)
    with open(path, "rb") as f:
        f.seek(12)
        size = int.from_bytes(f.read(4), "little")
        f.seek(20)
        gltf = json.loads(f.read(size))
    names = sorted(n["name"] for n in gltf["nodes"])
    assert not any("." in n for n in names), names
    assert gltf["samplers"][0]["magFilter"] == 9728, "texture is not nearest-filtered"
    # Blender needs unique object names; freeing them lets every vehicle export a plain "wheel_FL"
    for o in root.children_recursive:
        o.name = f"{root.name}_{o.name}"
    print(f"{root.name}: {total} tris {tris}, {os.path.getsize(path)} bytes, nodes {names}")


# ---------------------------------------------------------------- drivers

HEAD = Vector((0, -.02, .23))    # skull centre above the neck, before scaling
HEAD_SCALE, NECK = .88, .375
PX = 80                          # face texture pixels per metre, before scaling


def head_point(p):
    return Vector(p) * HEAD_SCALE + Vector((0, 0, NECK))


def on_head(co, mid):
    """Flat projection: the front of the head onto the 64x64 at (0, 64), the back onto (64, 64)."""
    p, m = ((v - Vector((0, 0, NECK))) / HEAD_SCALE - HEAD for v in (co, mid))
    return (32 if m.y < 0 else 96) + p.x * PX, 96 + p.z * PX


# Where every driver's joints sit (left side; the right mirrors it). js/driver-pose.js poses these bones.
JOINTS = {"hips": (0, .02, .08), "chest": (0, .02, .22), "head": (0, .01, .4),
          "arm": (.115, .01, .3), "fore": (.215, -.1, .25), "hand": (.172, -.3, .3),
          "thigh": (.08, -.02, .08), "shin": (.14, -.22, .1), "foot": (.152, -.355, .085)}
PAIRED = ("arm", "fore", "hand", "thigh", "shin", "foot")


def soft(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def torso(v):
    """Hips to chest bends at the waist, the collar gives a little with the neck."""
    up, neck = soft(.1, .27, v.z), .35 * soft(.38, .46, v.z)
    return {"hips": 1 - up, "chest": up * (1 - neck), "head": up * neck}


def chain(bones, points, blend=.045):
    """Weights along a limb: bones[i] owns points[i]..points[i + 1], blended around each joint."""
    points = [Vector(p) for p in points]

    def weigh(v):
        best, run = (9, 0), 0
        for a, b in zip(points, points[1:]):
            d = b - a
            t = max(0, min(1, (v - a).dot(d) / d.length_squared))
            best = min(best, ((v - a - d * t).length, run + t * d.length))
            run += d.length
        weights, at = {bones[0]: 1}, 0
        for bone, a, b in zip(bones[1:], points, points[1:]):
            at += (b - a).length
            k = soft(at - blend, at + blend, best[1])
            weights = {name: w * (1 - k) for name, w in weights.items()} | {bone: k}
        return weights
    return weigh


def new_driver(name, extra={}, joints=JOINTS):
    """The driver's root and its skeleton. extra: more bones {name: position}, for tails, ears and scarves."""
    root = new_root(name)
    arm = bpy.data.objects.new("rig", bpy.data.armatures.new(name + "_rig"))
    arm.parent = root
    root.users_collection[0].objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    spots = {}
    for bone, p in joints.items():
        if bone in PAIRED:
            spots |= {bone + "_L": p, bone + "_R": (-p[0], p[1], p[2])}
        else:
            spots[bone] = p
    for bone, p in (spots | extra).items():
        e = arm.data.edit_bones.new(bone)
        e.head, e.tail = p, Vector(p) + Vector((0, 0, .06))
    bpy.ops.object.mode_set(mode="OBJECT")
    arm["joints"] = {k: list(v) for k, v in joints.items()}
    return root, arm


def limb(b, s, names, joints, points, color, n=6, steps=2, start=None):
    """A tube through points that bends at the named joints; start is the bone it grows out of."""
    side = "_L" if s > 0 else "_R"
    at = [Vector((s * joints[j][0], *joints[j][1:])) for j in names]
    first = at[0] + (at[0] - at[1]) * .5
    b.rig = chain([start, *(j + side for j in names)], [first, *at, at[-1] + (at[-1] - at[-2])])
    b.tube([(s * p[0], *p[1:]) for p in points], color, n, steps)


def fist(b, s, color, size=(.068, .075, .068), n=6):
    b.rig = "hand_L" if s > 0 else "hand_R"
    b.ball((s * .165, -.33, .315), size, color, n, 3)
    b.ball((s * .118, -.338, .352), (.03, .042, .026), color, 5, 3)      # thumb over the rim


def sneaker(b, s, upper, sole, toe=None):
    """Sits heel down with the toes up, so the thick sole faces forwards."""
    b.rig = "foot_L" if s > 0 else "foot_R"
    rows = [(-.315, .062, .066, .088), (-.36, .076, .084, .096), (-.4, .078, .097, .106), (-.42, .074, .098, .108),
            (-.421, .083, .107, .108), (-.45, .072, .096, .108)]
    b.loft([[(s * .155 + x, y, z + dz) for x, dz in superellipse(w, h, 2.2, 8)] for y, w, h, z in rows],
           lambda i, j: sole if i >= 3 else toe if toe and i == 2 else upper)


def critter_body(b, jumper, stripe, dark, limb_color, paw, sleeve=None, cuff=None, thin=1.0, baggy=False, foot=None,
                 sole=None, layered=False, bands=None):
    """The approved body: bean jumper, stubby arms on the steering wheel, stubby legs."""
    body = [(0, .13, .12), (.04, .185, .165), (.12, .195, .175), (.19, .18, .165), (.25, .165, .15),
            (.31, .145, .135), (.42, .1, .1)]
    b.rig = torso
    b.loft([[(x, y + .02, z) for x, y in superellipse(w, d, 2.2, 8)] for z, w, d in body],
           bands or (lambda i, j: dark if i == 0 else stripe if i in (2, 4) else jumper))
    sleeve = sleeve or jumper
    for s in (1, -1):
        # arms start inside the jumper and end inside the paws
        limb(b, s, ("arm", "fore", "hand"), JOINTS,
             [(.1, .01, .3, .062 * thin), (.215, -.1, .25, .068 * thin), (.18, -.29, .295, .056 * thin)],
             lambda i, j: jumper if layered and i < 2 else cuff if cuff and i >= 3 else sleeve, start="chest")
        fist(b, s, paw)
        limb(b, s, ("thigh", "shin", "foot"), JOINTS,
             [(.08, -.02, .08, .085 * thin), (.14, -.22, .1, (.113 if baggy else .083) * thin),
              (.152, -.36, .085, (.092 if baggy else .07) * thin)], limb_color, start="hips")
        if foot:
            sneaker(b, s, foot, sole or foot)
        else:
            b.rig = "foot_L" if s > 0 else "foot_R"
            b.ball((s * .155, -.385, .1), (.08, .068, .1), paw, 6, 3)
            for x in (-.038, 0, .038):     # toes
                b.ball((s * .155 + x, -.412, .172 - abs(x) * .3), (.026, .034, .03), paw, 5, 3)
    b.rig = "head"


def neckwear(b, color, knot=True):
    """A folded scarf round the collar with two ends flying out behind; bone "scarf" lets them flutter."""
    b.rig = "chest"
    b.lathe([(.08, .365), (.142, .375), (.15, .405), (.13, .435), (.07, .43)], color, 8, Matrix.Translation((0, .015, 0)))
    if knot:
        b.ball((0, .165, .395), (.045, .035, .038), color, 6, 3)
        b.rig = chain(["chest", "scarf"], [(0, .1, .4), SCARF, (0, .33, .3)], .03)
        for s in (1, -1):
            b.tube([(s * .012, .16, .395, .024), (s * .05, .235, .385, .04), (s * .085, .325, .34, .03)], color, 5, 1, .45)
    b.rig = "head"


SCARF = (0, .17, .395)
TAIL = {"tail_1": (.11, .1, .24), "tail_2": (.2, .31, .39), "tail_3": (.24, .45, .3)}


def on_skull(a, z, pad, size=(.3, .27, .248)):
    """A point on (or pad above) the skull at height z, a = 0 in front, a quarter turn = left ear."""
    r = math.sqrt(max(.015, 1 - ((z - .23) / size[2]) ** 2))
    return math.sin(a) * (size[0] * r + pad), -math.cos(a) * (size[1] * r + pad) - .02, z


def strap(b, color, front, back, width=.022, n=14, size=(.3, .27, .248)):
    """An elastic band all the way round the head."""
    rows = []
    for i in range(n):
        a = math.tau * i / n
        z = (front + back) / 2 + (front - back) / 2 * math.cos(a)
        rows.append([head_point(on_skull(a, z + dz, pad, size)) for dz, pad in
                     ((-width, -.02), (-width, .018), (width, .014), (width, -.02))])
    b.loft(rows, color, closed=True)


def tail(b, color):
    """Hangs over the back of the seat. The chase camera looks from behind, so it must stay below the head."""
    b.rig = chain(["hips", "tail_1", "tail_2", "tail_3"], [(.06, 0, .12), *TAIL.values(), (.28, .5, .09)], .07)
    b.tube([(.1, .06, .2, .05), (.17, .22, .36, .052), (.21, .35, .4, .056), (.23, .44, .31, .06), (.25, .47, .18, .058),
            (.28, .5, .09, .03)], color, 6, 2, up=(1, 0, 0))
    b.rig = "head"


def head_tube(b, points, color, n, steps, squash):
    b.tube([(*head_point(p[:3]), p[3] * HEAD_SCALE) for p in points], color, n, steps, squash, (0, 1, 0))


def head_ball(b, center, size, n, rings, shape=lambda v: v):
    b.ball(head_point(center), Vector(size) * HEAD_SCALE, Project(on_head), n, rings, shape)


def skull(v):
    cheek = 1 + .16 * math.exp(-((v.z + .3) / .4) ** 2)          # wide low cheeks
    return Vector((v.x * cheek, v.y * (1.05 if v.z < 0 else 1), v.z * (.92 if v.z > 0 else .96)))


def ear_rig(s, base, tip):
    """Skull to ear tip, by height above the neck: works for pointy ears (tip up) and floppy ones (tip down)."""
    def weigh(v):
        k = soft(0, 1, ((v.z - NECK) / HEAD_SCALE - base) / (tip - base))
        return {"head": 1 - k, "ear_L" if s > 0 else "ear_R": k}
    return weigh


def soft_edge(d, blur=.004):
    """1 inside (d < 0), 0 outside, smooth in between."""
    return np.clip(.5 - d / blur, 0, 1)


def oval(x, z, cx, cz, rx, rz, tilt=0):
    c, s = math.cos(tilt), math.sin(tilt)
    u, v = (x - cx) * c + (z - cz) * s, -(x - cx) * s + (z - cz) * c
    return (np.sqrt((u / rx) ** 2 + (v / rz) ** 2) - 1) * min(rx, rz)


def stroke(x, z, points, width):
    """A curved stripe through points, thick in the middle and pointed at the ends."""
    path = smooth_path([(*q, 0, 0) for q in points], 8)
    best = np.full(x.shape, 9.)
    for i, (a, b) in enumerate(zip(path, path[1:])):
        dx, dz = b[0] - a[0], b[1] - a[1]
        t = np.clip(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1)
        at = (i + t) / (len(path) - 1)
        best = np.minimum(best, np.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - width * np.sin(np.pi * (.12 + .8 * at)) ** .7)
    return best




class Fine(Canvas):
    """A driver's painted texture, 512 x 512: flat swatches in the bottom rows, then the front and back of the head, the body,
    and strips for arms, legs and tail. Drawn from masks over real distances, so edges are smooth and stripes taper."""
    PX = 320                      # pixels per metre on the head
    ARM, LEG, TAIL, MORE = 256, 320, 384, 448

    def __init__(self, name, **shades):
        self.name, self.size = "dc_" + name, 512
        self.colors = PALETTE | {"pad": "3B302E", "gold": "F0C456", "gold_dark": "B98A2C", "denim": "566A9A", "denim_dark": "3F4F78", "denim_light": "7F93BE",
                                 "stitch": "E8C77A", "rubber": "EFE9DC", "rubber_dark": "C9BFAE", "lace": "FFFDF6"} | shades
        self.px = np.ones((512, 512, 4), dtype=np.float32)
        self.names = list(self.colors)
        assert len(self.names) <= 128
        for i, n in enumerate(self.names):
            self.px[i // 32 * 16:i // 32 * 16 + 16, i % 32 * 16:i % 32 * 16 + 16, :3] = self.rgb(n)
        self.noise = np.random.default_rng(7).random((64, 256))
        ys, xs = np.mgrid[0:256, 0:256]
        self.x, self.z = (xs + .5 - 128) / self.PX, (ys + .5 - 128) / self.PX      # head: metres from the middle
        self.m = np.abs(self.x)                                                      # the same on both sides
        self.a, self.h = (xs[:192] + .5 - 128) / 256 * 7.1, (ys[:192] + .5) / 192 * .5   # body: angle round it (0 = front), height
        self.r = np.abs(np.arctan2(np.sin(self.a), np.cos(self.a)))
        self.u, self.t = (xs[:192, :64] + .5) / 64, (ys[:192, :64] + .5) / 192       # limbs: round, and along from the body

    def rgb(self, n):
        c = self.colors.get(n, n)
        return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)

    def swatch(self, color):
        i = self.names.index(color)
        return (i % 32 * 16 + 8) / 512, (i // 32 * 16 + 8) / 512

    def open(self, x, y, w, h, color):
        self.at = self.px[y:y + h, x:x + w, :3]
        self.at[:] = self.rgb(color)

    def face(self, color): self.open(0, 256, 256, 256, color)
    def nape(self, color): self.open(256, 256, 256, 256, color)
    def body(self, color): self.open(0, 64, 256, 192, color)
    def strip(self, left, color): self.open(left, 64, 64, 192, color)

    def put(self, mask, color, power=1.0):
        m = np.clip(mask, 0, 1)[..., None] * power
        self.at[:] = self.at * (1 - m) + self.rgb(color) * m

    def shape(self, d, color, power=1.0, blur=.006): self.put(soft_edge(d, blur), color, power)

    def fur(self, along, across, tick=.1):
        """Little hairs: noise stretched along one direction."""
        hairs = self.noise[(along * 45).astype(int) % 64, (across * 300).astype(int) % 256] - .5
        self.at[:] = np.clip(self.at * (1 + hairs[..., None] * tick * 2), 0, 1)

    def knit(self, across, along, power=.09):
        """Rows of little v-shaped stitches; across and along count stitches."""
        v = np.sin((along + np.abs(across % 1 - .5) * 1.1) * math.tau)
        self.at[:] = np.clip(self.at * (1 + power * v[..., None] - power * .8 * (np.abs(across % 1 - .5) > .42)[..., None]), 0, 1)

    # ------------------------------------------------ ready-made bits

    def eyes(self, ex, ez, rx, rz, iris, lid=.034, slope=.16, white=None, ri=None, pupil=(.0175, .036), look=(0, 0), line="ink", under=0, tilt=.12, shine=1, rim_width=.009):
        """Rimmed eyes: iris is (rim, main, light). lid is where the upper lid cuts them off, slope tilts it, under raises the lower lid.
        white leaves an eyeball round an iris of size ri."""
        for s in (1, -1):
            x, z = self.x * s - ex, self.z - ez
            cutoff = np.maximum(z - (lid + x * slope), (-rz + under) - z)
            rim = np.maximum(oval(x, z, 0, 0, rx, rz, tilt), cutoff)
            self.shape(rim - rim_width, line, blur=.005)
            eye = soft_edge(rim, .004)
            gx, gz = look[0] * s, look[1]
            self.put(eye, white or iris[1])
            ball = oval(x, z, gx, gz, ri or rx * .97, ri or rz * .97, 0 if ri else tilt)
            inside = eye * soft_edge(ball, .004)
            self.put(inside, iris[0])
            self.put(inside * soft_edge(ball + (ri or rx) * .2, .016), iris[1])
            self.put(inside * soft_edge(oval(x, z, gx, gz - (ri or rz) * .42, (ri or rx) * .62, (ri or rz) * .5), .02), iris[2], .85)
            self.put(eye * soft_edge(oval(x, z, gx, gz, *pupil), .004), "ink")
            self.put(eye * np.clip((z - (lid - .022 + x * slope)) / .022, 0, 1), "ink", .45)       # shade under the lid
            big = soft_edge(oval(self.x, self.z, s * ex + gx * s + .013, ez + gz + min(.012, lid - .014), .0105 * shine, .0105 * shine), .004)
            self.put(eye * big, "white")                                                            # the light comes from one side
            self.put(eye * soft_edge(oval(self.x, self.z, s * ex + gx * s - .014, ez + gz - .02, .005 * shine, .005 * shine), .004), "white", .85)

    def tabby_stripes(self, dark):
        """The M on the forehead, lines from the eyes and stripes on the cheeks."""
        m, z = self.m, self.z + .006 * np.sin(self.z * 60) + .004 * np.sin(self.m * 90 + 1)
        for points, w in ((((.018, .1), (.02, .17), (.03, .27)), .011), (((.05, .085), (.052, .15), (.075, .25)), .011),
                          (((.018, .105), (.034, .083), (.05, .1)), .008), (((.09, .12), (.095, .165), (.125, .235)), .011),
                          (((.052, .1), (.072, .105), (.092, .135)), .007), (((.135, .135), (.15, .17), (.18, .21)), .01),
                          (((.21, .02), (.26, .012), (.34, .04)), .011), (((.2, -.03), (.255, -.045), (.34, -.02)), .012),
                          (((.17, -.08), (.235, -.105), (.33, -.085)), .011), (((.15, -.15), (.21, -.17), (.29, -.15)), .010),
                          (((.22, .075), (.27, .085), (.34, .12)), .009)):
            self.shape(stroke(m, z, points, w), dark, .93, .007)
        self.shape(stroke(self.x, self.z, ((0, .15), (0, .2), (0, .29)), .008), dark, .9, .007)

    def tabby_nape(self, dark):
        m, z = self.m, self.z + .006 * np.sin(self.z * 60) + .004 * np.sin(self.m * 90 + 1)
        self.shape(stroke(self.x, self.z, ((0, .3), (0, .1), (0, -.3)), .017), dark, .93, .008)
        for k in range(6):
            top = .2 - k * .085
            self.shape(stroke(m, z, ((.05, top), (.15, top + .012), (.36, top - .045)), .0125), dark, .92, .008)

    def muzzle(self, white, shade, spots, smile=((0, -.124), (.028, -.139), (.062, -.131))):
        x, z, m = self.x, self.z, self.m
        d = np.minimum(np.minimum(oval(m, z, .05, -.105, .07, .052), oval(x, z, 0, -.17, .085, .05)), oval(m, z, .012, -.05, .022, .035))
        self.shape(d + .004 * np.sin(m * 260), white, 1, .014)
        self.shape(oval(x, z, 0, -.152, .05, .012), shade, .8, .02)
        self.mouth(smile)
        for px, pz in ((.045, -.088), (.066, -.092), (.086, -.1), (.05, -.106), (.072, -.112)):
            self.shape(oval(m, z, px, pz, .0042, .0042), spots, 1, .003)

    def mouth(self, smile, lift=0, split=True):
        """lift raises one corner: a smirk."""
        z = self.z - lift * np.clip(self.x / .06, -1, 1)
        if split: self.shape(stroke(self.x, self.z, ((0, -.085), (0, -.105), (0, -.125)), .004), "ink", 1, .004)
        self.shape(stroke(self.m, z, smile, .0045), "ink", 1, .004)

    def ringed(self, left, base, light, dark, rings, tip=.9, end=None):
        self.strip(left, base)
        self.put(np.clip(np.abs(self.u - .5) * 2 - .2, 0, 1), light, .6)
        self.fur(self.t * 1.5, self.u * .5, .12)
        for k in range(rings):
            self.put(soft_edge(np.abs(self.t - (k + .6) / rings * tip - .012 * np.sin(self.u * 12.57 + k)) - .032, .02), dark, .9)
        self.put(np.clip((self.t - (.84 if end else .9)) / .04, 0, 1), end or light, 1 if end else .8)

    def tabby_coat(self, base, belly, dark, bib):
        self.body(base)
        a, h, r = self.a, self.h, self.r
        self.put(np.clip(1.25 - r, 0, 1), belly, .75)
        self.fur(h * 1.4, a * .16 + 3, .12)
        for k in range(6):
            band = np.abs(h - .05 - k * .07 - .02 * np.cos(r * 1.5) - .005 * np.sin(a * 9 + k)) - .0135 * np.clip((r - .62) / .6, 0, 1)
            self.put(soft_edge(band, .008) * (r > .62), dark, .92)
        self.put(soft_edge(np.abs(np.pi - r) * .15 - .02, .01), dark, .92)
        self.shape(np.hypot(r * .16, (h - .36) * .75) - .075 + .008 * np.sin(a * 16), bib, 1, .02)

    def jumper(self, base, bands, rib, rows=34):
        """A knitted jumper with coloured bands [(low, high, colour)], ribbed at the hem and collar, on the body."""
        self.body(base)
        for lo, hi, color in bands: self.shape(np.maximum(lo - self.h, self.h - hi), color, 1, .004)
        self.knit(self.a / math.tau * 46, self.h / .5 * rows)
        for lo, hi in ((0, .045), (.352, .5)):
            self.shape(np.maximum(lo - self.h, self.h - hi), rib, 1, .004)
            self.at[:] *= np.where((self.h > lo) & (self.h < hi), 1 + .12 * np.sin(self.a * 46), 1)[..., None]

    def sleeve(self, left, base, bands, rib, cuff=.86, rows=26):
        self.strip(left, base)
        for lo, hi, color in bands: self.put((self.t > lo) & (self.t < hi), color)
        self.knit(self.u * 7, self.t * rows)
        end = self.t > cuff
        self.put(end, rib)
        self.at[:] *= np.where(end, 1 + .12 * np.sin(self.u * 60), 1)[..., None]

    def cloth(self, across, along, power=.05):
        """Fine weave."""
        self.at[:] = np.clip(self.at * (1 + power * (np.sin(across * math.tau) * np.sin(along * math.tau))[..., None]), 0, 1)

    def stitches(self, d, along, color="stitch"):
        """A dashed line where d is about 0; along counts dashes."""
        self.put(soft_edge(np.abs(d) - .0022, .003) * (along % 1 < .62), color)


def fur_head(co, mid):
    """Flat projection like on_head, onto the finer texture."""
    p, m = ((v - Vector((0, 0, NECK))) / HEAD_SCALE - HEAD for v in (co, mid))
    x, z = (max(-126, min(126, q * Fine.PX)) for q in (p.x, p.z))
    return (128 if m.y < .03 else 384) + x, 384 + z


def fur_body(co, mid):
    a, m = (math.atan2(v.x, -(v.y - .02)) for v in (co, mid))
    a += math.tau * round((m - a) / math.tau)
    return 128 + a / 7.1 * 256, 64 + max(1, min(191, co.z / .5 * 192))


HEADS, COAT = Project(fur_head), Project(fur_body)


def fur_along(points, left):
    """Rings round a limb or tail: how far along the path a point is."""
    points = [Vector(p[:3]) for p in points]
    whole = sum((b - a).length for a, b in zip(points, points[1:]))

    def to_pixel(co, mid):
        best, run = (9, 0), 0
        for a, b in zip(points, points[1:]):
            d = b - a
            t = max(0, min(1, (co - a).dot(d) / d.length_squared))
            best = min(best, ((co - a - d * t).length, run + t * d.length))
            run += d.length
        return left + 32 + max(-30, min(30, (co.z - mid.z) * 250)), 66 + best[1] / whole * 188
    return Project(to_pixel)


TORSO = [(0, .13, .12), (.04, .19, .172), (.09, .205, .188), (.14, .203, .185), (.19, .187, .172), (.25, .168, .155), (.31, .148, .14), (.42, .1, .1)]


def fine_shoe(b, s, upper, sole, toe, lace="lace", side=None):
    """Sits heel down with the toes up: rounded sole with a tread, toe cap, tongue and laces."""
    b.rig = "foot_L" if s > 0 else "foot_R"
    rows = [(-.305, .058, .06, .088), (-.335, .07, .078, .094), (-.365, .077, .088, .098), (-.4, .079, .098, .106), (-.42, .075, .099, .108),
            (-.421, .085, .109, .108), (-.446, .085, .109, .108), (-.456, .074, .098, .108)]
    b.loft([[(s * .155 + x, y, z + dz) for x, dz in superellipse(w, h, 2.3, 12)] for y, w, h, z in rows],
           lambda i, j: sole if i >= 5 else toe if i >= 3 and 0 < j < 5 else side if side and i in (1, 2) and j in (0, 5, 6, 11) else upper)
    for k in range(3):                                                        # laces across the top
        y = -.318 - k * .024
        z = .088 + .07 + k * .013
        b.tube([(s * .155 - .036, y, z - .006, .0085), (s * .155, y - .004, z + .012, .0095), (s * .155 + .036, y, z - .006, .0085)], lace, 4, 1)
    for k in (-1, 0, 1):                                                      # tread
        b.hull([(-.468, .055, .1 + k * .055, .128 + k * .055), (-.45, .055, .1 + k * .055, .128 + k * .055)], "rubber_dark" if sole != "rubber_dark" else "ink", 4, 9, s * .155)


def fine_body(b, hand, pale, foot="paw", pad="pad", rows=TORSO, joints=JOINTS, arm=.062, leg=.086, claws=None, shoe=None):
    """Rounder body, arms and legs that wear the painted strips, hands with knuckles; paws with beans, or shoes."""
    b.rig = torso
    b.loft([[(x, y + .02, z) for x, y in superellipse(w, d, 2.1, 14)] for z, w, d in rows], COAT)
    A, F, H = (joints[k] for k in ("arm", "fore", "hand"))
    T, S = (joints[k] for k in ("thigh", "shin"))
    for s in (1, -1):
        reach = [(s * (A[0] - .015), .01, A[2], arm), (s * F[0], F[1], F[2], arm * 1.1), (s * .178, -.29, .297, arm * .9)]
        limb(b, s, ("arm", "fore", "hand"), joints, [(s * p[0], *p[1:]) for p in reach], fur_along(reach, Fine.ARM), 8, 4, start="chest")
        b.rig = "hand_L" if s > 0 else "hand_R"
        b.ball((s * .165, -.33, .315), (.068, .075, .068), hand, 8, 4)
        b.ball((s * .118, -.338, .352), (.03, .042, .026), hand, 6, 3)               # thumb over the rim
        for k in (-1, 0, 1):                                                          # knuckles
            b.ball((s * .172 + k * .036, -.372, .345 - abs(k) * .008), (.022, .032, .025), pale, 6, 3)
            if claws: b.tube([(s * .172 + k * .036, -.392, .35, .013), (s * .172 + k * .036, -.425, .34, .01), (s * .172 + k * .036, -.44, .31, .002)], claws, 4, 1)
        stride = [(s * T[0], T[1], T[2], leg * 1.04), (s * S[0], S[1], S[2], leg), (s * .152, -.36, .085, leg * .82)]
        limb(b, s, ("thigh", "shin", "foot"), joints, [(s * p[0], *p[1:]) for p in stride], fur_along(stride, Fine.LEG), 8, 4, start="hips")
        if shoe:
            fine_shoe(b, s, *shoe)
            continue
        b.rig = "foot_L" if s > 0 else "foot_R"
        b.ball((s * .155, -.385, .1), (.08, .068, .1), hand, 8, 5)
        b.ball((s * .155, -.443, .082), (.04, .02, .033), pad, 7, 3)                  # toe beans
        for x in (-.05, -.018, .018, .05):
            z = .176 - abs(x) * .45
            b.ball((s * .155 + x, -.412, z), (.022, .034, .029), hand, 6, 3)
            b.ball((s * .155 + x, -.441, z - .004), (.012, .012, .015), pad, 5, 3)
    b.rig = "head"


def fine_tail(b):
    path = [(.1, .06, .2, .052), (.17, .22, .36, .056), (.21, .35, .4, .06), (.23, .44, .31, .063), (.25, .47, .18, .06), (.28, .5, .09, .028)]
    b.rig = chain(["hips", "tail_1", "tail_2", "tail_3"], [(.06, 0, .12), *TAIL.values(), (.28, .5, .09)], .07)
    b.tube(path, fur_along(path, Fine.TAIL), 8, 3, up=(1, 0, 0))
    b.rig = "head"


def hball(b, at, size, color=HEADS, n=8, rings=4, shape=lambda v: v):
    b.ball(head_point(at), Vector(size) * HEAD_SCALE, color, n, rings, shape)


def cheek_fluff(b, s, color, low, rows=((-.02, .13, .04, .045, .075), (.04, .195, .034, .03, .07), (-.05, .065, .022, .055, .07))):
    for y, z, out, drop, w in rows:
        head_tube(b, [(s * .26, y, z, w), (s * (.31 + out * .4), y + .015, z - drop * .4, w * .62), (s * (.315 + out), y + .035, z - drop, .006)],
                  low if z < .1 else color, 6, 1, .7)


def whiskers(b, s, color, y=-.325, reach=.345):
    for dz, up in ((.012, .03), (-.002, 0), (-.016, -.035)):
        b.tube([(*head_point((s * .085, y, .125 + dz)), .0045), (*head_point((s * .21, y - .02, .135 + dz + up * .8)), .0038),
                (*head_point((s * reach, y + .025, .122 + dz + up * 1.7)), .0012)], color, 3, 2)


def tag(b, color="gold", star=False):
    """Something shiny on the collar."""
    b.rig = "chest"
    n = 10
    ring = [(math.sin(math.tau * i / n) * (.015 if star and i % 2 else .034 if star else .028), math.cos(math.tau * i / n) * (.015 if star and i % 2 else .034 if star else .028)) for i in range(n)]
    b.loft([[(x * k, y, .362 + z * k) for x, z in ring] for y, k in ((-.11, 1), (-.166, 1), (-.176, .6))], color)
    b.rig = "head"


def cat_head(b, ear, tip_color, inside, tuft, whisker, nose, nicked=False):
    for s in (1, -1):
        b.rig = ear_rig(s, .42, .56)
        cut_off = nicked and s > 0
        tip = [(s * .214, 0, .5, .088), (s * .236, 0, .56, .052)] if cut_off else [(s * .214, 0, .5, .088), (s * .238, 0, .565, .052), (s * .252, 0, .625, .012)]
        dark = 2 if cut_off else 3
        head_tube(b, [(s * .155, .005, .34, .145), *tip], lambda i, j: tip_color if i >= dark else ear, 7, 2, .5)
        top = (s * .226, -.038, .535, .034) if cut_off else (s * .24, -.024, .58, .01)
        head_tube(b, [(s * .168, -.05, .39, .088), (s * .212, -.043, .5, .054), top], inside, 6, 1, .42)
        for x, z, lean in ((.135, .4, .055), (.165, .385, .035)):                      # fluff inside the ears
            head_tube(b, [(s * x, -.075, z, .026), (s * (x + lean * .5), -.088, z + .055, .016), (s * (x + lean), -.08, z + .105, .004)], tuft, 4, 1, .6)
        b.rig = "head"
        if nicked:  # Keep Starsky's lower cheek tuft clear of the shoulder seam.
            cheek_fluff(b, s, ear, "light", ((-.02, .13, .04, .045, .075), (.04, .195, .034, .03, .07), (-.057, .071, .022, .055, .07)))
        else:
            cheek_fluff(b, s, ear, "light")
        hball(b, (s * .046, -.292, .128), (.062, .062, .046), HEADS, 9, 5)              # whisker pads
        hball(b, (s * .127, -.212, .252), (.074, .05, .062), HEADS, 12, 6)              # eyes stand out a little
        whiskers(b, s, whisker)
    hball(b, (0, -.262, .07), (.066, .068, .042))                                       # chin
    hball(b, (0, -.34, .17), (.03, .024, .02), nose, 7, 4, lambda v: Vector((v.x * (1.1 if v.z > 0 else .62), v.y, v.z)))
    b.tube([(*head_point((0, -.2, .285)), .035), (*head_point((0, -.285, .225)), .034), (*head_point((0, -.325, .178)), .024)], HEADS, 7, 2, .8, (1, 0, 0))
    hball(b, HEAD, (.305, .268, .268), HEADS, 18, 11, skull)


def build_cat():
    """Biscuit: ginger tabby in a knitted jumper, green eyes, very pleased with himself."""
    root, arm = new_driver("cat", TAIL | {"scarf": SCARF, "ear_L": (.14, 0, .69), "ear_R": (-.14, 0, .69)})
    c = Fine("cat", fur="E89B5A", light="F3BC84", pale="FBE3BE", dark="B9622F", white="FFF8EA", shade="E6D2B6", nose="DE7F80", pink="EBA0A0", knit="58AEA6", knit_dark="3C827B", knit_cream="F7EBD2")
    x, z, m = c.x, c.z, c.m
    c.face("fur")
    c.shape(oval(m, z, .19, -.1, .13, .1), "light", .8, .08)
    c.shape(oval(m, z, .125, .115, .055, .03, .2), "pale", .7, .03)
    c.shape(oval(m, z, .15, -.055, .08, .03, -.1), "pale", .7, .03)
    c.fur(np.hypot(x, z + .05), np.arctan2(x, z + .05) + 4, .07)
    c.tabby_stripes("dark")
    c.muzzle("white", "shade", "dark", ((0, -.124), (.03, -.143), (.074, -.122)))
    c.eyes(.128, .022, .07, .06, ("3E7A4A", "7FBF5F", "C8E889"), lid=.03, slope=-.05, pupil=(.019, .036))
    c.nape("fur")
    c.shape(oval(x, z, 0, -.2, .3, .1), "light", .5, .1)
    c.fur(z + 1, x + 2, .08)
    c.tabby_nape("dark")
    c.jumper("knit", [(.1, .15, "knit_cream"), (.2, .235, "knit_cream"), (.255, .268, "knit_cream")], "knit_dark")
    c.sleeve(Fine.ARM, "knit", [(.42, .52, "knit_cream"), (.6, .66, "knit_cream")], "knit_dark")
    c.ringed(Fine.LEG, "fur", "light", "dark", 5)
    c.ringed(Fine.TAIL, "fur", "light", "dark", 6, .74, "white")
    b = Solid(c)
    fine_body(b, "white", "pale", pad="nose")
    neckwear(b, "red")
    b.rig = "chest"                                                                        # the front of his neckerchief, with dots
    cloth = [(-.125, .392), (0, .385), (.125, .392), (.066, .315), (0, .238), (-.066, .315)]
    b.loft([[(x * k, y + abs(x) * .55, z) for x, z in cloth] for y, k in ((-.12, 1), (-.158, 1), (-.166, .9))], lambda i, j: "red_dark" if i == 0 else "red")
    for x, z in ((-.066, .358), (.066, .358), (-.032, .315), (.032, .315), (0, .275)): b.ball((x, -.163 + abs(x) * .5, z), (.0125, .006, .0125), "white", 6, 3)
    tag(b)
    fine_tail(b)
    cat_head(b, "fur", "dark", "pink", "white", "white", "nose")
    b.build("body", arm, c.material())
    return root


def build_starsky():
    """The real Starsky: a brown tabby with an M on his forehead, amber eyes, a white chin and bib, a ginger tummy,
    a ringed tail with a black tip, black toe beans and a nick in his left ear."""
    root, arm = new_driver("starsky", TAIL | {"scarf": SCARF, "ear_L": (.14, 0, .69), "ear_R": (-.14, 0, .69)})
    c = Fine("starsky", fur="9B7D5A", light="BFA078", pale="D9C29C", mid="7F6446", dark="33271F", warm="BE8850", white="FBF6EC", shade="DDD0BC", nose="C07A66", pink="E2A29B", red="D0524E")
    x, z, m = c.x, c.z, c.m
    c.face("fur")
    c.shape(oval(m, z, .19, -.1, .13, .1), "light", .7, .08)
    c.shape(oval(m, z, .125, .115, .055, .03, .2), "pale", .75, .03)
    c.shape(oval(m, z, .15, -.055, .08, .03, -.1), "pale", .7, .03)
    c.shape(oval(x, z, 0, .02, .042, .12), "warm", .85, .03)
    c.fur(np.hypot(x, z + .05), np.arctan2(x, z + .05) + 4, .1)
    c.tabby_stripes("dark")
    c.muzzle("white", "shade", "mid")
    c.shape(np.minimum(stroke(m, z, ((.075, .005), (.058, -.02), (.05, -.04)), .008), stroke(m, z, ((.18, .03), (.205, .036), (.235, .03)), .01)), "ink", 1, .005)
    c.eyes(.128, .022, .072, .058, ("A8741F", "E3B53C", "F6DD7E"))
    c.nape("fur")
    c.shape(oval(x, z, 0, -.2, .3, .1), "light", .5, .1)
    c.fur(z + 1, x + 2, .1)
    c.tabby_nape("dark")
    c.tabby_coat("fur", "warm", "dark", "white")
    c.ringed(Fine.ARM, "fur", "light", "dark", 5)
    c.ringed(Fine.LEG, "fur", "light", "dark", 5)
    c.ringed(Fine.TAIL, "fur", "light", "dark", 7, .74, "dark")
    b = Solid(c)
    # Fuller haunches and belly, tapering to the original collar and wheel reach.
    belly = [(0, .155, .135), (.04, .225, .19), (.09, .257, .218), (.14, .27, .232),
             (.19, .264, .23), (.25, .237, .211), (.31, .193, .172), (.36, .146, .136), (.42, .1, .1)]
    fine_body(b, "light", "pale", rows=belly, arm=.066, leg=.098)
    neckwear(b, "red")
    tag(b, star=True)
    fine_tail(b)
    cat_head(b, "mid", "dark", "pink", "pale", "white", "nose", nicked=True)
    b.build("body", arm, c.material())
    return root


def build_dog():
    """Waffles: half asleep, patch over one eye, goggles pushed up, tongue out."""
    root, arm = new_driver("dog", TAIL | {"ear_L": (.2, 0, .72), "ear_R": (-.2, 0, .72)})
    c = Fine("dog", fur="DDB88C", light="EDD3AE", pale="F8E9CF", brown="8E5F43", brown_dark="6F4833", white="FFF9EC", shade="E3CFB0", tongue="E5838D", tongue_dark="C9616F", knit="E8BD66", knit_dark="BE8F3E", knit_cream="FBF0D8", glass="8CC4DE", glass_light="D5EEF7")
    x, z, m = c.x, c.z, c.m
    c.face("fur")
    c.shape(oval(m, z, .19, -.12, .13, .1), "light", .8, .08)
    c.shape(oval(x, z, 0, .1, .03, .19), "pale", .9, .02)                               # blaze up the forehead
    c.shape(oval(x, z, .15, .04, .105, .115, .2) + .006 * np.sin(np.arctan2(z - .04, x - .15) * 13), "brown", 1, .012)
    c.fur(np.hypot(x, z + .05), np.arctan2(x, z + .05) + 4, .08)
    c.shape(np.minimum(oval(m, z, .055, -.09, .09, .062), oval(x, z, 0, -.17, .1, .05)), "white", 1, .02)
    c.shape(oval(x, z, 0, -.15, .07, .012), "shade", .8, .02)
    c.shape(stroke(x, z, ((0, -.07), (0, -.1), (0, -.13)), .004), "ink", 1, .004)
    c.shape(stroke(m, z, ((0, -.13), (.04, -.146), (.095, -.12)), .005), "ink", 1, .004)
    for px, pz in ((.055, -.09), (.08, -.095), (.066, -.108), (.092, -.112)): c.shape(oval(m, z, px, pz, .0042, .0042), "brown", 1, .003)
    c.shape(stroke(m, z, ((.08, .1), (.125, .118), (.175, .1)), .009), "brown_dark", .8, .008)   # eyebrows, making an effort
    c.eyes(.128, .03, .06, .05, ("5A3823", "8C5A35", "C08A54"), lid=.004, slope=-.12, pupil=(.026, .026), under=.008, shine=.8)
    c.nape("fur")
    c.shape(oval(x, z, -.08, .1, .13, .1, .3) + .008 * np.sin(np.arctan2(z - .1, x + .08) * 11), "brown", 1, .015)
    c.fur(z + 1, x + 2, .08)
    c.jumper("knit", [(.1, .135, "knit_cream"), (.15, .165, "knit_dark"), (.18, .215, "knit_cream")], "knit_dark")
    c.sleeve(Fine.ARM, "knit", [(.45, .56, "knit_cream")], "knit_dark")
    c.ringed(Fine.LEG, "fur", "light", "fur", 1)
    c.strip(Fine.TAIL, "brown")
    c.put(np.clip((c.t - .72 - .03 * np.sin(c.u * 25)) / .05, 0, 1), "white")
    c.fur(c.t * 1.5, c.u * .5, .16)
    b = Solid(c)
    fine_body(b, "white", "pale", pad="brown_dark")
    b.rig = "chest"
    b.lathe([(.08, .37), (.13, .378), (.137, .4), (.13, .422), (.08, .43)], "red_dark", 12, Matrix.Translation((0, .015, 0)))
    for k in range(9):                                                                    # studs on his collar
        a = -1.6 + k * .4
        if abs(a) > .3: b.ball((.137 * math.sin(a), .015 - .137 * math.cos(a), .4), (.011, .011, .011), "metal", 5, 3)
    tag(b)
    for s in (1, -1):                                                                      # floppy ears with a lighter inside
        b.rig = ear_rig(s, .38, .16)
        head_tube(b, [(s * .19, .01, .4, .055), (s * .3, 0, .375, .07), (s * .365, -.01, .24, .078), (s * .375, -.02, .1, .06), (s * .362, -.025, .04, .03)], "brown", 8, 3, 1.8)
        head_tube(b, [(s * .315, -.075, .3, .03), (s * .352, -.1, .21, .045), (s * .358, -.09, .1, .03)], "brown_dark", 6, 1, 1.2)
        b.rig = "head"
        cheek_fluff(b, s, "fur", "light", ((-.04, .1, .012, .04, .07), (.02, .16, .012, .03, .07)))
    fine_tail(b)
    strap(b, "seat", .405, .36, .022, 20)                                                # goggles: rubber cups, brass rims, bolts, shiny glass
    for s in (1, -1):
        b.tube([(*head_point(q), r) for q, r in (((s * .098, -.17, .4), .092), ((s * .105, -.262, .423), .09))], "ink", 12, 1)
        b.tube([(*head_point(q), r) for q, r in (((s * .105, -.255, .423), .094), ((s * .106, -.276, .427), .09))], "gold", 12, 1)
        hball(b, (s * .106, -.268, .427), (.074, .034, .072), "glass", 12, 4)
        hball(b, (s * .106 - .026, -.29, .453), (.022, .014, .014), "glass_light", 6, 3)
        for k in range(4):
            a = math.tau * (k + .5) / 4
            hball(b, (s * .106 + .098 * math.cos(a), -.268, .426 + .096 * math.sin(a)), (.012, .012, .012), "gold_dark", 5, 3)
    b.tube([(*head_point((-.05, -.245, .42)), .02), (*head_point((.05, -.245, .42)), .02)], "gold_dark", 6, 1)
    for s in (1, -1):
        hball(b, (s * .055, -.285, .15), (.082, .115, .066), HEADS, 10, 5)
        hball(b, (s * .127, -.215, .26), (.066, .05, .056), HEADS, 12, 6)
    hball(b, (0, -.36, .205), (.058, .042, .038), "ink", 9, 5)                            # big wet nose
    hball(b, (.018, -.392, .222), (.016, .01, .008), "white", 5, 3)
    hball(b, (0, -.265, .08), (.075, .08, .04))
    b.tube([(*head_point(q), w) for *q, w in ((.035, -.3, .105, .03), (.045, -.375, .088, .034), (.05, -.395, .045, .032), (.052, -.39, .012, .018))], "tongue", 7, 2, .45, (0, 1, .4))
    hball(b, HEAD, (.305, .27, .27), HEADS, 18, 11, skull)
    b.build("body", arm, c.material())
    return root


def build_skeleton():
    """Rattles: real ribs, a spine, bony fingers and a skull with somebody still at home."""
    root, arm = new_driver("skeleton", {"scarf": (.05, .11, .43)})
    c = Fine("skeleton", bone="F0E9D6", bone_dark="C6B898", bone_shade="DCCFB2", hollow="1F1826", grape="8573A8", grape_dark="5F4F85", grape_light="A897C8")
    x, z, m = c.x, c.z, c.m
    c.face("bone")
    c.shape(oval(m, z, .2, -.09, .07, .05, -.3), "bone_shade", .95, .05)                 # hollow cheeks and temples
    c.shape(oval(m, z, .25, .09, .05, .07), "bone_shade", .8, .05)
    c.fur(z * .5 + 1, x * .4 + 2, .035)
    socket = oval(m, z, .125, .005, .082, .078, .15)
    c.shape(socket - .012, "bone_dark", 1, .014)
    c.shape(socket, "hollow", 1, .006)
    for s in (1, -1):                                                                      # two little lights in the dark, lids half down
        c.shape(oval(x, z, s * .122 + .01, -.008, .05, .05), "8A5A1E", .55, .05)
        c.shape(oval(x, z, s * .122 + .01, -.008, .024, .024), "glow", 1, .01)
        c.shape(oval(x, z, s * .122 + .01, -.008, .011, .011), "white", 1, .008)
    c.shape(np.maximum(oval(m, z, .125, .005, .082, .078, .15), .04 + (m - .125) * .1 - z), "bone_shade", 1, .005)
    c.shape(stroke(m, z, ((.05, .036), (.125, .042), (.2, .05)), .004), "bone_dark", 1, .004)
    c.shape(oval(m, z, .014, -.062, .0125, .026, .25), "hollow", 1, .005)               # nose
    for lines, w in (((( .1, .27), (.085, .2), (.11, .165), (.09, .12)), .0045), (((.085, .2), (.055, .175)), .003), (((.11, .165), (.145, .15)), .003), (((-.17, .2), (-.15, .15), (-.18, .12)), .0035)):
        c.shape(stroke(x, z, lines, w), "bone_dark", 1, .004)                             # cracks
    c.nape("bone")
    c.shape(oval(x, z, 0, -.2, .25, .08), "bone_shade", .9, .08)
    for lines in (((0, .26), (.012, .15), (-.01, .06), (.006, -.05)), ((-.01, .06), (-.09, .02), (-.17, -.03)), ((-.01, .06), (.08, .02), (.17, -.035))):
        c.shape(stroke(x, z + .008 * np.sin(x * 170 + z * 90), lines, .0045), "bone_dark", .9, .005)     # the seams of a skull
    b = Solid(c)
    b.rig = torso
    # a dark hollow inside an open ribcage, so the ribs read from the chase camera and from the side
    core = [(.08, .07, .08), (.16, .105, .105), (.26, .11, .11), (.36, .1, .09), (.42, .07, .06)]
    b.loft([[(x, y + .03, z) for x, y in superellipse(w, d, 2.2, 8)] for z, w, d in core], "hollow")
    for k, z in enumerate((.375, .33, .285, .24, .195)):
        w = .15 + .03 * math.sin((k + .6) / 5 * math.pi)
        r = .0175
        b.tube([(-.02, .15, z + .035, r), (-w * .7, .125, z + .03, r), (-w, .02, z, r), (-w * .78, -.11, z - .025, r), (0, -.165, z - .035, r * .9),
                (w * .78, -.11, z - .025, r), (w, .02, z, r), (w * .7, .125, z + .03, r), (.02, .15, z + .035, r)], "bone" if k % 2 == 0 else "bone_shade", 5, 2)
    b.tube([(0, -.15, .4, .03), (0, -.178, .33, .03), (0, -.172, .23, .025), (0, -.16, .16, .014)], "bone", 6, 2, .7, (1, 0, 0))      # breastbone
    for k in range(9):                                                                     # vertebrae
        z = .05 + k * .045
        y = .125 + .045 * math.sin(k / 8 * math.pi)
        b.ball((0, y, z), (.04, .036, .026), "bone" if k % 2 else "bone_shade", 7, 3)
        b.ball((0, y + .04, z - .006), (.013, .028, .014), "bone_dark", 5, 3)
    for s in (1, -1):                                                                      # collar bones, pelvis
        b.tube([(0, -.13, .4, .017), (s * .07, -.1, .405, .015), (s * .13, -.01, .375, .022)], "bone", 5, 2)
        b.ball((s * .075, .03, .095), (.09, .1, .065), "bone", 8, 4)
    b.ball((0, .03, .085), (.07, .1, .05), "bone_shade", 7, 3)
    for s in (1, -1):
        side = "_L" if s > 0 else "_R"
        for dx, r in ((-.014, .016), (.014, .014)):                                       # two bones in each forearm
            b.rig = "fore" + side
            b.tube([(s * .215 + dx, -.1, .25 + dx * .5, r), (s * .195 + dx, -.2, .272 - dx * .4, r * .8), (s * .178 + dx, -.29, .295, r)], "bone", 5, 1)
        limb(b, s, ("arm", "fore", "hand"), JOINTS, [(.125, .0, .355, .034), (.17, -.05, .3, .02), (.212, -.095, .255, .027), (.2, -.17, .268, .01)], "bone", 6, 2, "chest")
        b.rig = "arm" + side
        b.ball((s * .128, 0, .36), (.042, .042, .042), "bone_shade", 7, 4)
        b.rig = "fore" + side
        b.ball((s * .215, -.1, .25), (.041, .041, .041), "bone_shade", 7, 4)
        b.rig = "hand" + side
        b.ball((s * .166, -.32, .312), (.05, .05, .042), "bone", 8, 4)                    # palm
        for x in (-.036, -.012, .012, .036):                                              # jointed fingers round the wheel
            fx = s * .167 + x
            b.tube([(fx, -.34, .335, .0125), (fx, -.378, .338, .0115), (fx, -.4, .315, .012), (fx, -.388, .275, .009)], "bone", 5, 1)
            b.ball((fx, -.38, .338), (.0155, .0155, .0155), "bone_shade", 5, 3)
            b.ball((fx, -.4, .312), (.0145, .0145, .0145), "bone_shade", 5, 3)
        b.tube([(s * .135, -.32, .335, .013), (s * .112, -.35, .36, .012), (s * .118, -.385, .365, .009)], "bone", 5, 1)
        limb(b, s, ("thigh", "shin", "foot"), JOINTS, [(.08, -.02, .09, .036), (.11, -.12, .095, .025), (.14, -.215, .1, .034), (.146, -.29, .095, .024), (.152, -.36, .085, .03)], "bone", 6, 2, "hips")
        b.rig = "shin" + side
        b.ball((s * .14, -.22, .1), (.05, .05, .05), "bone_shade", 7, 4)
        b.ball((s * .14, -.225, .14), (.028, .034, .02), "bone", 6, 3)                    # kneecap
        fine_shoe(b, s, "hollow", "grape", "grape_dark", "grape_light", "grape_dark")
    b.rig = "chest"                                                                        # scarf with stripes and a fringe
    b.lathe([(.08, .38), (.128, .39), (.142, .415), (.138, .44), (.1, .462), (.06, .46)], lambda i, j: "grape_light" if i == 2 else "grape", 12)
    b.rig = chain(["chest", "scarf"], [(0, .02, .43), (.05, .11, .43), (.14, .28, .22)], .04)
    b.tube([(.05, .1, .43, .04), (.1, .2, .4, .043), (.13, .3, .33, .046), (.145, .38, .23, .044), (.15, .41, .18, .04)],
           lambda i, j: "grape_light" if i in (4, 8, 10) else "grape", 7, 3, .4)
    for k in (-1, 0, 1): b.tube([(.15 + k * .022, .405, .19, .012), (.153 + k * .026, .425, .14, .005)], "grape_dark", 4, 1)
    b.tube([(-.02, .1, .43, .034), (-.02, .2, .38, .037), (-.012, .27, .31, .034)], lambda i, j: "grape" if i == 4 else "grape_dark", 6, 3, .4)
    b.rig = "head"

    def bony(v):          # a round dome, brow ridge, pinched temples
        w = skull(v)
        return Vector((w.x * (1 - .1 * math.exp(-((v.z + .05) / .25) ** 2) * (v.y < .3)), w.y, w.z))
    hball(b, HEAD, (.305, .27, .27), HEADS, 18, 12, bony)
    for s in (1, -1):
        b.tube([(*head_point((s * .045, -.268, .262)), .022), (*head_point((s * .12, -.262, .322)), .027), (*head_point((s * .205, -.2, .3)), .022), (*head_point((s * .235, -.16, .24)), .016)], "bone", 6, 2)   # brows
        b.tube([(*head_point((s * .06, -.25, .125)), .02), (*head_point((s * .16, -.225, .13)), .03), (*head_point((s * .25, -.12, .16)), .022), (*head_point((s * .28, -.02, .18)), .014)], "bone", 6, 2)        # cheekbones
    hball(b, (0, -.165, .1), (.13, .13, .06), "bone_shade", 10, 4)
    b.tube([(*head_point(q), .03) for q in ((-.19, .0, .1), (-.165, -.14, .035), (0, -.215, .02), (.165, -.14, .035), (.19, .0, .1))], "bone", 7, 3)     # jaw
    hball(b, (0, -.15, .05), (.13, .1, .05), "hollow", 8, 4)
    for row, (z, h) in enumerate(((.09, .024), (.052, .02))):                           # two rows of teeth
        for k in range(-3, 4):
            a = k * .24
            hball(b, (math.sin(a) * .148, -.09 - math.cos(a) * (.2 if row == 0 else .165), z), (.017, .016, h), "white" if (k + row) % 3 else "bone", 6, 3)
    b.build("body", arm, c.material())
    return root


def build_sloth():
    """Drowsy: shaggy, hook-clawed, with a sleep mask pushed up for the race."""
    root, arm = new_driver("sloth", {"tuft": (0, .02, .76)})
    c = Fine("sloth", fur="8E7D69", light="B3A189", pale="E9DCC2", dark="51453A", mid="6F604F", moss="7F8F5E", white="F6EEDC", nose="2E2627", knit="719B55", knit_dark="4C7A45", knit_cream="F3E6CC", mask="8573A8", mask_dark="5F4F85", claw="E9DDC4")
    x, z, m = c.x, c.z, c.m
    shag = .012 * np.sin(np.arctan2(z + .02, x) * 34) + .006 * np.sin(np.arctan2(z + .02, x) * 71 + 1)
    c.face("fur")
    c.fur(np.hypot(x, z) * .7, np.arctan2(x, z) * .7 + 4, .2)
    c.shape(oval(x, z, 0, -.045, .235, .165) + shag, "pale", 1, .012)
    c.shape(oval(x, z, 0, .02, .05, .13), "white", .7, .05)
    c.fur(np.hypot(x, z) * .7, np.arctan2(x, z) * .7 + 4, .06)
    c.shape(np.minimum(oval(m, z, .125, -.005, .085, .058, -.25), stroke(m, z, ((.13, -.01), (.2, -.05), (.27, -.12)), .042)) + shag * .5, "dark", 1, .01)
    c.shape(oval(x, z, 0, -.11, .1, .06), "white", .9, .05)
    c.eyes(.122, .002, .043, .04, ("3A2618", "6B4428", "B07C4A"), lid=.0, slope=-.1, pupil=(.017, .017), line="nose", under=.004, tilt=0, shine=.75)
    c.shape(stroke(m, z, ((0, -.125), (.05, -.142), (.115, -.105)), .0055), "ink", 1, .005)           # content
    c.shape(stroke(m, z, ((.112, -.1), (.122, -.106), (.126, -.118)), .004), "ink", 1, .004)
    c.nape("fur")
    c.fur(z * .6 + 1, x * .5 + 2, .24)
    for px, pz, r in ((-.12, .1, .06), (.1, -.02, .07), (-.05, -.14, .06), (.16, .15, .04)):              # moss, he hasn't moved in a while
        c.shape(oval(x, z, px, pz, r, r * .7) + .012 * np.sin(np.arctan2(z - pz, x - px) * 9), "moss", .5, .03)
    c.jumper("knit", [(.095, .15, "knit_cream"), (.2, .22, "knit_dark"), (.235, .255, "knit_dark")], "knit_dark", 24)
    c.sleeve(Fine.ARM, "knit", [(.45, .55, "knit_cream")], "knit_dark", rows=20)
    c.strip(Fine.LEG, "fur")
    c.fur(c.t * 1.2, c.u * .5, .24)
    b = Solid(c)
    fine_body(b, "mid", "fur", pad="dark", claws="claw")
    for s in (1, -1):                                                                      # hooked toes too
        b.rig = "foot_L" if s > 0 else "foot_R"
        for x in (-.04, 0, .04):
            b.tube([(s * .155 + x, -.415, .18, .017), (s * .155 + x, -.43, .22, .013), (s * .155 + x, -.465, .235, .003)], "claw", 5, 2)
    for x, lean, y in ((0, 0, .02), (.08, .06, .03), (-.08, -.06, .03), (.04, .02, -.05), (-.045, -.03, -.045)):
        b.rig = lambda v: {"head": 1 - soft(.74, .86, v.z), "tuft": soft(.74, .86, v.z)}
        head_tube(b, [(x, y, .43, .065), (x + lean, y + .03, .52, .038), (x + lean * 2, y + .09, .59, .006)], "fur" if y > .02 else "mid", 6, 2, .6)
    b.rig = "head"
    for s in (1, -1):
        cheek_fluff(b, s, "fur", "mid", ((-.02, .13, .035, .06, .08), (.05, .2, .03, .05, .08), (.0, .29, .015, .03, .08), (-.05, .06, .012, .06, .07), (.12, .12, -.005, .06, .08)))
    strap(b, "mask_dark", .4, .33, .02, 20)
    for s in (1, -1):
        hball(b, (s * .088, -.232, .405), (.108, .05, .074), "mask_dark", 12, 5)          # piping round the mask
        hball(b, (s * .088, -.242, .405), (.098, .05, .064), "mask", 12, 5)
        b.tube([(*head_point((s * .088 + x, y, z)), .009) for x, y, z in ((-.055, -.284, .41), (-.02, -.294, .394), (.02, -.294, .394), (.055, -.284, .41))], "pale", 5, 1)
        for x in (-.045, 0, .045):                                                        # embroidered eyelashes
            b.tube([(*head_point((s * .088 + x, -.289, .396)), .0065), (*head_point((s * .088 + x * 1.25, -.286, .374)), .005)], "pale", 4, 1)
        hball(b, (s * .122, -.215, .235), (.06, .05, .045), HEADS, 12, 6)
        hball(b, (s * .045, -.27, .12), (.065, .07, .045), HEADS, 9, 5)
    hball(b, (0, -.325, .16), (.042, .034, .03), "nose", 9, 5)
    hball(b, (.012, -.352, .172), (.012, .008, .006), "white", 5, 3)
    hball(b, HEAD, (.31, .27, .27), HEADS, 18, 11, lambda v: skull(v) * (1 + .025 * math.sin(v.x * 9 + v.z * 5) + .02 * math.sin(v.y * 11 + 2)))
    b.build("body", arm, c.material())
    return root


def build_zwip():
    """Zwip the chillest alien there is. He took over the "otter" file name (Pebble), like Chad did with "frog"."""
    root, arm = new_driver("otter", {"tuft": (0, 0, .8)})
    c = Fine("zwip", skin="86CF62", skin_dark="5BA548", skin_deep="3F8440", skin_light="B9EC8B", eye="17131F", eye_glow="4A3F78", knit="8573A8", knit_dark="4F4478", knit_gold="EBC162", planet="F0A35C")
    x, z, m = c.x, c.z, c.m

    def speckle():
        for k in range(26):
            px, pz = -.33 + .66 * c.noise[1, k * 7], -.26 + .54 * c.noise[2, k * 7]
            r = .006 + .02 * c.noise[3, k * 7]
            if abs(px) < .24 and pz < .11 and front: continue
            c.shape(oval(x, z, px, pz, r * 1.15, r) , "skin_dark", .75, .008)
            c.shape(oval(x, z, px + r * .2, pz + r * .25, r * .5, r * .4), "skin", .8, .006)
    front = True
    c.face("skin")
    c.shape(oval(x, z, 0, .2, .3, .12), "skin_light", .55, .12)
    c.shape(oval(m, z, .22, -.13, .1, .06), "skin_dark", .4, .08)
    speckle()
    c.shape(oval(x, z, 0, -.16, .12, .06), "skin_light", .7, .05)
    for s in (1, -1):                                                                      # huge dark eyes, half shut: nothing bothers him
        ex, ez, u = .128, -.008, s * x
        shape = oval(u, z, ex, ez, .105, .082, -.12)
        lid = z - (ez + .02 - (u - ex) * .1)
        c.shape(shape - .012, "skin_deep", 1, .01)
        c.shape(shape, "skin_dark", 1, .006)                                                # the heavy lid
        c.shape(np.maximum(shape, lid), "eye", 1, .005)
        inside = soft_edge(np.maximum(shape, lid) + .006, .006)
        c.put(inside * soft_edge(oval(u, z, ex, ez - .05, .08, .035), .04), "eye_glow", .9)
        c.put(soft_edge(np.abs(lid) - .003, .004) * soft_edge(shape, .004), "skin_deep")
        c.shape(stroke(u, z, ((ex - .075, ez + .045), (ex, ez + .058), (ex + .08, ez + .035)), .004), "skin_deep", .8, .005)
        c.put(inside * soft_edge(oval(x, z, s * ex + .035, ez - .006, .019, .013), .005), "white")
        c.put(inside * soft_edge(oval(x, z, s * ex - .035, ez - .04, .009, .007), .005), "white", .8)
    c.shape(oval(m, z, .013, -.095, .0055, .004), "skin_deep", 1, .004)                  # nostrils
    c.mouth(((0, -.152), (.035, -.155), (.075, -.138)), .009, False)
    c.shape(stroke(x, z, ((.07, -.14), (.082, -.128), (.088, -.118)), .004), "skin_deep", 1, .004)
    front = False
    c.nape("skin")
    c.shape(oval(x, z, 0, -.2, .25, .08), "skin_dark", .4, .1)
    speckle()
    c.jumper("knit", [(.085, .125, "knit_gold"), (.16, .2, "knit_gold"), (.235, .27, "knit_gold")], "knit_dark")
    c.sleeve(Fine.ARM, "knit", [(.35, .47, "knit_gold"), (.6, .72, "knit_gold")], "knit_dark")
    c.strip(Fine.LEG, "skin")
    c.put(np.clip(np.abs(c.u - .5) * 2 - .3, 0, 1), "skin_light", .4)
    for k in range(9): c.put(soft_edge(np.hypot((c.u - c.noise[4, k * 9]) * .3, (c.t - (k + .5) / 9)) - .03, .02), "skin_dark", .7)
    b = Solid(c)
    fine_body(b, "skin", "skin_light", pad="skin_deep", arm=.052, leg=.07)
    b.rig = "chest"                                                                         # hood on his back, drawstrings, and a planet badge
    b.lathe([(.08, .355), (.15, .366), (.168, .392), (.15, .425), (.07, .43)], lambda i, j: "knit_dark" if i == 2 else "knit", 14, Matrix.Translation((0, .02, 0)))
    b.ball((0, .15, .325), (.135, .08, .1), "knit", 12, 5)
    b.ball((0, .17, .385), (.095, .06, .035), "knit_dark", 10, 4)
    for s in (1, -1):
        b.tube([(s * .05, -.13, .385, .0095), (s * .055, -.168, .33, .0095), (s * .052, -.18, .27, .0095)], "white", 5, 2)
        b.ball((s * .052, -.181, .262), (.012, .012, .016), "gold", 5, 3)
    b.ball((0, -.142, .312), (.034, .022, .034), "planet", 9, 5)
    b.tube([(.056 * math.cos(a), -.155 - .016 * math.sin(a), .312 + .02 * math.cos(a) + .006 * math.sin(a), .0062) for a in (math.tau * k / 12 for k in range(13))], "glow", 4, 1)
    for s in (1, -1):                                                                       # antennae, wobbling on the "tuft" bone
        b.rig = lambda v: {"head": 1 - soft(.66, .86, v.z), "tuft": soft(.66, .86, v.z)}
        head_tube(b, [(s * .1, 0, .4, .05), (s * .125, .01, .5, .027), (s * .15, .015, .58, .021), (s * .19, .02, .66, .02)], lambda i, j: "skin_deep" if i % 3 == 2 else "skin_dark", 8, 3, 1)
        b.ball(head_point((s * .2, .02, .69)), (.052, .052, .052), "glow", 10, 6)
        b.ball(head_point((s * .2, .02, .655)), (.034, .034, .014), "skin_deep", 8, 3)
    b.rig = "head"

    def bulb(v):          # a big round dome above a small chin
        wide = 1.1 if v.z > 0 else 1.1 - .42 * (-v.z) ** 1.3
        return Vector((v.x * wide, v.y * (1.06 if v.z > 0 else 1.06 + .2 * v.z), v.z * (1.0 if v.z > 0 else .94)))
    for s in (1, -1):
        hball(b, (s * .128, -.205, .222), (.1, .068, .08), HEADS, 14, 7)
        head_tube(b, [(s * .29, .02, .2, .035), (s * .345, .03, .23, .028), (s * .375, .04, .27, .006)], "skin_dark", 7, 2, .6)   # small pointy ears
    hball(b, HEAD, (.31, .275, .275), HEADS, 20, 13, bulb)
    b.build("body", arm, c.material())
    return root


# These three new designs retain their legacy asset IDs for saved games and leaderboard compatibility.
def crew_cut(b, size, quiff=False, top=("hair", "hair", "hair_light"), sides=("hair_dark", "hair"), nape=.06):
    """Hair that follows the skull all the way down to sideburns and nape, so there is no bald patch from behind."""
    line = [.415,.415,.41,.375,.32,.18,.305,.235,.15,.095,nape,nape,nape]      # hairline from the forehead round to the nape
    line += line[-2:0:-1]
    n = len(line)
    ring = lambda z, pad: [head_point(on_skull(math.tau*i/n, z(i) if callable(z) else z, pad, size)) for i in range(n)]
    high = lambda i, t: line[i] + (.43 - line[i]) * t
    rows = [ring(lambda i: line[i]+.012, -.03), ring(lambda i: line[i], .022), ring(lambda i: high(i,.5), .036), ring(.42, .052)]
    if quiff:      # short on top, swept up and forwards at the front
        for z, wide, lift in ((.47, .74, .03), (.505, .42, .045)):
            up = [soft(0, .8, math.cos(math.tau*i/n)) for i in range(n)]
            rows.append([head_point((math.sin(math.tau*i/n)*size[0]*wide,
                                     -math.cos(math.tau*i/n)*size[1]*wide - .02 - .085*up[i], z + lift*up[i])) for i in range(n)])
    else:          # flat enough to disappear under a cap
        rows[-1] = ring(.43, .03)
        rows.append(ring(.46, -.03))
    b.loft(rows, lambda band, j: sides[j % len(sides)] if band < 2 else top[(j * 5 + band) % len(top)])


def merge(arm):
    """One mesh per driver is one draw call; the parts stay separately watertight."""
    parts = sorted((o for o in arm.children if o.type == "MESH"), key=lambda o: o.name != "body")
    with bpy.context.temp_override(active_object=parts[0], object=parts[0], selected_objects=parts, selected_editable_objects=parts):
        bpy.ops.object.join()


def skate_headwear_profile(a, z, padding):
    """Shared skull envelope for hair and cap; all coordinates are head-local."""
    r = math.sqrt(max(.015, 1 - ((z - .23) / .264) ** 2))
    return (math.sin(a) * (.217 * r + padding),
            -math.cos(a) * (.22 * r + padding) - .02, z)


def skate_cap_edge(a):
    # Backwards baseball cap: raised above the fringe, low over the nape.
    return .365 + .042 * math.cos(a)


def skate_hair(b):
    """Connected, angular layers with swept fringe and full nape coverage."""
    edge_z = [.243,.365,.290,.357,.238,.318,.180,.249,.148,.215,
              .107,.193,.130,.201,.092,.202,.120,.196,.106,.208,
              .139,.230,.158,.273,.237,.345,.275,.379]
    n=len(edge_z)
    inner=[]; edge=[]; middle=[]; shoulder=[]; top=[]
    for i,z in enumerate(edge_z):
        a=math.tau*i/n
        seam=skate_cap_edge(a)
        # Keep every upper hair vertex inside the hat's shared envelope.
        # The tips sweep slightly sideways and out, like cut layers.
        az=a+(.055 if i%2==0 else -.012)
        x,y,_=skate_headwear_profile(az,z,.032 if i%2==0 else .016)
        inner.append(head_point((x*.78,(y+.02)*.78-.02,z+.025)))
        edge.append(head_point((x,y,z)))
        midz=z+(seam-z)*.57
        middle.append(head_point(skate_headwear_profile(a,midz,.030)))
        shoulder.append(head_point(skate_headwear_profile(a,seam+.012,.025)))
        top.append(head_point(skate_headwear_profile(a,.475,.014)))
    b.loft([inner,edge,middle,shoulder,top],
           lambda band,j:"hair_dark" if band==0 else ("hair","hair_light","hair")[(j*2+band)%3] if j%4 else "hair_dark" if band==1 else "hair")


def skate_cap(c, arm, material, profile=None, edge=None, forward=False, crown_color=None, bill_color="feather", band_color="feather"):
    """A fitted low-poly baseball cap, with the bill following the band."""
    profile, edge = profile or skate_headwear_profile, edge or skate_cap_edge
    n=28
    angles=[math.tau*i/n for i in range(n)]
    crown=Solid(c)
    rings=[]
    for band in range(6):
        ring=[]
        for a in angles:
            z=edge(a)
            if band==0:
                p=profile(a,z+.008,.024)
            elif band==1:
                p=profile(a,z,.046)
            elif band==2:
                p=profile(a,z+.030,.052)
            elif band==3:
                p=profile(a,.465,.065)
            elif band==4:
                p=(math.sin(a)*.132,-math.cos(a)*.136-.02,.512)
            else:
                p=(math.sin(a)*.055,-math.cos(a)*.055-.02,.537)
            ring.append(head_point(p))
        rings.append(ring)
    crown.loft(rings,lambda band,j: band_color if band==1 else crown_color(band,j) if crown_color else "cap_light" if band in (2,3) and j%7==0 else "cap")
    crown.ball(head_point((0,-.02,.538)),(.022,.022,.014),band_color,7,3)      # the little button on top
    for k in range(6):                                                              # air holes
        a=math.tau*(k+.5)/6
        x,y,z=profile(a,.45,.066)
        crown.ball(head_point((x,y,z)),(.011,.011,.011),"metal_dark",5,3)
    crown.build("cap",arm,material)
    # Bill follows the actual rear rim, overlapping it slightly at the root.
    # One closed piece, rounded across its width, with a subtly downturned tip.
    bill=Solid(c)
    inner=[];outer=[]
    for i in range(11):
        t=-1+2*i/10
        a=-t*1.02 if forward else math.pi-t*1.02
        z=edge(a)+.012
        x,y,_=profile(a,z,.039)
        inner.append((x,y,z))
        outer.append((x*1.08,y+(-.18 if forward else .156)*(1-.34*abs(t)**2),z-.018-.012*(1-t*t)))
    outline=inner+outer[::-1]
    bill.loft([[head_point((x,y,z+dz)) for x,y,z in outline] for dz in (-.013,.006)],
              bill_color)
    bill.build("bill",arm,material)
    if forward: return
    strap=Solid(c)
    # Curved adjustable band on the forehead side of the cap.
    # Subtle lighter buckle in the centre, not a large logo.
    rings=[]
    for i in range(9):
        a=-.62+1.24*i/8
        z=edge(a)+.009
        rings.append([head_point(profile(a,z+dz,pad))
                      for dz,pad in ((-.012,.041),(-.012,.052),(.009,.052),(.009,.041))])
    strap.loft(rings,lambda band,j:"metal_dark" if band in (3,4) else "iron")
    strap.build("strap",arm,material)



def person(name, hair, hair_dark, hair_light, iris, **more):
    """A painted human face and the usual colours. Returns the canvas with the face still open."""
    c = Fine(name, skin="F1C9A5", skin_shade="D9A27E", skin_light="FBE0C4", blush="E8957F", lip="C97B68", hair=hair, hair_dark=hair_dark, hair_light=hair_light, **more)
    x, z, m = c.x, c.z, c.m
    c.face("skin")
    c.shape(oval(x, z, 0, .1, .2, .12), "skin_light", .5, .12)
    c.shape(oval(m, z, .16, -.085, .05, .035), "blush", .5, .05)                         # cheeks
    c.shape(oval(m, z, .25, -.02, .05, .2), "skin_shade", .5, .06)
    c.shape(oval(x, z, 0, -.235, .15, .04), "skin_shade", .5, .05)
    c.shape(oval(m, z, .11, .012, .065, .045), "skin_shade", .35, .03)                    # a little depth round the eyes
    c.shape(oval(x, z, 0, -.07, .036, .012), "skin_shade", .9, .015)                      # shadow under the nose
    c.iris = iris
    return c


def person_back(c):
    c.nape("skin")
    c.shape(oval(c.x, c.z, 0, -.2, .3, .1), "skin_shade", .4, .1)


def fine_human_head(b, width=.24, height=.255, jaw=.91, nose=1.0):
    b.rig = lambda v: {"chest": 1 - soft(.36, .44, v.z), "head": soft(.36, .44, v.z)}
    b.ball((0, 0, .40), (.106, .10, .105), "skin", 12, 5)
    b.rig = "head"
    hball(b, HEAD, (width, .22, height), HEADS, 18, 11, lambda v: Vector((v.x * (1 + (jaw - 1) * soft(.1, -.5, v.z)), v.y, v.z)))
    for s in (-1, 1):
        hball(b, (s * (width - .012), .005, .19), (.046, .04, .064), "skin", 9, 5)          # ears with an inside
        hball(b, (s * (width + .014), -.014, .192), (.024, .028, .042), "skin_shade", 7, 4)
        hball(b, (s * .102, -.172, .235), (.062, .046, .05), HEADS, 12, 6)
        hball(b, (s * .022 * nose, -.222, .168), (.02 * nose, .026, .018), "skin", 7, 3)     # nostrils
    b.tube([(*head_point((0, -.2, .255)), .018), (*head_point((0, -.228, .215)), .022 * nose), (*head_point((0, -.246, .178)), .027 * nose)], "skin", 8, 2)
    hball(b, (0, -.246, .178), (.03 * nose, .026, .026), "skin", 8, 4)


HUMAN_JOINTS = JOINTS | {"arm": (.15, .01, .315), "fore": (.232, -.10, .255), "hand": (.172, -.3, .305),
                         "thigh": (.08, .02, .13), "shin": (.15, -.22, .108)}


def build_chad():
    """Chad never skips a day: abs, gold chain, stubble and a perfect quiff."""
    root, arm = new_driver("frog", joints=HUMAN_JOINTS)
    c = person("chad", "8A5A3C", "5F3D2A", "B37E54", ("2F5F86", "4F9AC9", "A5DCF2"), shorts="4F5063", shorts_dark="37384A", shorts_light="D0524E", band="F6EEDC", band_red="D0524E")
    x, z, m = c.x, c.z, c.m
    c.put(soft_edge(np.maximum(oval(x, z, 0, -.12, .24, .13), -oval(x, z, 0, -.105, .06, .03)), .05) * (z < -.06), "hair_dark", .32)     # stubble
    c.fur(z * 3, x * 1.2 + 3, .04)
    c.shape(stroke(m, z, ((.045, .062), (.105, .098), (.17, .08)), .0135), "hair_dark", 1, .006)
    c.eyes(.102, .018, .052, .04, c.iris, lid=.016, slope=.08, white="white", ri=.03, pupil=(.014, .014), tilt=.05, shine=.75, line="hair_dark", rim_width=.004)
    c.shape(np.maximum(oval(x, z, .012, -.118, .068, .024, .16), z + .112 - x * .16), "white", 1, .005)     # one-sided grin with teeth
    c.shape(stroke(x, z, ((-.05, -.124), (.01, -.115), (.078, -.1)), .0045), "ink", 1, .004)
    c.shape(stroke(x, z, ((-.045, -.126), (.02, -.146), (.076, -.104)), .0045), "lip", 1, .004)
    c.shape(stroke(x, z, ((0, -.185), (0, -.2), (0, -.215)), .004), "skin_shade", 1, .006)                   # chin
    person_back(c)
    c.body("skin")
    a, h, r = c.a, c.h, c.r
    c.put(soft_edge(h - .075, .004), "shorts")                                             # shorts with a waistband and drawstring
    c.shape(np.abs(h - .078) - .012, "shorts_light", 1, .003)
    c.at[:] *= np.where(np.abs(h - .078) < .012, 1 + .1 * np.sin(a * 60), 1)[..., None]
    c.put(np.clip(r - 1.1, 0, 1) * (h > .1), "skin_shade", .35)
    for zz in (.135, .172, .208): c.shape(stroke(r * .15, h, ((.004, zz), (.035, zz - .006), (.062, zz + .004)), .003), "skin_shade", 1, .005)     # abs
    c.put(soft_edge(np.abs(a) * .15 - .003, .005) * (h > .1) * (h < .33), "skin_shade", 1)
    c.shape(stroke(r * .15, h, ((.005, .245), (.06, .238), (.12, .27)), .004), "skin_shade", 1, .006)       # chest line
    c.put(soft_edge(np.abs(np.pi - r) * .15 - .004, .008) * (h > .1), "skin_shade", .9)
    c.strip(Fine.ARM, "skin")
    c.put(np.clip(np.abs(c.t - .42) * -6 + .8, 0, 1) * np.clip(c.u * 2 - 1, 0, 1), "skin_shade", .6)
    c.strip(Fine.LEG, "shorts")
    c.cloth(c.u * 20, c.t * 60, .06)
    c.put(np.abs(c.u - .5) < .07, "shorts_light")
    c.put(c.t > .62, "skin")
    c.put(np.abs(c.t - .61) < .018, "shorts_dark")
    b = Solid(c)
    rows = [(.015, .145, .112), (.075, .165, .128), (.1, .157, .126), (.15, .142, .12), (.19, .155, .13), (.23, .18, .147), (.27, .205, .15), (.31, .224, .14), (.37, .19, .12), (.415, .10, .09)]
    fine_body(b, "skin", "skin_light", rows=rows, joints=HUMAN_JOINTS, arm=.082, leg=.085, shoe=("white", "rubber", "band_red", "lace", "band_red"))
    b.rig = torso
    for s in (-1, 1):
        b.ball((s * .094, -.087, .297), (.105, .085, .083), "skin", 12, 6)
        b.ball((s * .098, -.171, .285), (.014, .008, .014), "lip", 6, 3)
        b.ball((s * .085, .125, .3), (.085, .05, .08), "skin", 10, 5)                     # shoulder blades
    b.rig = "chest"                                                                        # chunky gold chain
    ring = [(.1, .075, .41), (.128, -.02, .402), (.115, -.09, .385), (.08, -.145, .36), (.04, -.176, .335), (0, -.186, .322)]
    links = smooth_path([(*q, 0) for q in ring + [(-x, y, z) for x, y, z in ring[-2::-1]]], 3)
    b.tube([(*q[:3], .009) for q in links], "gold_dark", 4, 1)
    for k, q in enumerate(links): b.ball(q[:3], (.016, .014, .013) if k % 2 else (.012, .014, .017), "gold", 6, 3)
    b.tube([(.1, .075, .41, .013), (.05, .115, .412, .013), (-.05, .115, .412, .013), (-.1, .075, .41, .013)], "gold", 5, 2)
    b.ball((0, -.198, .298), (.032, .016, .032), "gold", 10, 4)
    b.ball((0, -.21, .298), (.02, .01, .02), "gold_dark", 8, 3)
    for s in (-1, 1):
        b.rig = "arm_L" if s > 0 else "arm_R"
        b.ball((s * .215, -.015, .31), (.09, .08, .085), "skin", 11, 6)
        b.rig = "hand_L" if s > 0 else "hand_R"
        b.tube([(s * .188, -.205, .287, .078), (s * .186, -.22, .291, .083), (s * .18, -.25, .298, .083), (s * .177, -.265, .302, .077)], lambda i, j: "band_red" if i == 1 else "band", 12, 1)
    fine_human_head(b, .245, .255, 1.06, 1.1)
    material = c.material()
    b.build("body", arm, material)
    hair = Solid(c)
    crew_cut(hair, (.245, .22, .255), quiff=True)
    for k in range(5):                                                                     # locks swept up at the front
        x = -.12 + k * .06
        head_tube(hair, [(x, -.17, .43, .045), (x * .95 + .012, -.225, .485, .036), (x * .85 + .03, -.215, .54, .008)], "hair_light" if k % 2 else "hair", 6, 2, .8)
    ring = lambda z, pad: [head_point(on_skull(math.tau * i / 24, z, pad, (.245, .22, .255))) for i in range(24)]       # sweatband, striped like his wrists
    hair.loft([ring(.349, .012), ring(.349, .05), ring(.365, .057), ring(.383, .057), ring(.399, .05), ring(.399, .012)], lambda i, j: "band_red" if i == 2 else "band")
    hair.build("hair", arm, material)
    merge(arm)
    return root


def build_skate():
    """Skate: grey hoodie under a black tee, scruffy blond hair, cap on backwards."""
    root, arm = new_driver("toucan")
    c = person("skate", "E8BD66", "BC8A45", "F8DC96", ("3E6B4A", "6FA873", "BFE0A8"), tee="2F2A38", tee_dark="1F1B27", tee_print="E8BD66", hood="A5AEBB", hood_dark="7E8796", hood_light="C6CDD8",
               baggy="59658C", baggy_dark="414C6E", baggy_light="8592B8", cap="3A3446", cap_light="5A5268")
    x, z, m = c.x, c.z, c.m
    for k in range(7): c.shape(oval(m, z, .105 + .06 * c.noise[5, k * 11], -.055 - .035 * c.noise[6, k * 11], .0042, .0036), "skin_shade", 1, .004)      # freckles
    c.shape(stroke(m, z, ((.05, .072), (.1, .086), (.155, .068)), .0085), "hair_dark", 1, .006)
    c.eyes(.102, .014, .05, .042, c.iris, lid=.008, slope=-.08, white="white", ri=.031, pupil=(.015, .015), tilt=0, under=.004, shine=.75, line="hair_dark", rim_width=.004)
    c.shape(stroke(x, z, ((-.05, -.13), (0, -.137), (.068, -.108)), .0055), "ink", .85, .004)
    c.shape(stroke(x, z, ((-.018, -.152), (.008, -.155), (.03, -.149)), .004), "lip", 1, .006)
    c.shape(np.maximum(np.abs(stroke(x, z, ((.12, -.1), (.15, -.12), (.18, -.14)), .012)), -.002), "skin_light", .0)
    hball_plaster = np.maximum(np.abs((x + .15) * .8 + (z + .1) * .6) - .036, np.abs((z + .1) * .8 - (x + .15) * .6) - .013)      # a plaster, from last time
    c.shape(hball_plaster, "stitch", 1, .004)
    c.shape(np.maximum(hball_plaster, np.abs((x + .15) * .8 + (z + .1) * .6) - .012), "skin_light", 1, .004)
    person_back(c)
    c.body("tee")
    a, h, r = c.a, c.h, c.r
    c.cloth(a * 16, h * 160, .06)
    c.shape(np.abs(h - .035) - .004, "tee_dark", 1, .003)
    bolt = np.minimum(stroke(a * .15, h, ((.03, .305), (-.02, .235), (.03, .235)), .013), stroke(a * .15, h, ((.028, .235), (-.02, .225), (-.032, .155)), .013))     # lightning on the front
    c.shape(bolt, "tee_print", 1, .004)
    b2 = np.arctan2(np.sin(a - np.pi), np.cos(a - np.pi)) * .15                          # and a big one in a ring on the back
    c.shape(np.abs(oval(b2, h, 0, .185, .085, .085)) - .006, "tee_print", 1, .004)
    c.shape(np.minimum(stroke(b2, h, ((.03, .25), (-.024, .185), (.026, .185)), .013), stroke(b2, h, ((.024, .187), (-.026, .18), (-.032, .12)), .013)), "tee_print", 1, .004)
    c.sleeve(Fine.ARM, "hood", [], "hood_dark")
    c.put(c.t < .33, "tee")
    c.put(np.abs(c.t - .325) < .014, "tee_dark")
    c.strip(Fine.LEG, "baggy")
    c.cloth(c.u * 18, c.t * 50, .07)
    c.put(np.clip(1 - np.hypot((c.u - .5) * 1.2, (c.t - .5) * 2.2) * 2, 0, 1), "baggy_light", .7)     # worn at the knee
    for k in range(3): c.put(soft_edge(np.abs(c.t - .47 - k * .035) - .006, .008) * (np.abs(c.u - .5) < .22), "skin")          # ripped
    c.stitches((c.u - .12) * .2, c.t * 26, "baggy_dark")
    c.put(c.t > .93, "baggy_dark")
    b = Solid(c)
    fine_body(b, "skin", "skin_light", arm=.068, leg=.098, shoe=("cap", "rubber", "rubber", "lace", "tee_print"))
    b.rig = "chest"                                                                        # hood bunched up behind the neck, lined, two drawstrings
    path = [(.1, -.08, .385, .03), (.155, .02, .4, .047), (.11, .13, .395, .065), (0, .18, .375, .076), (-.11, .13, .395, .065), (-.155, .02, .4, .047), (-.1, -.08, .385, .03)]
    b.tube(path, lambda i, j: "hood_light" if j in (0, 1) else "hood", 8, 3)
    b.ball((0, .19, .33), (.12, .06, .08), "hood", 10, 5)
    for s in (-1, 1):
        b.tube([(s * .05, -.1, .385, .011), (s * .055, -.16, .32, .011), (s * .05, -.186, .25, .011)], "white", 5, 2)
        b.ball((s * .05, -.187, .242), (.013, .013, .018), "metal", 5, 3)
    for s in (-1, 1):                                                                      # headphones resting on the hood
        b.tube([(s * .105, -.12, .375, .013), (s * .145, -.075, .425, .012), (s * .165, .01, .452, .012)], "ink", 6, 2)
        turn = Matrix.Translation((s * .1, -.135, .355)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Rotation(s * .35, 4, "Y")
        b.lathe([(.02, -.02), (.05, -.02), (.054, 0), (.05, .018), (.04, .026), (.018, .028)], lambda i, j: "rubber" if i == 0 else "red" if i < 3 else "tee_print", 10, turn)
    for s in (1,):                                                                         # wristbands on one arm
        b.rig = "hand_L"
        b.tube([(s * .184, -.232, .29, .067), (s * .182, -.25, .294, .067)], "red", 10, 1)
    fine_human_head(b, .217, .264, .79, .85)
    material = c.material()
    b.build("body", arm, material)
    hair = Solid(c)
    skate_hair(hair)
    for s, x, z, d in ((1, .06, .33, .1), (-1, .1, .34, .09), (-1, .03, .34, .08), (1, .13, .33, .11)):                        # fringe falling in his eyes
        head_tube(hair, [(s * x, -.21, z + .05, .035), (s * (x + .012), -.248, z, .026), (s * (x + .035), -.235, z - d * .75, .004)], "hair_light" if s > 0 else "hair", 5, 2, .5)
    hair.build("hair", arm, material)
    skate_cap(c, arm, material, bill_color="cap", band_color="cap_light")
    merge(arm)
    return root


def build_rivet():
    """Rivet the mechanic: denim overalls, checked shirt, oily hands and a proper moustache."""
    root, arm = new_driver("elf")
    c = person("rivet", "94664B", "6B4733", "B98660", ("5A3A22", "8A5F38", "C79A62"), shirt="E07F45", shirt_dark="B4552F", shirt_light="F6C08A", glove="C29A6E", glove_dark="9A7550", leather="7A4F38", oil="4A3F3C")
    x, z, m = c.x, c.z, c.m
    c.put(soft_edge(oval(x, z, 0, -.15, .2, .1), .05) * (z < -.09), "hair_dark", .2)
    c.shape(stroke(m, z, ((.04, .066), (.1, .09), (.165, .07)), .0125), "hair", 1, .006)
    c.eyes(.102, .016, .05, .04, c.iris, lid=.02, slope=.03, white="white", ri=.03, pupil=(.014, .014), tilt=0, shine=.75, line="hair_dark", rim_width=.004)
    c.shape(stroke(m, z, ((.155, -.012), (.175, -.022), (.19, -.038)), .003), "skin_shade", 1, .004)      # laughter lines
    c.shape(stroke(x, z, ((-.045, -.146), (0, -.153), (.05, -.142)), .0045), "lip", 1, .005)
    c.shape(oval(x, z, -.16, -.07, .034, .014, .5) + .004 * np.sin(x * 300), "oil", .65, .01)            # oil on his cheek
    c.shape(oval(x, z, .1, .135, .03, .01, -.3) + .004 * np.sin(x * 260), "oil", .55, .01)
    person_back(c)
    c.body("shirt")
    a, h, r = c.a, c.h, c.r

    def checks(u, v):
        c.put(soft_edge(np.abs(u % 1 - .5) - .16, .06), "shirt_dark", .55)
        c.put(soft_edge(np.abs(v % 1 - .5) - .16, .06), "shirt_dark", .55)
        c.put(soft_edge(np.abs(u % 1) - .03, .04), "shirt_light", .8)
        c.put(soft_edge(np.abs(v % 1) - .03, .04), "shirt_light", .8)
    checks(a * 2.55, h * 17)
    bib = np.minimum(h - .185, np.maximum(r * .16 - .105, h - .325))                      # overalls: trousers and the bib
    c.shape(bib, "denim", 1, .004)
    weave = soft_edge(bib, .004)
    c.at[:] = np.where(weave[..., None] > .5, c.at * (1 + .07 * np.sin((a * 26 + h * 210)))[..., None], c.at)
    c.stitches(bib + .009, np.where(np.abs(h - .18) < .02, a * 11, h * 70))
    c.put(soft_edge(np.abs(h - .1) - .011, .003), "denim_dark")
    c.stitches(h - .113, a * 11); c.stitches(h - .087, a * 11)
    c.strip(Fine.ARM, "shirt")
    checks(c.u * 3, c.t * 8)
    c.put(c.t > .66, "skin")                                                               # sleeves rolled up
    c.put(np.abs(c.t - .63) < .055, "shirt_light")
    c.put(np.abs(c.t - .575) < .01, "shirt_dark")
    c.strip(Fine.LEG, "denim")
    c.at[:] *= (1 + .07 * np.sin(c.u * 40 + c.t * 200))[..., None]
    c.put(np.clip(1 - np.hypot((c.u - .5) * 1.2, (c.t - .5) * 2.4) * 2, 0, 1), "denim_light", .6)
    patch = np.maximum(np.abs(c.u - .5) - .24, np.abs(c.t - .5) * 1.4 - .13)            # knee patch
    c.put(soft_edge(patch, .01), "denim_dark")
    c.put(soft_edge(np.abs(patch + .03) - .008, .01) * ((c.u * 13 + c.t * 26) % 1 < .6), "stitch")
    c.put(c.t > .9, "denim_light")
    b = Solid(c)
    fine_body(b, "glove", "glove_dark", arm=.064, leg=.088, shoe=("leather", "ink", "metal", "stitch"))
    b.rig = torso
    b.hull([(-.172, .09, .12, .315), (-.158, .1, .115, .325), (-.08, .1, .12, .33)], COAT, 10, 5)
    b.hull([(-.19, .05, .2, .275), (-.12, .05, .2, .275)], "denim_light", 8, 5)           # chest pocket: pencil, ruler
    b.hull([(-.194, .052, .262, .28), (-.12, .052, .262, .28)], "denim_dark", 8, 5)
    b.tube([(.025, -.176, .25, .009), (.03, -.182, .325, .009), (.031, -.184, .342, .002)], lambda i, j: "tan" if i == 1 else "yellow", 6, 1)
    b.hull([(-.186, .009, .24, .33), (-.176, .009, .24, .33)], "metal", 4, 9, -.022)
    for s in (-1, 1):
        b.tube([(s * .075, -.15, .3, .024), (s * .1, -.09, .385, .024), (s * .1, .04, .42, .026), (s * .055, .155, .34, .026), (-s * .09, .19, .17, .026)], "denim", 6, 3, .6)
        b.ball((s * .075, -.172, .305), (.026, .014, .026), "gold", 9, 4)
        b.ball((s * .075, -.184, .305), (.012, .006, .012), "gold_dark", 6, 3)
        b.hull([(.13, .05, .035, .09), (.201, .046, .04, .088)], "denim_light", 8, 4, s * .075)     # back pockets
    b.tube([(-.085, .222, .13, .017), (.06, .222, .32, .017)], "metal", 7, 1)            # spanner down the back, open at the top
    b.tube([(.05, .222, .306, .024), (.07, .222, .335, .036)], "metal", 8, 1)
    for d in ((-.028, .02), (.018, -.012)): b.tube([(.07 + d[0], .222, .335 + d[1], .017), (.092 + d[0] * 1.2, .222, .375 + d[1] * 1.3, .015)], "metal", 6, 1)
    b.hull([(.17, .03, .03, .1), (.212, .034, .02, .09)], "red", 8, 4, -.1)            # oily rag
    fine_human_head(b, .24, .25, 1.02, 1.25)
    for s in (-1, 1):                                                                      # moustache
        b.tube([(*head_point((0, -.232, .135)), .02), (*head_point((s * .045, -.232, .128)), .026), (*head_point((s * .092, -.205, .112)), .02), (*head_point((s * .125, -.175, .125)), .004)], "hair", 6, 3)
        b.tube([(*head_point((s * .01, -.246, .142)), .008), (*head_point((s * .05, -.25, .136)), .009), (*head_point((s * .09, -.22, .12)), .004)], "hair_light", 4, 2)
    b.tube([(*head_point(q), r) for q, r in (((-.262, .1, .262), .013), ((-.262, .085, .26), .013), ((-.272, -.13, .238), .013), ((-.272, -.165, .234), .003))], lambda i, j: "red" if i == 0 else "tan" if i == 2 else "yellow", 6, 1)     # a pencil behind his ear
    material = c.material()
    b.build("body", arm, material)
    hair = Solid(c)
    crew_cut(hair, (.24, .22, .25), nape=.075)
    hair.build("hair", arm, material)
    profile = lambda a, z, pad: on_skull(a, z, pad + .004, (.24, .22, .264))
    skate_cap(c, arm, material, profile, lambda a: .37 + .035 * math.cos(a), True,
              lambda band, j: "cream" if band > 1 and band < 4 and (j < 4 or j >= 24) else "pine_dark" if j % 7 else "pine", "pine_dark", "pine")
    badge = Solid(c)                                                                       # a gear on the front of his cap
    x0, y0, z0 = profile(0, .445, .07)
    gear = [(math.sin(math.tau * i / 16) * (.036 if i // 2 % 2 else .026), math.cos(math.tau * i / 16) * (.036 if i // 2 % 2 else .026)) for i in range(16)]
    badge.loft([[head_point((x, y0 + dy + z * .25, z0 + z)) for x, z in gear] for dy in (.03, -.012)], "red_dark")
    badge.ball(head_point((0, y0 - .008, z0)), (.012, .01, .012), "cream", 7, 3)
    badge.build("badge", arm, material)
    merge(arm)
    return root

# ---- Merlor

HAT = [(0, .0, .27, .215), (0, .008, .37, .2), (.004, .02, .48, .163), (.012, .045, .59, .128), (.03, .085, .69, .096), (.062, .135, .765, .068), (.105, .19, .80, .044), (.15, .232, .79, .024), (.182, .25, .765, .006)]
HAT_RIG = {"hat_1": tuple(head_point((.012, .045, .59))), "hat_2": tuple(head_point((.062, .135, .765)))}
FLOW = [(.10, -.15, .40, .05), (.185, -.075, .435, .058), (.215, .06, .452, .06), (.205, .2, .43, .064), (.235, .33, .375, .067), (.205, .46, .365, .058), (.245, .585, .305, .04), (.215, .69, .335, .006)]


def felt(co, mid):
    """Hat cloth, wrapped round the crooked cone: angle (0 = front) and how far up."""
    def at(v):
        p = (v - Vector((0, 0, NECK))) / HEAD_SCALE
        k = max(0, min(len(HAT) - 2, next((i for i, q in enumerate(HAT[1:]) if p.z < q[2]), 5)))
        a, b = HAT[k], HAT[k + 1]
        t = max(0, min(1, (p.z - a[2]) / max(.001, b[2] - a[2])))
        return math.atan2(p.x - a[0] - (b[0] - a[0]) * t, -(p.y - a[1] - (b[1] - a[1]) * t)), (p.z - .27) / .55
    (a, t), (m, _) = at(co), at(mid)
    a = m + math.remainder(a - m, math.tau)
    return 448 + a / 7.1 * 128, 64 + 191 * max(0, min(1, t))


def star(x, z, cx, cz, r):
    """A four-pointed star as people sew them."""
    u, v = np.abs(x - cx) / r, np.abs(z - cz) / r
    return (np.sqrt(u) + np.sqrt(v) - 1) * r * .5


def crescent(x, z, cx, cz, r, turn=.5):
    return np.maximum(np.hypot(x - cx, z - cz) - r, r * .86 - np.hypot(x - cx - r * turn * .8, z - cz - r * turn * .45))


def build_merlor():
    """Merlor: older than the moon and just as crooked. A beard long enough to throw over his shoulder, and a hat with opinions."""
    root, arm = new_driver("merlor", HAT_RIG | {
        "beard_1": (0, -.17, .4), "beard_2": (0, -.21, .27), "flow_1": (.21, .02, .45), "flow_2": (.22, .24, .415), "flow_3": (.218, .43, .37),
        "mane_1": (0, .13, .47), "mane_2": (0, .2, .33), "cape": (0, .1, .37), "sleeve_L": (.215, -.13, .24), "sleeve_R": (-.215, -.13, .24),
        "lids": tuple(HEAD), "staff": (-.3, .27, .1)})
    c = Fine("merlor", skin="D9AE90", skin_shade="A97763", skin_light="EFCDAF", blush="C97C68", shadow="4B4466", socket="1D1B38",
             robe="273263", robe_dark="171D42", robe_light="3B4C8C", lining="5B3C86", lining_dark="3F2963", silver="C9D3EC", silver_dark="8792B8",
             beard="E9ECF6", beard_light="FFFFFF", beard_shade="BFC7DF", beard_dark="98A2C4", hair="D5DBEC", hair_shade="A9B2D0", hair_dark="838DB3",
             leather="6B4630", leather_dark="452C20", leather_light="93674A", oak="6A4B37", oak_dark="45301F", oak_light="93704F",
             ice="8FE4FF", ice_light="E4FBFF", ice_dark="3D8FE0", violet="A77BFF", potion="7DF0B4", glass="B8D4E8", parchment="E6D3A4")
    x, z, m = c.x, c.z, c.m
    c.face("skin")
    c.shape(oval(m, z, .15, -.075, .055, .035), "blush", .55, .05)
    c.shape(oval(m, z, .13, -.02, .06, .03), "skin_light", .6, .03)                        # cheekbones catch what light there is
    c.shape(oval(m, z, .24, -.02, .06, .2), "skin_shade", .7, .06)
    c.put(np.clip((z - .0) / .1, 0, 1), "shadow", .74)                                     # the brim's shadow lies over his eyes
    c.shape(oval(m, z, .096, .018, .068, .05), "shadow", .75, .04)
    c.shape(oval(m, z, .095, .01, .05, .034), "socket", .95, .02)
    c.shape(oval(m, z, .094, .01, .04, .027), "ice_dark", .75, .03)
    for q, w in ((((.045, -.022), (.09, -.034), (.14, -.018)), .0045), (((.055, -.045), (.095, -.054), (.13, -.044)), .0035),     # bags under the eyes, lines, frown
                 (((.15, .02), (.185, .028), (.215, .05)), .0035), (((.15, .008), (.19, .005), (.222, .012)), .0035), (((.15, -.004), (.185, -.018), (.21, -.03)), .003),
                 (((.055, -.075), (.09, -.105), (.105, -.15)), .005), (((.018, .06), (.022, .09), (.016, .12)), .004)):
        c.shape(stroke(m, z, q, w), "skin_shade" if q[0][1] < .05 else "socket", .9, .005)
    c.fur(z * 2, x * 1.3 + 3, .035)
    c.nape("hair_shade")
    c.body("robe")
    a, h, r = c.a, c.h, c.r
    c.put(np.clip(np.sin(a * 7 + 2 * np.sin(h * 11)) * .8, 0, 1), "robe_dark", .5)           # folds
    c.put(np.clip(np.sin(a * 7 + 2.2 + 2 * np.sin(h * 11)) * .7 - .2, 0, 1), "robe_light", .4)
    c.cloth(a * 22, h * 190, .05)
    front = np.abs(a) * .17
    c.shape(np.abs(front - .05) - .009, "silver_dark", 1, .003)                             # two embroidered bands down the front
    c.shape(np.abs(front - .05) - .0055, "silver", 1, .003)
    c.shape(np.abs(front - .05 - .003 * np.sin(h * 200)) - .0014, "gold", 1, .002)
    b2 = np.arctan2(np.sin(a - np.pi), np.cos(a - np.pi)) * .17
    c.shape(crescent(b2, h, 0, .2, .05), "silver", 1, .004)
    for sx, sz, q in ((.07, .25, .022), (-.08, .22, .018), (.075, .15, .016), (-.065, .14, .022), (.13, .2, .016), (-.14, .27, .018)):
        c.shape(star(b2, h, sx, sz, q), "silver", 1, .003)
    c.shape(np.abs(h - .018) - .012, "silver_dark", 1, .003)
    for left in (Fine.ARM, Fine.LEG):
        c.strip(left, "robe")
        c.put(np.clip(np.sin(c.u * 19 + 3 * np.sin(c.t * 6)) * .8, 0, 1), "robe_dark", .55)
        c.put(np.clip(np.sin(c.u * 19 + 2 + 3 * np.sin(c.t * 6)) - .3, 0, 1), "robe_light", .4)
        c.cloth(c.u * 22, c.t * 60, .05)
    c.put(np.abs(c.t - .86) < .035, "silver_dark")                                          # hem of the robe
    c.put(np.abs(c.t - .86) < .02, "silver")
    c.put(np.abs(c.t - .86 - .012 * np.sin(c.u * 50)) < .006, "gold")
    c.open(384, 64, 128, 192, "robe")                                                       # the hat: worn felt with stars and a moon
    ys, xs = np.mgrid[0:192, 0:128]
    A, T = (xs + .5 - 64) / 128 * 7.1, (ys + .5) / 192
    wide = .215 * (1 - T * .8)
    c.put(np.clip(np.sin(T * 30 + 2.2 * np.sin(A * 2 + T * 4)) - .25, 0, 1), "robe_dark", .75)
    c.put(np.clip(np.sin(T * 30 + 1.9 + 2.2 * np.sin(A * 2 + T * 4)) - .5, 0, 1), "robe_light", .75)
    c.fur(T * 1.5, A * .16 + 3, .09)
    for k, (sa, st, q) in enumerate(((0, .36, .042), (1.0, .27, .03), (-1.1, .3, .034), (2.05, .34, .034), (-2.1, .27, .04), (.55, .56, .026), (-.7, .55, .03), (2.7, .58, .034), (-2.6, .62, .028), (1.6, .5, .028), (-1.7, .47, .022), (1.5, .72, .02), (-1, .75, .02))):
        c.shape(star(np.arctan2(np.sin(A - sa), np.cos(A - sa)) * wide, T * .55, 0, st * .55, q), "gold" if k % 4 == 1 else "silver", 1, .004)
    c.shape(crescent(np.arctan2(np.sin(A - np.pi), np.cos(A - np.pi)) * wide, T * .55, 0, .225, .05), "silver", 1, .004)

    b = Solid(c)
    white = lambda *names: (lambda i, j: names[(j * 2 + (i // 5)) % len(names)])            # strands: shades run along a lock
    BEARD, HAIR = white("beard", "beard_shade", "beard_light"), white("hair", "hair_shade", "beard", "hair_dark")
    rows = [(0, .165, .15), (.04, .21, .185), (.085, .212, .19), (.13, .2, .176), (.19, .185, .165), (.25, .172, .155), (.31, .155, .14), (.42, .1, .1)]
    fine_body(b, "skin", "skin_light", rows=rows, arm=.07, leg=.1, shoe=("leather", "leather_dark", "leather_light", "leather_dark", "leather_light"))
    for s in (1, -1):
        side = "_L" if s > 0 else "_R"
        b.rig = "foot" + side                                                               # toes that curl up, with a turned-down boot top
        b.tube([(s * .155, -.4, .17, .05), (s * .157, -.425, .225, .036), (s * .16, -.405, .265, .022), (s * .162, -.375, .265, .008)], "leather", 8, 2)
        b.ball((s * .163, -.366, .262), (.016, .016, .016), "gold", 6, 3)
        b.tube([(s * .152, -.292, .088, .092), (s * .153, -.318, .088, .092)], "leather_light", 10, 1)
        b.rig = chain(["fore" + side, "sleeve" + side], [(s * .215, -.1, .33), (s * .215, -.14, .245), (s * .2, -.24, .14)], .04)      # wide sleeves that hang from the wrist
        sleeve = []
        for y, w, up, drop in ((-.09, .062, .062, .062), (-.15, .076, .064, .085), (-.21, .088, .066, .112), (-.262, .098, .07, .135), (-.27, .1, .072, .139), (-.268, .083, .056, .118), (-.22, .06, .04, .07)):
            k = (y + .09) / -.19
            cx, cz = s * (.215 - .037 * k), .252 + .042 * k
            ring = []
            for j in range(12):
                t = math.tau * j / 12
                ring.append((cx + math.sin(t) * w, y + (.05 if math.cos(t) < 0 else 0) * -math.cos(t) * k, cz + math.cos(t) * (up if math.cos(t) > 0 else drop)))
            sleeve.append(ring)
        b.loft(sleeve, lambda i, j: "silver" if i == 3 else "lining" if i == 4 else "lining_dark" if i > 4 else "robe_dark" if j % 3 == 0 else "robe" if j % 3 == 1 else "robe_light")
        b.rig = "hand" + side
        b.tube([(s * .19, -.345, .366, .012), (s * .225, -.352, .345, .012)], "gold", 5, 1)

    # mantle over the shoulders, longer at the back
    b.rig = lambda v: {"cape": .85 * soft(.38, .24, v.z) * soft(.02, .14, v.y), "chest": 1 - .85 * soft(.38, .24, v.z) * soft(.02, .14, v.y)}
    mantle = []
    for k, (z0, w, d) in enumerate(((.44, .085, .085), (.425, .13, .125), (.4, .19, .16), (.355, .245, .19), (.3, .278, .216), (.262, .29, .23), (.245, .292, .232), (.25, .25, .19))):
        n = 20
        ring = []
        for j in range(n):
            t = math.tau * j / n
            back, low = max(0, -math.cos(t)), soft(.44, .25, z0)
            sway = 1 + (.035 if j % 2 else -.03) * low
            ring.append((math.sin(t) * w * sway, .012 - math.cos(t) * d * sway + back * low * .03, z0 - low * (.055 * back + (.014 if j % 2 else 0)) + low * .03 * max(0, math.cos(t))))
        mantle.append(ring)
    b.loft(mantle, lambda i, j: "lining_dark" if i >= 6 else "silver" if i == 5 else "gold_dark" if i == 0 else "robe_dark" if (j + (i > 2)) % 4 == 0 else "robe_light" if j % 4 == 2 and i < 5 else "robe")
    b.rig = "chest"
    b.lathe([(.07, .385), (.118, .4), (.136, .44), (.142, .475), (.128, .47), (.08, .43)], lambda i, j: "silver" if i == 3 else "lining" if i > 3 else "robe_dark", 14, Matrix.Translation((0, .015, 0)))    # stand-up collar

    # belt with everything a wizard may need on the road
    b.rig = "hips"
    belt = lambda z0, w, d: [(px, .02 + py, z0) for px, py in superellipse(w, d, 2.1, 18)]
    b.loft([belt(.088, .2, .18), belt(.09, .225, .203), belt(.128, .221, .197), belt(.13, .19, .17)], "leather")
    b.loft([belt(.104, .2, .18), belt(.105, .2275, .2055), belt(.112, .2265, .2045), belt(.113, .19, .17)], "leather_light")
    for s, at, size, col in ((1, (.215, .07, .075), (.034, .045, .05), "leather"), (-1, (-.222, .03, .078), (.03, .042, .046), "leather_dark")):
        b.ball(at, size, col, 9, 5)
        b.ball((at[0] + s * .012, at[1], at[2] + .024), (size[0] * .92, size[1] * 1.05, .024), "leather_light", 9, 3)
        b.ball((at[0] + s * .04, at[1], at[2] + .008), (.008, .01, .01), "gold", 6, 3)
    b.tube([(.2, .15, .1, .02), (.235, .155, .1, .02)], "parchment", 7, 1)                    # a scroll and a small book at the back
    b.hull([(.195, .05, .045, .125), (.245, .05, .045, .125)], "lining", 6, 9, -.1)
    b.hull([(.205, .044, .05, .12), (.238, .056, .05, .12)], "parchment", 6, 9, -.1)
    b.hull([(.244, .014, .07, .1), (.25, .014, .07, .1)], "gold", 6, 9, -.1)
    b.tube([(-.2, .13, .12, .012), (-.245, .135, .1, .013), (-.248, .135, .045, .026), (-.248, .135, .02, .018)], lambda i, j: "wood" if i < 1 else "glass", 7, 2)

    # the head: hollow cheeks, a nose with a history
    b.rig = lambda v: {"chest": 1 - soft(.36, .44, v.z), "head": soft(.36, .44, v.z)}
    b.ball((0, 0, .40), (.1, .1, .105), "skin", 12, 5)
    b.rig = "head"
    hball(b, HEAD, (.235, .22, .255), HEADS, 18, 11, lambda v: Vector((v.x * (1 - .16 * soft(-.1, -.6, v.z)), v.y, v.z)))
    nose = [(0, -.2, .285, .022), (.003, -.238, .25, .031), (.007, -.275, .212, .035), (.008, -.302, .172, .04), (.006, -.3, .138, .031), (.004, -.275, .122, .012)]
    head_tube(b, nose, lambda i, j: "blush" if 6 <= i <= 8 else "skin_light" if j in (1, 2) else "skin", 9, 2, 1)
    for s in (1, -1):
        hball(b, (s * .034, -.252, .158), (.025, .034, .022), "skin", 8, 4)
        hball(b, (s * .125, -.182, .165), (.056, .034, .03), "skin", 9, 5)               # cheekbones
        hball(b, (s * .236, .005, .19), (.034, .04, .066), "skin", 8, 5)                      # ears
        for k, (dx, dz, w, col) in enumerate(((0, 0, .03, "beard"), (.012, .018, .024, "beard_light"), (.03, -.006, .02, "beard_shade"))):      # eyebrows with a life of their own, one always a little higher
            up = .016 if s > 0 else 0
            head_tube(b, [(s * (.03 + dx), -.222, .297 + dz * .4 + up, w * .5), (s * (.08 + dx), -.243, .309 + dz * .5 + up * 1.4, w * .8), (s * (.145 + dx), -.232, .302 + dz * .8 + up, w * .75), (s * (.215 + dx), -.21, .268 + dz * 1.6, w * .55), (s * (.268 + dx), -.19, .215 + dz * 2.4, .003)], col, 6, 2, .75)

    # moustache and beard: three layers of locks, each a little different
    for s in (1, -1):
        for pts, col in (([(.012, -.268, .13, .024), (.07, -.262, .108, .036), (.135, -.232, .07, .036), (.19, -.2, .02, .027), (.225, -.185, -.02, .017), (.262, -.18, -.012, .004)], BEARD),
                         ([(.01, -.276, .122, .018), (.05, -.28, .085, .03), (.09, -.27, .03, .03), (.115, -.262, -.04, .02), (.112, -.262, -.1, .004)], white("beard_light", "beard", "beard_shade"))):
            head_tube(b, [(s * p[0], *p[1:]) for p in pts], col, 6, 2, .8)
        for pts in ([(.2, -.05, .26, .034), (.215, -.1, .15, .046), (.18, -.15, .05, .056), (.12, -.18, -.02, .05)],):                                       # sideburns down into the beard
            head_tube(b, [(s * p[0], *p[1:]) for p in pts], BEARD, 8, 2, .9)
    head_tube(b, [(-.03, -.245, .06, .02), (0, -.265, .05, .026), (.03, -.245, .06, .02)], "beard_light", 6, 1, .9)
    b.rig = chain(["head", "beard_1", "beard_2"], [(0, -.12, .5), (0, -.17, .4), (0, -.21, .27), (0, -.22, .12)], .06)
    b.loft([[(px, y + py, zz) for px, py in superellipse(w, d, 2.2, 14)] for zz, y, w, d in
            ((.475, -.13, .1, .06), (.44, -.16, .17, .085), (.39, -.175, .185, .085), (.33, -.18, .165, .075), (.26, -.182, .13, .062), (.19, -.186, .095, .048), (.13, -.195, .055, .034), (.095, -.2, .015, .012))],
           lambda i, j: ("beard_shade", "beard", "beard_dark", "beard", "beard_shade")[j % 5])
    for k, (x0, x1, x2, z2, w) in enumerate(((-.13, -.15, -.12, .2, .042), (.13, .155, .13, .19, .042), (-.075, -.1, -.06, .125, .046), (.08, .095, .055, .12, .046), (0, .012, -.012, .07, .05),
                                             (-.04, -.052, -.075, .16, .034), (.045, .04, .07, .15, .034))):
        front = -.235 if k < 4 else -.25
        b.tube([(x0 * .7, -.19, .445, w * .7), (x0, front, .39, w), (x1, front - .005, .325, w * .95), ((x1 + x2) / 2 + .018 * (-1) ** k, front + .012, .26, w * .75), (x2, -.222, (z2 + .24) / 2, w * .5), (x2 + .02 * (-1) ** k, -.222, z2, .003)],
               (BEARD, white("beard_light", "beard"), white("beard", "beard_dark", "beard_light"))[k % 3], 6, 2, .72, (0, 1, 0))
    b.tube([(-.03, -.255, .235, .012), (0, -.262, .232, .018), (.03, -.25, .235, .012)], "leather", 6, 1)       # a cord with a bead round the middle
    b.ball((0, -.275, .228), (.018, .012, .018), "gold", 7, 3)

    # and the rest of it goes over his shoulder and out behind
    b.rig = chain(["chest", "flow_1", "flow_2", "flow_3"], [(.12, -.12, .42), (.21, .02, .45), (.22, .24, .415), (.218, .43, .37), (.225, .69, .33)], .07)
    b.tube(FLOW, white("beard", "beard_shade", "beard_light", "beard", "beard_dark"), 9, 2, .8)
    for k, (dx, dz, w, col) in enumerate(((.03, .02, .62, "beard_light"), (-.034, .012, .6, "beard"), (.005, .036, .55, "beard_shade"), (.012, -.03, .6, "beard_dark"))):
        pts = [(px + dx * (.6 + .5 * math.sin(i * 1.4 + k)), py + (.02 * k if i == 7 else 0), pz + dz * (1 + .4 * math.cos(i * 1.7 + k)), max(.003, pr * w)) for i, (px, py, pz, pr) in enumerate(FLOW)]
        b.tube(pts, white(col, "beard"), 5, 2, .8)
    for y, zz, xx in ((.40, .372, .218), (.425, .367, .216)): b.tube([(xx, y - .008, zz + .001, .064), (xx, y + .008, zz - .001, .064)], "gold" if y > .41 else "leather", 9, 1)

    # long hair down his back
    b.rig = chain(["head", "mane_1", "mane_2"], [(0, .1, .62), (0, .15, .47), (0, .215, .33), (0, .25, .16)], .06)
    b.loft([[(px, y + py, zz) for px, py in superellipse(w, d, 2.2, 16)] for zz, y, w, d in
            ((.66, .03, .15, .12), (.6, .045, .205, .17), (.53, .055, .215, .185), (.46, .075, .2, .17), (.4, .11, .175, .13), (.33, .15, .15, .09), (.27, .185, .11, .055), (.22, .2, .04, .02))],
           lambda i, j: ("hair_shade", "hair", "hair_dark", "hair", "beard")[j % 5])
    for k in range(7):
        t = (k - 3) / 3
        out, low = 1 - abs(t) * .28, .15 + .06 * abs(t) + (.03 if k % 2 else 0)
        b.tube([(t * .15, .14 * out + .03, .64, .03), (t * .2, .2 * out + .025, .55, .05), (t * .235, .215 * out + .035, .47, .054), (t * .24 + .016 * (-1) ** k, .235 * out + .025, .39, .046), (t * .2 - .016 * (-1) ** k, .265 * out + .015, .29, .034), (t * .215 + .024 * (-1) ** k, .285 * out + .025, low, .003)],
               white(*(("hair", "beard", "hair_shade"), ("beard", "hair", "beard_light"), ("hair_shade", "hair", "hair_dark"))[k % 3]), 6, 2, .7, (0, 1, 0))
    for s in (1, -1):                                                                        # two locks in front of the ears
        b.rig = "head"
        head_tube(b, [(s * .2, -.09, .3, .026), (s * .245, -.1, .2, .034), (s * .25, -.08, .1, .03), (s * .235, -.1, .02, .02), (s * .255, -.1, -.04, .003)], HAIR, 7, 2, .8)
    # eyelids wait inside his head until he blinks
    b.rig = "lids"
    for s in (1, -1): b.ball(head_point((s * .094, -.12, .24)), (.045, .032, .036), "shadow", 9, 4)
    material = c.material()
    b.build("body", arm, material)

    hat = Solid(c)
    hat.rig = chain(["head", "hat_1", "hat_2"], [head_point((0, 0, .27)), head_point((.012, .045, .59)), head_point((.062, .135, .765)), head_point((.182, .25, .765))], .05)
    path = smooth_path(HAT, 2)
    cone = []
    for i, p in enumerate(path):                                                             # crumpled: every other ring caves in somewhere else
        fwd = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).to_3d().normalized()
        side = Vector((0, 1, 0)).cross(fwd).normalized()
        top = fwd.cross(side)
        up = i / (len(path) - 1)
        ring = []
        for j in range(16):
            t = math.tau * j / 16
            dent = 1 + (.1 * math.sin(t * 2 + i * 1.3) + .07 * math.sin(i * 2.1 + t)) * soft(.1, .35, up) * soft(1, .8, up)
            ring.append(head_point(p.to_3d() + p.w * dent * (side * math.sin(t) - top * math.cos(t))))
        cone.append(ring)
    hat.loft(cone, Project(felt))
    hat.rig = "head"
    n, brim = 28, []
    def edge(r, dz):
        ring = []
        for j in range(n):
            t = math.tau * j / n
            wave = (r - .2) / .24
            droop = -.05 * wave * wave + .034 * wave * math.sin(t * 2 + .7) + .02 * wave * math.sin(t * 5 + 1) + .075 * wave * max(0, math.cos(t)) + .012 * math.cos(t) + .085 * wave * max(0, -math.cos(t)) ** 1.5     # turned up behind, clear of roll bars
            ring.append(head_point((math.sin(t) * r * 1.04, -math.cos(t) * r * .98 + .01, .328 + droop + dz)))
        return ring
    for r, dz in ((.17, .03), (.225, .02), (.3, .016), (.375, .014), (.425, .012), (.443, .002), (.428, -.012), (.36, -.012), (.27, -.012), (.17, -.012)): brim.append(edge(r, dz))
    hat.loft(brim, lambda i, j: "silver" if i in (4, 5) else "robe_dark" if i > 5 else "robe_light" if i == 3 else "robe")
    band = lambda zz, r: [head_point((math.sin(math.tau * j / 16) * r, .004 - math.cos(math.tau * j / 16) * r, zz)) for j in range(16)]
    hat.loft([band(.35, .18), band(.352, .222), band(.405, .211), band(.407, .17)], "leather")
    hat.loft([band(.371, .18), band(.372, .2235), band(.385, .2215), band(.386, .17)], "gold_dark")
    for (px, pz, w, hh) in ((0, .414, .042, .01), (0, .344, .042, .01), (-.037, .379, .01, .042), (.037, .379, .01, .042)): hball(hat, (px, -.226, pz), (w, .016, hh), "gold", 7, 3)
    for k, (px, pz, l) in enumerate(((.2, .39, .12), (.215, .38, .1))):                    # two raven feathers in the band
        head_tube(hat, [(px, .03, pz, .01), (px + .035, .07 + k * .05, pz + l * .7, .026), (px + .045, .11 + k * .07, pz + l * 1.4, .004)], "ink" if k else "lining_dark", 5, 2, .35)
    hat.build("hat", arm, material)

    staff = Solid(c)                                                                         # strapped to the back of the seat
    staff.rig = "staff"
    BARK = lambda i, j: ("oak", "oak_dark", "oak", "oak_light", "oak", "oak_dark", "oak_light")[(j + i // 4) % 7]
    staff.tube([(-.275, .25, -.02, .022), (-.3, .262, .12, .027), (-.325, .27, .28, .023), (-.365, .28, .42, .027), (-.385, .29, .56, .023), (-.43, .3, .7, .029), (-.445, .3, .8, .034), (-.452, .3, .86, .03)], BARK, 7, 2)
    for k in range(4):                                                                       # roots that hold the crystal
        t = math.tau * k / 4 + .5
        q, w = Vector((math.cos(t), math.sin(t), 0)), .012 if k == 1 else 0
        at = lambda r, h: tuple(Vector((-.452, .3, h)) + q * r)
        staff.tube([(*at(.012, .84), .022), (*at(.062, .9), .021), (*at(.083 + w, .97), .018), (*at(.066 + w, 1.05), .014), (*at(.028 + w * 3, 1.11 + (k % 2) * .025), .004)], BARK, 6, 2)
    for zz, xx, yy in ((.16, -.307, .264), (.2, -.3135, .267), (.62, -.406, .294)): staff.tube([(xx + .005, yy, zz - .012, .033), (xx - .003, yy, zz + .012, .033)], "leather", 8, 1)
    staff.tube([(-.405, .315, .62, .005), (-.44, .33, .57, .005), (-.445, .33, .53, .004)], "leather_light", 4, 1)
    staff.ball((-.446, .33, .515), (.013, .013, .018), "gold", 6, 3)
    staff.tube([(-.445, .33, .5, .012), (-.448, .335, .44, .02), (-.45, .335, .39, .003)], "ink", 5, 1, .4, (0, 1, 0))
    staff.build("staff_wood", arm, material)
    merge(arm)

    glow = Solid(c)                                                                          # what shines: a mesh of its own, so it can pulse
    glow.rig = "head"
    for s in (1, -1): glow.ball(head_point((s * .094, -.2105, .24)), (.0245, .013, .0175), lambda i, j: "ice_light" if i == 0 or i > 2 else "ice", 8, 4)
    glow.rig = "staff"
    def gem(at, r, tall, turn=0, n=6):
        rows = [(.02, -1), (.72, -.42), (1, .1), (.62, .62), (.02, 1)]
        glow.loft([[(at[0] + math.cos(turn + math.tau * j / n) * r * w, at[1] + math.sin(turn + math.tau * j / n) * r * w, at[2] + tall * q) for j in range(n)] for w, q in rows],
                  lambda i, j: ("ice", "ice_light", "ice_dark", "ice", "violet", "ice_light")[(j + i * 2) % 6])
    gem((-.452, .3, .985), .046, .088)
    gem((-.425, .315, .925), .02, .036, .4, 5)
    gem((-.482, .285, .92), .018, .034, 1, 5)
    glow.rig = "hips"
    glow.ball((-.2515, .136, .042), (.024, .024, .02), "potion", 7, 4)
    glow.rig = "hand_L"
    glow.ball((.207, -.353, .37), (.013, .012, .011), "ice", 6, 3)
    shine = material.copy()
    shine.name = "dc_merlor_glow"
    glow.build("glow", arm, shine)
    return root


# ---------------------------------------------------------------- vehicles

def wheel(canvas, name, parent, material, location, r, w, knobbly=.045):
    """Tyre with tread blocks, a dished rim, five spokes, a brake disc behind them and wheel nuts. knobbly: how deep the tread is."""
    s = Solid(canvas)
    h, n = w / 2, 18
    turn = Matrix.Rotation(math.copysign(math.pi / 2, location[0]), 4, "Y")
    rows = [(.6, -.7), (.7, -.92), (.86, -1), (.95, -.86), (1, -.52), (1, -.06), (1, .06), (1, .52), (.95, .86), (.86, 1), (.72, .94), (.69, .98), (.63, .96), (.6, .55)]

    def groove(i, j):
        return i in (4, 5) and j % 3 == 0 or i in (6, 7) and j % 3 == 1
    s.loft([[turn @ Vector((k * math.cos(a), k * math.sin(a), y * h)) for a, k in
             ((math.tau * j / n, r * q * (1 - knobbly * groove(i, j))) for j in range(n))] for i, (q, y) in enumerate(rows)],
           lambda i, j: ("ink" if groove(i, j) or groove(i, (j + 1) % n) else "tyre") if 3 <= i < 8 else "tyre" if i < 9 else "metal_dark" if i == 9 and j % 6 < 2 else "tyre" if i < 10 else "cream" if i < 12 else "metal")
    s.lathe([(r * .46, h * .2), (r * .46, h * .6), (r * .2, h * .62), (r * .2, h * .2)], lambda i, j: "metal_dark" if j % 2 else "metal", 16, turn)
    for k in range(5):
        a = math.tau * k / 5
        d = Vector((math.cos(a), math.sin(a), 0))
        s.tube([(*(turn @ (d * r * q + Vector((0, 0, h * y)))), r * t) for q, y, t in ((.12, .92, .1), (.36, .84, .075), (.65, .74, .085))], "yellow", 6, 1, .7, tuple(turn @ Vector((0, 0, 1))))
        e = Vector((math.cos(a + .63), math.sin(a + .63), 0))
        s.ball(turn @ (e * r * .155 + Vector((0, 0, h * 1.02))), (.014, .014, .014), "metal", 5, 3)
    s.lathe([(r * .2, h * .5), (r * .21, h * .98), (r * .15, h * 1.04), (r * .1, h * 1.06), (r * .09, h * 1.22), (r * .05, h * 1.27)], lambda i, j: "red_dark" if i > 1 else "metal_dark", 12, turn)
    s.build(name, parent, material, location)


def steering_wheel(canvas, root, material, seat):
    """Placed so every driver's paws meet it: the same offset from the seat in every vehicle."""
    sw = Solid(canvas)
    tilt = Matrix.Rotation(math.radians(48), 3, "X")
    sw.loft([[tilt @ Vector(((.15 + .027 * math.cos(t)) * math.cos(a), (.15 + .027 * math.cos(t)) * math.sin(a),
                             .027 * math.sin(t))) for a in (math.tau * i / 20 for i in range(20))]
             for t in (math.tau * k / 6 for k in range(6))], lambda i, j: "red" if j in (4, 5) else "metal_dark" if j in (0, 9, 10, 19) else "ink", closed=True)
    for a in (0, math.pi, math.pi * 1.5):
        sw.tube([(0, 0, 0, .02), (*(tilt @ Vector((.07 * math.cos(a), .07 * math.sin(a), 0))), .015), (*(tilt @ Vector((.15 * math.cos(a), .15 * math.sin(a), 0))), .02)], "metal", 6, 1)
    sw.ball((0, 0, 0), (.05, .045, .045), "metal_dark", 12, 5)
    sw.ball(tilt @ Vector((0, 0, .03)), (.032, .03, .03), "yellow", 10, 4)
    sw.build("steering_wheel", root, material, Vector(seat) + Vector((0, -.42, .3)))
    marker("seat", root, seat)    # the driver's origin goes here


def wheels(canvas, root, material, front, rear, knobbly=.045):
    for end, (x, y, r, w) in (("F", front), ("R", rear)):
        for s, tag in ((1, "L"), (-1, "R")):
            wheel(canvas, f"wheel_{end}{tag}", root, material, (s * x, y, r), r, w, knobbly)


# ---- the little things that make them look built instead of moulded

def bolts(b, points, r=.013, color="metal"):
    for p in points:
        for s in (1, -1): b.ball((s * p[0], *p[1:]), (r, r, r), color, 6, 3)


def lamp(b, x, y, z, r, way=-1, glass="glow"):
    """A round light with a chrome ring; way -1 looks forwards."""
    for s in (1, -1):
        b.tube([(s * x, y - way * .07, z, r * .9), (s * x, y + way * .01, z, r * 1.16), (s * x, y + way * .03, z, r * 1.1)], "metal", 14, 1)
        b.ball((s * x, y + way * .015, z), (r * .93, .05, r * .93), glass, 12, 5)
        if glass == "glow": b.ball((s * x - r * .3, y + way * .055, z + r * .32), (r * .2, .015, r * .16), "white", 6, 3)


def grille(b, y, z0, z1, w, bars=7, color="metal", way=-1):
    b.hull([(y - .03, w, z0, z1), (y + .03, w, z0, z1)], "ink", 4, 9)
    for k in range(bars):
        x = (k / (bars - 1) - .5) * 1.8 * w
        b.tube([(x, y + way * .03, z0 + .01, .009), (x, y + way * .036, z1 - .01, .009)], color, 5, 1, 1, (1, 0, 0))


def mirrors(b, x, y, z, color):
    for s in (1, -1):
        b.tube([(s * x, y, z - .07, .014), (s * (x + .05), y, z - .02, .012), (s * (x + .09), y, z, .012)], "metal", 6, 1)
        b.ball((s * (x + .1), y, z + .012), (.052, .032, .038), color, 9, 4)
        b.ball((s * (x + .1), y + .018, z + .012), (.043, .02, .03), "sky" if color != "sky" else "white", 8, 3)


def plate(b, y, z, text=((-.075, .03), (-.03, .02), (.015, .03), (.06, .025))):
    b.hull([(y - .012, .13, z - .042, z + .042), (y + .012, .13, z - .042, z + .042)], "cream", 4, 99)
    for x, w in text: b.hull([(y, w / 2, z - .024, z + .024), (y + .018, w / 2, z - .024, z + .024)], "ink", 4, 99, x)


DIGITS = {"7": [[(-.42, .62), (.42, .62), (-.1, -.65)]], "1": [[(-.25, .35), (.06, .65), (.06, -.65)], [(-.28, -.65), (.38, -.65)]], "3": [[(-.4, .62), (.38, .62), (.02, .08), (.42, -.25), (.1, -.65), (-.42, -.5)]],
          "8": [[(0, .02), (.36, .33), (0, .66), (-.36, .33), (0, .02), (.42, -.32), (0, -.66), (-.42, -.32), (0, .02)]], "5": [[(.4, .64), (-.35, .64), (-.38, .1), (.15, .15), (.42, -.25), (.1, -.64), (-.42, -.5)]],
          "2": [[(-.4, .35), (-.05, .66), (.38, .35), (-.4, -.62), (.45, -.62)]]}


def number(b, x, y, z, r, digit):
    """A race number in a circle on both sides."""
    for s in (1, -1):
        b.lathe([(r * 1.12, -.02), (r * 1.12, .006), (r, .012)], lambda i, j: "ink" if i < 1 else "cream", 18, Matrix.Translation((s * x, y, z)) @ Matrix.Rotation(s * math.pi / 2, 4, "Y"))
        for line in DIGITS[digit]:
            b.tube([(s * (x + .012), y + s * u * r * .8, z + v * r * .8, r * .12) for u, v in line], "ink", 5, 1, .5, (s, 0, 0))


def door(b, x, y0, y1, z0, z1, color, handle=True):
    for s in (1, -1):
        b.hull([(y0 - .012, .03, z0 - .012, z1), (y1 + .012, .03, z0 - .012, z1)], "ink", 4, 99, s * (x - .024))
        b.hull([(y0, .03, z0, z1 + .004), (y1, .03, z0, z1 + .004)], color, 4, 99, s * (x - .016))
        if handle: b.tube([(s * (x + .012), y1 - .16, z1 - .07, .012), (s * (x + .026), y1 - .11, z1 - .07, .012), (s * (x + .012), y1 - .06, z1 - .07, .012)], "metal", 6, 1)


def seat_trim(b, y, z0, z1, w=.2, color="cream"):
    """Piping and pleats on the front of a flat backrest, and a headrest."""
    edge = [(-w, z0), (-w, z1 - .05), (-w * .7, z1), (w * .7, z1), (w, z1 - .05), (w, z0)]
    b.tube([(x, y, z, .013) for x, z in edge], color, 5, 1, 1, (0, 1, 0))
    for k in (-1, 0, 1): b.tube([(k * w * .5, y + .004, z0, .009), (k * w * .5, y + .004, z1 - .05, .009)], "ink", 4, 1)
    b.hull([(y + .02, .09, z1 + .0, z1 + .09), (y + .06, .1, z1 - .02, z1 + .1), (y + .1, .09, z1, z1 + .09)], "seat", 10, 3)


def louvres(b, x, y, z, count, w=.07, step=.045, slope=0):
    for k in range(count):
        b.hull([(y + k * step, w, z + k * step * slope - .02, z + k * step * slope + .012), (y + k * step + .02, w, z + k * step * slope - .02, z + k * step * slope + .016)], "ink", 6, 5, x)


def exhaust(b, points, tip=.01, color="metal"):
    """A pipe with a rolled, dark end."""
    b.tube(points, color, 10, 2)
    (x0, y0, z0, r0), (x, y, z, r) = points[-2:]
    d = (Vector((x, y, z)) - Vector((x0, y0, z0))).normalized()
    a, e, f = Vector((x, y, z)) - d * .012, Vector((x, y, z)) + d * .014, Vector((x, y, z)) + d * .02
    b.tube([(*a, r + tip), (*e, r + tip)], "metal", 10, 1)
    b.tube([(*e, r * .75), (*f, r * .72)], "ink", 8, 1)


def trim_kart(b):
    number(b, .628, -.06, .265, .088, "7")
    for s in (1, -1):
        b.tube([(s * .5, -.36, .17, .018), (s * .665, -.27, .16, .018), (s * .675, .1, .16, .018), (s * .52, .24, .18, .018)], "metal", 7, 2)       # side bars
        louvres(b, s * .2, -.62, .505, 3, .035, .05, .3)
        b.tube([(s * .14, .6, .46, .012), (s * .2, .63, .56, .012), (s * .1, .66, .6, .012)], "red", 5, 3)                                            # plug leads
        for y in (.72, .8): b.tube([(s * .19, y, .3, .056), (s * .215, y + .02, .305, .056)], "metal_dark", 9, 1)
    for k in range(5): b.hull([(.52, .225, .235 + k * .045, .25 + k * .045), (.81, .225, .235 + k * .045, .25 + k * .045)], "metal", 8, 5)           # cooling fins
    for k in range(12):                                                                                                                                 # pleated air filter
        a = math.tau * k / 12
        b.tube([(.132 * math.cos(a), .67 + .132 * math.sin(a), .5, .012), (.132 * math.cos(a), .67 + .132 * math.sin(a), .59, .012)], "cream", 4, 1, 1, (1, 0, 0))
    side = []                                                                                                                                          # seat piping along the edge of the shell
    for k in range(7):
        t = .15 + .85 * k / 6
        a, r = math.radians(105 - 50 * t), .255 + .035 * t
        side.append((r * math.sin(a) * 1.02, .16 + .06 * t + r * math.cos(a), .185 + .475 * t, .014))
    top = [(.29 * math.sin(a) * 1.02, .22 + .29 * math.cos(a), .662, .014) for a in (math.radians(q) for q in (30, 0, -30))]
    b.tube(side + top + [(-x, *q) for x, *q in side[::-1]], "cream", 6, 1)
    lamp(b, .17, -.955, .27, .045)
    b.lathe([(.055, 0), (.055, .012), (.045, .02)], lambda i, j: "metal", 12, Matrix.Translation((0, -.62, .515)) @ Matrix.Rotation(.3, 4, "X"))     # filler cap
    bolts(b, [(.1, -.36, .57), (.22, -.36, .545), (.3, -.965, .245), (.36, .78, .24), (.2, .87, .245)])
    b.tube([(-.3, .8, .2, .012), (-.31, .86, .7, .008), (-.33, .95, 1.16, .006)], "ink", 5, 2)                                                       # whip with a pennant
    b.loft([[(-.327 + dx, y, z) for y, z in ((.94, 1.15), (.92, 1.0), (1.17, 1.06))] for dx in (-.006, .006)], "yellow")


def trim_car(b):
    lamp(b, .27, -1.12, .34, .085)
    lamp(b, .29, 1.115, .33, .05, 1, "red")
    grille(b, -1.165, .215, .31, .14, 7)
    mirrors(b, .43, -.36, .6, "sky")
    door(b, .456, -.3, .26, .2, .485, "sky")
    plate(b, 1.125, .24)
    seat_trim(b, .335, .3, .66)
    for s in (1, -1):
        b.tube([(s * .455, -.92, .3, .009), (s * .463, 0, .3, .009), (s * .455, .95, .3, .009)], "metal", 5, 1)           # chrome strip
        b.tube([(s * .19, -.4, .56, .009), (s * .12, -.385, .62, .009), (s * .02, -.38, .635, .009)], "ink", 5, 1)       # wipers
        exhaust(b, [(s * .3, .95, .15, .03), (s * .3, 1.13, .15, .034)])
        louvres(b, s * .22, -.72, .515, 4, .06, .04, .06)
    b.tube([(-.03, -1.13, .42, .012), (0, -1.15, .47, .014), (.0, -1.13, .5, .004)], "metal", 6, 1)                       # bonnet mascot
    b.tube([(-.4, .5, .53, .024), (-.2, .49, .575, .034), (.2, .49, .575, .034), (.4, .5, .53, .024)], "seat", 8, 2)     # folded roof
    for x in (-.2, 0, .2): b.tube([(x, .455, .6, .008), (x, .5, .615, .008), (x, .53, .57, .008)], "cream", 4, 1)
    b.tube([(.36, .82, .5, .01), (.365, .88, .8, .006), (.36, .93, 1.02, .004)], "ink", 5, 1)
    b.lathe([(.04, 0), (.04, .012), (.03, .018)], "metal", 10, Matrix.Translation((.452, .75, .41)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))


def trim_truck(b):
    lamp(b, .27, -1.065, .78, .088)
    lamp(b, .29, 1.09, .8, .05, 1, "red")
    grille(b, -1.1, .7, .86, .15, 7)
    number(b, .448, -.03, .81, .1, "8")
    mirrors(b, .43, -.34, 1.13, "yellow")
    plate(b, 1.09, .7)
    seat_trim(b, .345, .78, 1.12, .24)
    b.tube([(-.24, -1.14, .66, .025), (-.22, -1.17, .95, .025), (.22, -1.17, .95, .025), (.24, -1.14, .66, .025)], "metal", 8, 2)       # bull bar with a winch
    b.tube([(-.1, -1.14, .67, .045), (.1, -1.14, .67, .045)], lambda i, j: "tan" if j % 2 else "tan_dark", 10, 1)
    b.tube([(-.39, .45, 1.1, .024), (-.36, .45, 1.32, .024), (.36, .45, 1.32, .024), (.39, .45, 1.1, .024)], "metal_dark", 8, 2)          # roll bar with spots
    for x in (.12, .26): lamp(b, x, .43, 1.36, .05)
    for s in (1, -1):
        for k in range(6): b.tube([(s * .44, .56, .78 + k * .09, .052), (s * .44, .56, .8 + k * .09, .052)], "metal_dark", 9, 1, 1, (0, 1, 0))
        b.hull([(-.95, .1, .82, .86), (-.68, .14, .875, .915), (-.42, .1, .82, .86)], "grape", 10, 3, s * .47, 3)                              # mudguards
        b.hull([(.42, .1, .82, .86), (.68, .14, .875, .915), (.95, .1, .82, .86)], "grape", 10, 3, s * .47, 3)
        b.hull([(-.34, .07, .585, .62), (.34, .07, .585, .62)], "metal", 6, 4, s * .47)                                                      # steps
        for y, lean in ((-.68, .16), (.68, -.16)):                                                                                               # coil springs
            path = [Vector((s * .33, y, .46)).lerp(Vector((s * .2, y + lean, .62)), t / 12) + .042 * Vector((math.cos(t * 1.7), math.sin(t * 1.7), 0)) for t in range(13)]
            b.tube([(*q, .012) for q in path], "red", 5, 1)
        b.tube([(s * .387, .47, 1.03, .017), (s * .387, 1.04, 1.02, .017)], "yellow", 6, 1)
        louvres(b, s * .22, -.86, .985, 4, .06, .05, .13)
    # things in the back: a crate, a spare wheel and a rolled-up blanket
    b.hull([(.56, .13, .73, .92), (.8, .13, .73, .92)], "wood", 4, 99, -.2)
    for z in (.76, .825, .89): b.hull([(.55, .137, z - .022, z + .022), (.81, .137, z - .022, z + .022)], "wood_light", 4, 99, -.2)
    b.lathe([(.12, 0), (.17, .0), (.185, .03), (.185, .08), (.17, .11), (.12, .11), (.11, .07)], lambda i, j: "tyre" if i < 5 else "metal", 18, Matrix.Translation((.15, .72, .74)) @ Matrix.Rotation(.2, 4, "Y"))
    b.tube([(-.3, .93, .78, .055), (.3, .93, .78, .055)], lambda i, j: "red" if i % 2 else "cream", 10, 3)
    bolts(b, [(.36, .41, 1.05), (.3, 1.08, .92), (.445, -.45, .68), (.445, .3, .68), (.445, .85, .7)])


def trim_roadster(b):
    lamp(b, .29, -1.115, .29, .07)
    for s in (1, -1): b.hull([(1.0, .075, .355, .39), (1.03, .075, .355, .39)], "red", 8, 4, s * .28)
    grille(b, -1.19, .15, .21, .2, 9)
    number(b, .492, -.02, .3, .085, "2")
    mirrors(b, .4, -.4, .55, "teal")
    seat_trim(b, .33, .28, .6, .18)
    plate(b, 1.005, .25)
    for s in (1, -1):
        b.hull([(.6, .02, .7, .86), (.9, .02, .69, .85)], "teal_dark", 6, 5, s * .485)                                       # end plates on the wing
        exhaust(b, [(s * .13, .9, .17, .036), (s * .13, 1.04, .17, .04)])
        louvres(b, s * .41, -.74, .525, 3, .055, .05, -.02)
        louvres(b, s * .24, .55, .49, 4, .07, .05, 0)
        b.tube([(s * .19, -1.12, .355, .008), (s * .2, -.6, .475, .008), (s * .2, -.42, .495, .008)], "teal_dark", 4, 1)      # bonnet edges
        b.tube([(s * .497, .2, .2, .012), (s * .497, -.35, .2, .012)], "metal", 5, 1)
    b.hull([(-1.26, .33, .115, .135), (-1.1, .4, .115, .135)], "ink", 8, 5)                                                    # splitter
    for x in (-.24, -.08, .08, .24): b.hull([(.9, .008, .12, .2), (1.06, .008, .12, .21)], "ink", 4, 99, x)                 # diffuser
    b.hull([(.62, .1, .795, .8), (.87, .1, .785, .79)], "cream", 4, 99)
    b.lathe([(.045, 0), (.045, .012), (.034, .018)], "metal", 12, Matrix.Translation((.2, .85, .495)))


def trim_rally(b):
    lamp(b, .23, -1.13, .55, .092)
    lamp(b, .3, .985, .48, .055, 1, "red")
    for x in (.09, .27): lamp(b, x, .4, 1.045, .055)                                                                           # spotlights on the roll hoop
    grille(b, -1.155, .36, .45, .16, 7)
    number(b, .468, -.05, .45, .095, "5")
    mirrors(b, .41, -.38, .8, "yellow")
    seat_trim(b, .335, .45, .7, .18)
    plate(b, 1.005, .38)
    b.tube([(-.38, -.42, .69, .02), (-.33, -.38, .87, .02), (.33, -.38, .87, .02), (.38, -.42, .69, .02)], "metal_dark", 8, 2)
    b.tube([(-.24, -1.2, .33, .022), (-.22, -1.23, .6, .022), (.22, -1.23, .6, .022), (.24, -1.2, .33, .022)], "metal", 8, 2)
    for s in (1, -1):
        b.tube([(s * .385, .45, .95, .02), (s * .3, .92, .6, .02)], "metal_dark", 7, 1)                                        # braces
        for y in (-.65, .66):
            path = [Vector((s * .36, y, .4)).lerp(Vector((s * .27, y, .62)), t / 10) + .038 * Vector((math.cos(t * 1.7), math.sin(t * 1.7), 0)) for t in range(11)]
            b.tube([(*q, .012) for q in path], "red", 5, 1)
        b.hull([(.87, .012, .13, .34), (.89, .012, .13, .34)], "ink", 4, 99, s * .5)
        b.hull([(.875, .09, .14, .36), (.892, .09, .14, .36)], "red_dark", 4, 99, s * .54)                                     # mud flaps
        louvres(b, s * .22, -.9, .672, 4, .06, .05, .1)
        exhaust(b, [(s * .12, .85, .32, .035), (s * .12, 1.06, .34, .04)])
        b.tube([(s * .462, .25, .345, .01), (s * .462, -.4, .345, .01)], "red_dark", 5, 1)
    b.hull([(.56, .15, .74, .765), (.8, .16, .725, .75)], "ink", 8, 5)
    for k in range(4): b.hull([(.58 + k * .055, .15, .76, .772), (.6 + k * .055, .15, .757, .77)], "metal", 4, 99)
    b.lathe([(.1, 0), (.15, 0), (.165, .03), (.165, .07), (.15, .1), (.1, .1), (.09, .06)], lambda i, j: "tyre" if i < 5 else "metal", 18, Matrix.Translation((0, .97, .62)) @ Matrix.Rotation(-1.25, 4, "X"))
    b.tube([(-.33, .92, .6, .01), (-.335, .98, 1.0, .006), (-.33, 1.05, 1.32, .004)], "ink", 5, 1)


def trim_vortex(b):
    number(b, .553, .12, .32, .075, "1")
    mirrors(b, .33, -.36, .56, "iron")
    seat_trim(b, .335, .26, .58, .18, "yellow")
    for s in (1, -1):
        b.tube([(s * .16, -1.22, .3, .009), (s * .2, -.82, .405, .009), (s * .27, -.4, .53, .009)], "glow", 4, 1)           # light strips
        b.hull([(-1.2, .1, .215, .245), (-1.14, .1, .235, .265)], "glow", 8, 4, s * .27)
        for k in range(5): b.hull([(-.24 + k * .05, .012, .27, .37), (-.225 + k * .05, .012, .27, .37)], "metal_dark", 4, 99, s * .535)   # radiator fins
        louvres(b, s * .36, .16, .475, 5, .08, .06, -.05)
        exhaust(b, [(s * .1, .95, .33, .04), (s * .1, 1.13, .35, .044)])
        b.hull([(-1.27, .2, .245, .262), (-1.1, .18, .25, .265)], "yellow", 8, 5, s * .33)                                      # second front blade
        for x in (.12, .24, .36): b.hull([(.95, .007, .1, .21), (1.18, .007, .1, .23)], "yellow" if x == .24 else "iron", 4, 99, s * x * .8)
        b.tube([(s * .46, -.3, .13, .016), (s * .47, .1, .12, .018), (s * .46, .5, .13, .016)], "yellow", 5, 1)
        b.hull([(.7, .012, .74, .76), (.93, .012, .9, .92)], "red", 4, 99, s * .528)
    b.hull([(.62, .012, .72, .74), (.75, .012, .72, .92), (1.12, .012, .3, .52)], "iron", 4, 99)                                # shark fin
    b.hull([(1.13, .05, .29, .36), (1.17, .05, .29, .36)], "red", 6, 5)                                                        # rain light
    b.tube([(0, .52, .74, .02), (0, .56, .84, .016)], "ink", 6, 1); b.ball((0, .565, .85), (.03, .05, .022), "yellow", 7, 3)   # camera pod
    b.ball((0, -1.27, .21), (.05, .03, .04), "yellow", 10, 4)
    b.tube([(.09, -.95, .37, .006), (.09, -.96, .44, .005)], "metal", 4, 1)


def build_kart():
    root = new_root("kart")
    c = Canvas("dc_kart", 64)
    material = c.material()
    b = Solid(c)
    # floor pan
    b.hull([(-.8, .2, .12, .19), (-.7, .3, .1, .21), (-.3, .36, .1, .21), (.5, .36, .1, .21),
            (.78, .3, .1, .21), (.84, .24, .12, .19)], "metal_dark", 8, 4)
    # nose cowl with a cream racing stripe down the middle
    b.hull([(-1.0, .13, .17, .27), (-.95, .22, .13, .33), (-.78, .28, .12, .41), (-.55, .31, .12, .5),
            (-.36, .33, .13, .57), (-.3, .29, .16, .54)],
           lambda i, j: "cream" if j in (2, 3) else "red", 14, 2.8, smooth=2)
    # side pods
    for s in (1, -1):
        b.hull([(-.33, .07, .19, .29), (-.28, .13, .14, .36), (-.05, .16, .12, .41), (.15, .15, .12, .39),
                (.24, .09, .17, .33)], lambda i, j: "yellow" if i in (4, 5) else "red", 12, 2.8, x=s * .47, smooth=2)
    # bucket seat: cushion plus a wrapped backrest
    b.ball((0, .17, .235), (.27, .27, .075), "seat", 10, 4)
    rows, cols = 3, 6

    def shell(inset):
        grid = []
        for i in range(rows + 1):
            v = i / rows
            z, r = .18 + .48 * v, .27 + .035 * v - inset
            reach = math.radians(105 - 50 * v)
            grid.append([(r * math.sin(a) * 1.02, .16 + .06 * v + r * math.cos(a), z - inset * v)
                         for a in (reach * (2 * j / cols - 1) for j in range(cols + 1))])
        return grid
    b.loft([o + n[::-1] for o, n in zip(shell(0), shell(.05))], lambda i, j: "red_dark" if j < cols else "seat")
    # engine block with cooling fins, a cap and twin flared exhausts
    b.hull([(.5, .17, .2, .42), (.55, .21, .18, .46), (.78, .21, .18, .46), (.84, .16, .2, .42)],
           "metal_dark", 8, 4)
    b.lathe([(.11, .42), (.14, .49), (.14, .52), (.11, .54), (.14, .56), (.14, .59), (.1, .61), (.1, .65), (.05, .68)],
            lambda i, j: "metal" if i < 6 else "yellow", 8, Matrix.Translation((0, .67, 0)))
    for s in (1, -1):
        b.tube([(s * .15, .7, .3, .045), (s * .25, .86, .3, .05), (s * .27, .94, .42, .055), (s * .28, 1.0, .58, .075)],
               lambda i, j: "metal" if i < 3 else "ink", 6, 1)
    # bumpers, axles, steering column
    b.tube([(-.42, -.82, .2, .035), (-.3, -.97, .2, .04), (0, -1.02, .2, .04), (.3, -.97, .2, .04),
            (.42, -.82, .2, .035)], "yellow", 6, 1)
    b.tube([(-.36, .78, .2, .035), (-.2, .87, .2, .04), (.2, .87, .2, .04), (.36, .78, .2, .035)], "yellow", 6, 1)
    b.tube([(-.5, -.58, .22, .035), (.5, -.58, .22, .035)], "metal", 6, 1)
    b.tube([(-.5, .55, .27, .045), (.5, .55, .27, .045)], "metal", 6, 1)
    b.tube([(0, -.4, .44, .03), (0, -.265, .58, .03)], "metal", 6, 1)
    trim_kart(b)
    b.build("body", root, material)

    wheels(c, root, material, (.53, -.58, .22, .2), (.56, .55, .27, .28))
    steering_wheel(c, root, material, (0, .16, .29))
    return root


def build_car():
    root = new_root("car")
    c = Canvas("dc_car", 64)
    material = c.material()
    b = Solid(c)
    b.hull([(-1.0, .36, .12, .23), (1.0, .36, .12, .23)], "metal_dark", 8, 6)
    # rounded bonnet with a cream stripe, doors, boot
    b.hull([(-1.14, .28, .18, .34), (-1.07, .39, .14, .43), (-.65, .44, .13, .52), (-.4, .44, .13, .56), (-.35, .41, .15, .54)],
           lambda i, j: "cream" if j in (2, 3) else "sky", 14, 3.2, smooth=2)
    for s in (1, -1):
        b.hull([(-.5, .06, .15, .53), (.05, .07, .13, .5), (.55, .06, .15, .5)], "sky", 6, 4, x=s * .385)
    b.hull([(.44, .41, .15, .5), (.5, .44, .13, .53), (.9, .42, .13, .52), (1.07, .36, .15, .44), (1.13, .27, .19, .36)],
           lambda i, j: "cream" if j in (2, 3) else "sky", 14, 3.2, smooth=2)
    b.ball((0, .13, .24), (.29, .27, .08), "seat", 10, 4)
    b.hull([(.35, .22, .18, .62), (.4, .26, .18, .68), (.48, .24, .18, .66)], "seat", 8, 3.5)
    # windscreen frame, lights, grille, bumpers
    b.tube([(-.4, -.42, .48, .026), (-.34, -.37, .68, .024), (0, -.36, .71, .024), (.34, -.37, .68, .024), (.4, -.42, .48, .026)],
           "metal", 5, 1)
    b.hull([(-1.17, .14, .22, .31), (-1.08, .14, .22, .31)], "ink", 6, 4)
    for s in (1, -1):
        b.ball((s * .27, -1.09, .34), (.095, .07, .095), "glow", 7, 4)
        b.ball((s * .26, 1.09, .34), (.08, .05, .06), "red", 6, 3)
    for y, side in ((-1.12, -1), (1.11, 1)):
        b.tube([(-.43, y - side * .1, .17, .035), (-.3, y + side * .03, .17, .04), (.3, y + side * .03, .17, .04),
                (.43, y - side * .1, .17, .035)], "metal", 6, 1)
    b.tube([(0, -.46, .46, .03), (0, -.305, .58, .03)], "metal", 6, 1)
    trim_car(b)
    b.build("body", root, material)
    wheels(c, root, material, (.47, -.68, .23, .22), (.47, .68, .23, .22))
    steering_wheel(c, root, material, (0, .12, .3))
    return root


def build_truck():
    root = new_root("truck")
    c = Canvas("dc_truck", 64)
    material = c.material()
    b = Solid(c)
    b.hull([(-.95, .24, .56, .68), (.95, .24, .56, .68)], "metal_dark", 6, 4)
    for y, lean in ((-.68, .16), (.68, -.16)):      # axles and springs
        b.tube([(-.58, y, .42, .055), (.58, y, .42, .055)], "metal", 6, 1)
        b.ball((0, y, .42), (.13, .13, .12), "metal_dark", 7, 4)
        for s in (1, -1):
            b.tube([(s * .33, y, .42, .04), (s * .2, y + lean, .64, .04)], "yellow", 6, 1)
    b.hull([(-1.08, .3, .66, .84), (-1.01, .4, .62, .94), (-.62, .43, .61, 1.02), (-.42, .43, .61, 1.05), (-.37, .4, .63, 1.03)],
           lambda i, j: "yellow" if j in (2, 3) else "grape", 14, 3.4, smooth=2)
    b.hull([(-.48, .4, .62, .71), (.5, .4, .62, .71)], "metal_dark", 6, 5)
    for s in (1, -1):
        b.hull([(-.5, .06, .62, 1.02), (.5, .06, .62, 1.0)], "grape", 6, 4, x=s * .38)       # doors
        b.hull([(.46, .055, .61, 1.0), (1.05, .055, .61, .98)], "grape", 6, 4, x=s * .385)   # load bed sides
        b.tube([(s * .44, .58, .72, .05), (s * .44, .58, 1.36, .05), (s * .44, .62, 1.46, .055)],
               lambda i, j: "metal" if i < 2 else "ink", 6, 1, up=(0, 1, 0))                 # exhaust stacks
        b.ball((s * .27, -1.04, .77), (.095, .07, .095), "glow", 7, 4)
        b.ball((s * .27, 1.08, .8), (.07, .05, .07), "red", 6, 3)
    b.hull([(.41, .41, .62, 1.1), (.49, .41, .62, 1.12)], "grape", 8, 5)                     # cab back
    b.hull([(.46, .4, .62, .73), (1.04, .4, .62, .73)], "metal_dark", 6, 5)
    b.hull([(.99, .42, .61, .97), (1.08, .4, .63, .95)], "grape", 8, 5)                      # tailgate
    b.ball((0, .13, .71), (.29, .27, .08), "seat", 10, 4)
    b.hull([(-1.12, .18, .76, .82), (-1.0, .18, .76, .82)], "ink", 6, 4)
    b.tube([(-.46, -.98, .68, .05), (-.3, -1.09, .68, .055), (.3, -1.09, .68, .055), (.46, -.98, .68, .05)], "metal", 6, 1)
    b.tube([(0, -.46, .95, .03), (0, -.305, 1.06, .03)], "metal", 6, 1)
    trim_truck(b)
    b.build("body", root, material)
    wheels(c, root, material, (.62, -.68, .42, .34), (.62, .68, .42, .34), knobbly=.1)
    steering_wheel(c, root, material, (0, .12, .78))
    return root


def sport_steering(canvas, root, material, seat):
    # Solid dished sport wheel, same grip radius and seat-relative pivot as the standard wheel.
    sw = Solid(canvas)
    tilt = Matrix.Rotation(math.radians(48), 4, "X")
    sw.lathe([(.035,-.025),(.13,-.020),(.169,-.025),(.177,0),(.169,.025),(.132,.030),(.115,.009),(.041,.009),(.041,.032)],
             lambda i,j: "yellow" if i == 7 else "ink" if i in (1,2,3,4,5) else "metal_dark",10,tilt)
    sw.build("steering_wheel",root,material,Vector(seat)+Vector((0,-.42,.3)))
    marker("seat",root,seat)


def build_roadster():
    # Short open drift special: mint wedge nose, wide fenders, rear wing.
    root = new_root("roadster")
    c = Canvas("dc_roadster", 64)
    material = c.material()
    b = Solid(c)
    b.hull([(-1.02,.31,.11,.22),(.93,.34,.11,.23)], "metal_dark",8,5)
    b.hull([(-1.20,.30,.15,.25),(-1.08,.43,.13,.36),(-.65,.47,.13,.46),(-.38,.38,.15,.49)],
           lambda i,j: "cream" if j in (2, 3) else "teal", 14, 3.2, smooth=2)
    for side in (1,-1):
        b.hull([(-.86,.15,.16,.41),(-.68,.20,.13,.53),(-.45,.16,.18,.43)],"teal_dark",8,3,x=side*.41)
        b.hull([(-.44,.07,.14,.42),(.36,.07,.14,.42),(.67,.15,.17,.46),(.91,.14,.18,.40)],"teal",8,3,x=side*.42)
        b.ball((side*.29,-1.09,.29),(.105,.065,.065),"glow",7,3)
        b.ball((side*.30,.99,.37),(.10,.04,.06),"red",6,3)
        b.tube([(side*.27,.66,.49,.024),(side*.27,.72,.75,.025)],"metal_dark",5,1)
    b.hull([(.42,.36,.15,.47),(.75,.44,.12,.50),(.99,.37,.16,.45)],"teal_dark",8,4)
    b.hull([(.61,.48,.73,.79),(.88,.48,.72,.78)],"teal",6,5)
    b.ball((0,.13,.24),(.28,.28,.075),"seat",10,4)
    b.hull([(.32,.24,.19,.62),(.47,.23,.19,.66)],"seat",8,3.5)
    b.tube([(-.31,-.40,.34,.026),(-.28,-.34,.63,.022),(.28,-.34,.63,.022),(.31,-.40,.34,.026)],"metal",5,1)
    b.tube([(0,-.44,.39,.03),(0,-.30,.57,.03)],"metal",6,1)
    b.hull([(-1.19,.22,.14,.22),(-1.07,.32,.14,.22)],"ink",6,4)
    trim_roadster(b)
    b.build("body",root,material)
    wheels(c,root,material,(.55,-.69,.245,.24),(.57,.67,.26,.29))
    sport_steering(c,root,material,(0,.12,.29))
    return root


def build_rally():
    # Sunburst rally buggy: taller nose, exposed suspension, open roll hoop.
    root = new_root("rally")
    c = Canvas("dc_rally",64)
    material = c.material()
    b=Solid(c)
    b.hull([(-1.04,.33,.23,.39),(1.01,.35,.23,.4)],"metal_dark",8,5)
    b.hull([(-1.17,.30,.33,.49),(-1.06,.40,.3,.63),(-.52,.43,.30,.72),(-.36,.39,.32,.68)],
           lambda i,j:"cream" if j in (2, 3) else "yellow", 14, 3.1, smooth=2)
    for side in (1,-1):
        b.hull([(-.84,.14,.33,.58),(-.64,.20,.29,.66),(-.43,.15,.33,.60)],"red_dark",8,3,x=side*.42)
        b.hull([(-.48,.075,.29,.60),(.39,.075,.29,.60),(.64,.18,.29,.64),(.96,.14,.32,.58)],"yellow",8,3,x=side*.39)
        for y in (-.65,.66):
            b.tube([(side*.22,y,.49,.035),(side*.58,y,.34,.04)],"metal",5,1)
        b.ball((side*.23,-1.11,.55),(.10,.06,.10),"glow",7,4)
        b.ball((side*.3,.97,.48),(.08,.05,.06),"red",6,3)
        b.tube([(side*.4,.4,.48,.035),(side*.39,.47,.84,.035),(side*.32,.43,.99,.035)],"metal_dark",6,1)
    b.tube([(-.32,.43,.99,.035),(.32,.43,.99,.035)],"metal_dark",6,1)
    b.hull([(.42,.34,.31,.60),(.8,.40,.28,.64),(1.0,.34,.30,.58)],"yellow",8,4)
    b.hull([(.54,.17,.62,.73),(.82,.19,.58,.71)],"metal_dark",8,4)
    b.ball((0,.15,.42),(.27,.27,.08),"seat",10,4)
    b.hull([(.34,.24,.37,.75),(.46,.22,.37,.73)],"seat",8,3)
    b.tube([(-.40,-1.08,.32,.04),(-.29,-1.19,.32,.043),(.29,-1.19,.32,.043),(.40,-1.08,.32,.04)],"metal",6,1)
    b.tube([(0,-.46,.52,.03),(0,-.30,.72,.03)],"metal",6,1)
    trim_rally(b)
    b.build("body",root,material)
    wheels(c,root,material,(.55,-.65,.33,.28),(.57,.67,.34,.30),knobbly=.08)
    sport_steering(c,root,material,(0,.12,.44))
    return root


def build_vortex():
    # Original open-cockpit prototype: midnight body, gold aero edges and a split rear wing.
    root = new_root("vortex")
    c = Canvas("dc_vortex",64)
    material = c.material()
    b = Solid(c)
    # Low carbon floor, tapered nose and a flared midsection.
    b.hull([(-1.23,.18,.10,.20),(-.74,.34,.10,.24),(-.30,.46,.10,.26),(.48,.46,.10,.25),(.94,.35,.10,.23),(1.13,.24,.12,.21)],"ink",8,5)
    b.hull([(-1.27,.14,.15,.26),(-1.15,.20,.14,.31),(-.80,.26,.14,.39),(-.39,.36,.14,.52),(-.30,.33,.17,.49)],
           lambda i,j:"yellow" if j in (2, 3) else "iron", 14, 3.3, smooth=2)
    # Wide front aero blade, angled end plates and compact side pods.
    b.hull([(-1.28,.57,.13,.22),(-1.05,.51,.12,.23),(-.99,.30,.14,.23)],"iron",8,6)
    for side in (1,-1):
        b.hull([(-1.29,.065,.16,.33),(-1.04,.065,.15,.29)],"yellow",6,4,x=side*.5)
        b.hull([(-.42,.10,.18,.30),(-.20,.19,.13,.45),(.09,.20,.13,.47),(.47,.18,.13,.46),(.83,.13,.15,.34)],
               lambda i,j:"yellow" if j in (1,2) else "iron",8,4,x=side*.36)
        # Side intake and suspension wishbones.
        b.hull([(-.28,.075,.24,.37),(-.08,.095,.23,.40),(.09,.065,.25,.36)],"ink",6,4,x=side*.45)
        for y,r in ((-.76,.245),(.78,.28)):
            b.tube([(side*.22,y-.12,.23,.027),(side*.59,y,r,.028)],"metal_dark",5,1)
            b.tube([(side*.23,y+.12,.32,.026),(side*.59,y,r,.027)],"metal",5,1)
        b.tube([(side*.26,.65,.43,.032),(side*.26,.72,.78,.032)],"iron",6,1)
        b.hull([(.62,.045,.70,.91),(.96,.045,.70,.89)],"yellow",6,5,x=side*.49)
        b.ball((side*.24,1.05,.30),(.085,.06,.05),"red",6,3)
    # Low cockpit and rear engine cover, with a sculpted air scoop behind the driver.
    b.ball((0,.12,.225),(.28,.27,.075),"seat",10,4)
    b.hull([(.32,.24,.17,.62),(.47,.25,.17,.63)],"seat",8,4)
    b.hull([(.39,.32,.15,.46),(.59,.34,.15,.61),(.89,.30,.15,.48),(1.12,.21,.15,.32)],
           lambda i,j:"yellow" if j in (2, 3) else "iron", 14, 3.4, smooth=2)
    b.hull([(.46,.12,.49,.70),(.59,.13,.51,.75),(.75,.10,.48,.63)],"ink",6,4)
    # Rear wing sits above the engine cover; two stacked planes and coloured end plates.
    b.hull([(.62,.52,.72,.79),(.88,.52,.74,.82),(.94,.49,.76,.83)],"iron",8,5)
    b.hull([(.72,.48,.81,.865),(.94,.48,.82,.89)],"yellow",6,5)
    b.hull([(.90,.31,.11,.24),(1.16,.25,.13,.27)],"ink",8,4)
    b.tube([(0,-.45,.36,.033),(0,-.30,.54,.033)],"metal_dark",6,1)
    trim_vortex(b)
    b.build("body",root,material)
    wheels(c,root,material,(.62,-.76,.245,.22),(.65,.78,.28,.33),knobbly=.015)
    sport_steering(c,root,material,(0,.12,.26))
    return root


# ---------------------------------------------------------------- props

def box(b, x, y, z, w, d, h, color):
    """Plain block: centre x, y, bottom z, then width, depth, height."""
    b.hull([(y - d / 2, w / 2, z, z + h), (y + d / 2, w / 2, z, z + h)], color, 4, 99, x)


def slab(b, outline, y0, y1, color):
    """Flat (x, z) outline pushed out along Y."""
    b.loft([[(x, y, z) for x, z in outline] for y in (y0, y1)], color)


def leafy(v, seed=0, power=.1):
    """Pushes a ball about so it looks like clumps of leaves."""
    return v * (1 + power * math.sin(v.x * 6.3 + v.z * 4.1 + seed) * math.cos(v.y * 5.7 - v.z * 3.3 + seed * 2) + power * .5 * math.sin(v.x * 13 + v.y * 11 + seed))


def pine(b):
    b.lathe([(.36, 0), (.24, .18), (.2, 1.3)], lambda i, j: "bark" if j % 3 else "brown", 8)
    for k in range(3):                                                    # roots
        a = k * 2.1 + .4
        b.tube([(.12 * math.cos(a), .12 * math.sin(a), .2, .1), (.5 * math.cos(a), .5 * math.sin(a), -.02, .05)], "bark", 5, 1)
    layers = ((1.5, .85, .42, 1.95, "pine_dark"), (1.27, 1.6, .36, 2.75, "pine"), (1.02, 2.4, .27, 3.5, "pine_dark"), (.76, 3.15, .16, 4.2, "pine"), (.48, 3.85, .02, 4.95, "pine"))
    for k, (r0, z0, r1, z1, color) in enumerate(layers):                  # boughs: a jagged skirt that droops at the tips
        n = 12
        ring = lambda r, z, jag, drop: [(q * math.cos(a), q * math.sin(a), z - drop * (j % 2 == 0)) for j in range(n)
                                         for a, q in ((math.tau * (j + k * .5) / n, r * (1 + jag * (1 if j % 2 == 0 else -1) + .04 * math.sin(j * 2.3 + k))),)]
        b.loft([ring(r0 * .5, z0 + .16, 0, 0), ring(r0, z0 + .1, .13, .13), ring(r0 * .62 + r1 * .3, z0 + (z1 - z0) * .42, .05, .03), ring(r1, z1, 0, 0)],
               lambda i, j, c=color: "pine_dark" if i == 0 else c)


def round_tree(b):
    b.tube([(0, 0, -.02, .34), (.03, 0, .25, .24), (.07, 0, .95, .2), (0, .04, 1.9, .17)], lambda i, j: "bark" if j % 3 else "brown", 8, 1)
    for k in range(4):
        a = k * 1.6 + .5
        b.tube([(.12 * math.cos(a), .12 * math.sin(a), .22, .11), (.52 * math.cos(a), .52 * math.sin(a), -.03, .05)], "bark", 5, 1)
    b.tube([(.04, 0, 1.2, .1), (.5, -.1, 1.75, .08), (.8, -.2, 2.1, .06)], "bark", 6, 1)
    b.tube([(.04, 0, 1.35, .09), (-.4, .15, 1.85, .07), (-.7, .3, 2.2, .05)], "bark", 6, 1)
    for k, (x, y, z, r, color) in enumerate(((0, 0, 2.75, 1.12, "leaf"), (.85, -.2, 2.35, .74, "leaf_dark"), (-.78, .32, 2.45, .78, "leaf_dark"), (.35, .75, 2.55, .72, "leaf"),
                                             (-.3, -.75, 2.5, .72, "leaf"), (.05, -.1, 3.3, .72, "leaf"))):
        b.ball((x, y, z), (r, r * .96, r * .84), color, 8, 4, lambda v, k=k: leafy(v, k * 1.7))
    for x, y, z in ((1.0, -.75, 2.6), (-.55, -1.3, 2.75), (.3, -1.25, 2.2)): b.ball((x, y, z), (.085, .085, .085), "red", 6, 3)     # a few apples


def bush(b):
    for k, (x, y, z, r, color) in enumerate(((0, 0, .45, .6, "leaf"), (.55, -.08, .3, .45, "leaf_dark"), (-.55, .08, .33, .47, "leaf_dark"), (.2, .3, .38, .45, "leaf"), (-.2, -.3, .32, .42, "leaf"), (.25, -.3, .55, .3, "leaf"))[:5]):
        b.ball((x, y, z), (r, r * .92, r * .86), color, 7, 4, lambda v, k=k: leafy(v, k * 2.1, .13))
    for x, y, z, c in ((.1, -.68, .5, "pink"), (-.42, -.58, .42, "white"), (.52, -.48, .47, "pink"), (-.05, -.4, .9, "white"), (-.62, -.1, .74, "pink"), (.4, .2, .8, "white")):
        b.ball((x, y, z), (.065, .065, .055), c, 6, 3)


def rock(b):
    def chipped(v, seed=0):
        q = v * (1 + .13 * math.sin(v.x * 5.1 + v.z * 3.3 + seed) + .1 * math.sin(v.y * 6.7 + 1.3) + .06 * math.sin(v.x * 11 + v.y * 9 + seed))
        return Vector((max(-.85, min(.88, q.x)), q.y, min(.82, q.z)))      # flat broken faces
    b.ball((0, 0, .38), (.8, .65, .55), lambda i, j: "stone_dark" if (i * 5 + j * 3) % 7 == 0 else "stone", 11, 7, chipped)
    b.ball((.55, -.3, .18), (.38, .34, .28), "stone_dark", 9, 5, lambda v: chipped(v, 2))
    b.ball((-.62, -.28, .1), (.24, .22, .17), "stone", 8, 4, lambda v: chipped(v, 4))
    b.ball((-.12, .02, .8), (.36, .32, .07), "leaf_dark", 9, 3, lambda v: leafy(v, 1, .15))    # moss on top
    b.ball((-.5, .1, .62), (.17, .2, .1), "leaf", 7, 3)
    for k in range(5):                                                    # grass at the foot
        a = -2.4 + k * .42
        x, y = .68 * math.cos(a), .62 * math.sin(a)
        b.tube([(x, y, -.02, .04), (x * 1.12, y * 1.12, .13, .026), (x * 1.3, y * 1.3, .24, .004)], "leaf", 4, 1)


def fence(b):
    for x in (-.8, .8):
        box(b, x, 0, 0, .16, .16, 1.0, "wood")
        b.lathe([(.125, .98), (.125, 1.02), (.02, 1.14)], "wood_light", 4, Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(math.pi / 4, 4, "Z"))
        box(b, x, 0, 0, .2, .2, .07, "stone_dark")
        for z in (.42, .77):
            for dx in (-.03, .03): b.ball((x + dx, -.068, z + dx * .6), (.016, .014, .016), "iron", 6, 3)
    for z, tilt in ((.35, .012), (.7, -.01)):                             # rails with worn, bent edges and a crack
        pts = [-1.2, -.6, 0, .6, 1.2]
        b.loft([[(x, y, z + .07 + dz + tilt * math.sin(x * 3)) for y, dz in ((-.06, -.065), (.02, -.07), (.025, .06), (-.055, .07))] for x in pts], lambda i, j: "wood_light" if j != 2 else "wood")
        for x, w in ((-.35, .25), (.4, .32)): b.hull([(-.066, w, z + .06, z + .067), (-.03, w, z + .06, z + .067)], "wood", 4, 99, x)
    b.tube([(-.85, -.06, .12, .03), (0, -.075, .4, .032), (.85, -.06, .68, .03)], "wood", 5, 1, .6, (0, 1, 0))      # a brace


def cone(b):
    b.loft([[(x, y, z) for x, y in superellipse(w, w, 6, 12)] for z, w in ((0, .28), (.05, .28), (.075, .25))], "ink")
    rows = [(.215, .06), (.205, .09), (.18, .2), (.177, .2), (.135, .36), (.132, .36), (.118, .43), (.116, .43), (.09, .54), (.088, .54), (.055, .69), (.045, .71), (.03, .7), (.026, .62)]
    b.lathe(rows, lambda i, j: "cream" if i in (3, 4, 7) else "ink" if i > 10 else "red" if i < 1 else "cone", 16)
    for x in (-.2, .2):
        for y in (-.2, .2): b.lathe([(.035, .07), (.035, .085), (.02, .09)], "tyre", 7, Matrix.Translation((x, y, 0)))


def lamp_post(b):
    b.lathe([(.26, 0), (.26, .06), (.2, .1), (.19, .26), (.14, .32), (.1, .36), (.075, .5), (.065, 2.7)], "iron", 10)
    for z in (.95, 1.7, 2.45): b.lathe([(.06, z - .05), (.1, z - .025), (.1, z + .025), (.06, z + .05)], "metal_dark", 10)
    b.tube([(-.42, 0, 2.52, .025), (.42, 0, 2.52, .025)], "iron", 7, 1)     # crossbar with curls
    for s in (1, -1):
        b.ball((s * .43, 0, 2.52), (.045, .045, .045), "yellow", 8, 4)
        b.tube([(s * .06, 0, 2.2, .018), (s * .22, 0, 2.28, .018), (s * .3, 0, 2.42, .018), (s * .27, 0, 2.52, .018)], "iron", 6, 2)
    b.lathe([(.07, 2.68), (.12, 2.84), (.25, 2.97), (.29, 3.0), (.29, 3.05), (.2, 3.06)], lambda i, j: "metal_dark" if i == 3 else "iron", 8)
    b.lathe([(.19, 3.03), (.235, 3.45)], "glow", 8)
    b.lathe([(.05, 3.05), (.07, 3.15), (.05, 3.35)], "white", 7)
    for k in range(8):                                                     # bars round the glass
        a = math.tau * k / 8
        b.tube([(.2 * math.cos(a), .2 * math.sin(a), 3.03, .018), (.245 * math.cos(a), .245 * math.sin(a), 3.46, .018)], "iron", 4, 1, 1, (.3, .2, 1) if k % 2 else (1, .1, 0))
    b.lathe([(.25, 3.43), (.36, 3.44), (.35, 3.49), (.2, 3.6), (.1, 3.68), (.06, 3.78)], "iron", 8)
    b.ball((0, 0, 3.82), (.05, .05, .07), "yellow", 8, 4)


def house(b):
    box(b, 0, 0, 0, 5, 4, 2.7, "cream")
    box(b, 0, 0, 0, 5.2, 4.2, .35, "stone")
    for k in range(15):                                                    # stones in the plinth, timber in the walls
        if k % 2: box(b, -2.45 + k * .35, -2.08, .04, .31, .12, .25 - .05 * (k % 3), "stone_dark")
    for x in (-2.45, 2.45):
        for y in (-1.95, 1.95): box(b, x, y, .3, .2, .2, 2.4, "wood")
    for y in (-2.0, 2.0): box(b, 0, y, 2.5, 5.05, .12, .18, "wood")
    for x in (-2.5, 2.5):
        box(b, x, 0, 1.45, .1, 4, .14, "wood")
        for y in (-.9, .9):                                                # side windows
            box(b, x, y, .95, .16, .95, .95, "wood")
            box(b, x, y, 1.03, .2, .78, .78, "glow")
            box(b, x, y, 1.38, .23, .8, .07, "wood"); box(b, x, y, 1.03, .23, .07, .8, "wood")
    slab(b, [(-3.0, 2.45), (3.0, 2.45), (3.0, 2.65), (.1, 4.9), (-.1, 4.9), (-3.0, 2.65)], -2.4, 2.4, "red_dark")
    for s in (1, -1):                                                      # rows of roof tiles
        for k in range(8):
            t = k / 8
            x, z = s * (3.06 - 2.95 * t), 2.6 + 2.26 * t
            x2, z2 = s * (3.06 - 2.95 * (t + .15)), 2.6 + 2.26 * (t + .15)
            b.loft([[(x, y, z + .02), (x, y, z + .15), (x2, y, z2 + .07), (x2, y, z2 - .02)] for y in (-2.47 - .03 * (k % 2), 2.47 + .03 * (k % 2))], "red" if k % 2 else "red_dark")
    slab(b, [(-.24, 4.78), (.24, 4.78), (.12, 5.02), (-.12, 5.02)], -2.55, 2.55, "red")                                      # ridge
    slab(b, [(-2.3, 2.6), (2.3, 2.6), (0, 4.5)], -2.43, 2.43, "wood_light")
    for y in (-2.5, 2.5):                                                  # barge boards and planks in the gable
        for s in (1, -1): b.tube([(s * 3.02, y, 2.62, .1), (0, y, 4.88, .1)], "cream", 4, 1, 1, (0, 1, 0))
        for x in (-1.2, -.6, .6, 1.2): b.tube([(x, y + (.06 if y < 0 else -.06), 2.6, .025), (x, y + (.06 if y < 0 else -.06), 4.45 - abs(x) * .83, .025)], "wood", 4, 1, 1, (1, 0, 0))
    box(b, 1.5, .7, 3.2, .6, .6, 1.9, "stone_dark")                       # chimney with bricks, a cap and a pot
    for k in range(5): box(b, 1.5, .7, 3.95 + k * .21, .64, .64, .07, "stone")
    box(b, 1.5, .7, 5.05, .78, .78, .12, "stone")
    b.lathe([(.16, 5.1), (.13, 5.4), (.17, 5.44), (.17, 5.5), (.11, 5.5)], "cone", 9, Matrix.Translation((1.5, .7, 0)))
    box(b, 0, -2.03, .3, 1.2, .2, 1.92, "wood_light")                     # door: frame, panels, letterbox, step, little roof
    box(b, 0, -2.0, .3, 1.0, .3, 1.75, "wood")
    for x in (-.22, .22):
        for z, h in ((.45, .6), (1.18, .65)): box(b, x, -2.15, z, .32, .06, h, "bark")
    b.ball((.38, -2.18, 1.1), (.06, .06, .06), "yellow", 8, 4)
    box(b, 0, -2.16, 1.08, .26, .06, .07, "yellow")
    box(b, 0, -2.35, 0, 1.5, .6, .16, "stone"); box(b, 0, -2.25, .1, 1.25, .4, .16, "stone_dark")
    slab(b, [(-.85, 2.18), (.85, 2.18), (0, 2.62)], -2.65, -2.0, "red_dark")
    for x in (-.68, .68): b.tube([(x, -2.02, 1.75, .04), (x, -2.55, 2.2, .04)], "wood", 5, 1)
    for x in (-1.6, 1.6):
        box(b, x, -2.0, 1.0, 1.05, .2, 1.05, "wood")
        box(b, x, -2.0, 1.1, .85, .26, .85, "glow")
        box(b, x, -2.0, 1.48, .85, .3, .08, "wood")
        box(b, x, -2.0, 1.1, .075, .3, .85, "wood")
        for s in (1, -1):                                                  # shutters with slats
            box(b, x + s * .68, -2.04, 1.02, .28, .1, 1.0, "teal")
            for k in range(5): box(b, x + s * .68, -2.09, 1.1 + k * .18, .2, .05, .06, "teal_dark")
        box(b, x, -2.18, .78, 1.15, .32, .2, "wood_light")                # flower boxes
        for k in range(6):
            fx = x - .48 + k * .19
            b.ball((fx, -2.2 - .05 * (k % 2), 1.03), (.12, .12, .1), "leaf", 6, 3)
            b.ball((fx, -2.27 - .05 * (k % 2), 1.1), (.065, .065, .06), ("red", "yellow", "pink")[k % 3], 6, 3)
    b.lathe([(.44, -.07), (.44, .05), (.36, .08)], "wood", 14, Matrix.Translation((0, -2.45, 3.4)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
    b.ball((0, -2.45, 3.4), (.36, .1, .36), "glow", 12, 4)
    for r in ((.74, .05), (.05, .74)): b.hull([(-2.6, r[0] / 2, 3.4 - r[1] / 2, 3.4 + r[1] / 2), (-2.4, r[0] / 2, 3.4 - r[1] / 2, 3.4 + r[1] / 2)], "wood", 4, 99)


def gravestone(b):
    arch = [(-.36, 0), (.36, 0), (.36, .7), (.33, .84), (.26, .95), (.14, 1.05), (0, 1.08), (-.14, 1.05), (-.26, .95), (-.33, .84), (-.36, .7)]
    slab(b, arch, -.1, .1, "stone")
    slab(b, [(x * .84, .1 + z * .87) for x, z in arch], -.118, 0, "stone_dark")          # sunken panel with a raised rim
    slab(b, [(x * .78, .14 + z * .82) for x, z in arch], -.126, 0, "stone")
    box(b, 0, 0, 0, .95, .42, .15, "stone_dark")
    box(b, 0, 0, .12, .85, .34, .08, "stone")
    box(b, 0, -.11, .5, .07, .06, .4, "ink")
    box(b, 0, -.11, .7, .26, .056, .07, "ink")
    for k, w in enumerate((.36, .28, .33)): box(b, 0, -.115, .43 - k * .065, w, .045, .022, "ink")          # worn lettering
    b.tube([(.35, -.105, .8, .012), (.27, -.125, .72, .013), (.3, -.13, .62, .012), (.22, -.13, .54, .008)], "ink", 4, 1)    # crack
    for x, y, z, r in ((.24, -.2, .1, .22), (-.3, -.18, .08, .16), (.42, .1, .06, .13)): b.ball((x, y, z), (r, r * .75, r * .6), "leaf_dark", 8, 4, lambda v: leafy(v, 1, .14))
    b.ball((-.2, .0, .97), (.17, .12, .05), "leaf_dark", 8, 3, lambda v: leafy(v, 3, .2))
    b.tube([(-.05, -.24, .15, .012), (-.06, -.25, .32, .01)], "leaf_dark", 4, 1)                              # somebody left a flower
    for k in range(5):
        a = math.tau * k / 5
        b.ball((-.06 + .035 * math.cos(a), -.255, .34 + .035 * math.sin(a)), (.024, .016, .024), "white", 5, 3)
    b.ball((-.06, -.268, .34), (.018, .014, .018), "yellow", 5, 3)


def pumpkin(b):
    def ribbed(v):
        a = math.atan2(v.y, v.x)
        k = (1 - .13 * abs(math.cos(a * 5)) ** 6) * (1 - .22 * max(0, v.z) ** 6)
        return Vector((v.x * k, v.y * k, v.z * (1 - .25 * math.exp(-((v.x ** 2 + v.y ** 2) / .06)))))
    b.ball((0, 0, .32), (.45, .45, .35), "cone", 30, 8, ribbed)
    b.tube([(0, 0, .5, .1), (0, 0, .57, .065), (.02, 0, .69, .05), (.09, .02, .79, .05), (.13, .03, .8, .042)], lambda i, j: "leaf_dark" if j % 2 else "leaf", 7, 2)
    b.tube([(.02, .02, .58, .016), (.2, .12, .66, .014), (.3, .05, .58, .013), (.36, .15, .52, .012), (.44, .1, .5, .006)], "leaf", 5, 3)         # a curly vine and a leaf
    b.loft([[(x, y, z + dz) for x, y, z in ((.03, .06, .6), (-.08, .2, .66), (-.02, .32, .6), (.1, .36, .53), (.14, .24, .6), (.16, .1, .63))] for dz in (-.012, .012)], "leaf_dark")
    for s in (1, -1):                                                      # carved face: dark cut, candle glow inside
        slab(b, [(s * .07, .35), (s * .25, .37), (s * .17, .53)], -.475, -.2, "ink")
        slab(b, [(s * .1, .37), (s * .215, .383), (s * .165, .475)], -.482, -.2, "glow")
    slab(b, [(-.03, .3), (.03, .3), (0, .355)], -.475, -.2, "ink")
    mouth = [(-.26, .29), (-.17, .22), (-.13, .245), (-.09, .2), (0, .215), (.05, .205), (.09, .24), (.13, .215), (.26, .29), (.17, .13), (.08, .1), (.05, .135), (-.02, .125), (-.06, .095), (-.17, .13)]
    slab(b, mouth, -.475, -.2, "ink")
    slab(b, [(x * .8, .17 + (z - .17) * .62) for x, z in mouth], -.482, -.2, "glow")


def boost_pad(b):
    b.hull([(-1.5, 1.2, 0, .05), (-1.42, 1.3, 0, .07), (1.42, 1.3, 0, .07), (1.5, 1.2, 0, .05)], "seat", 4, 99)
    for s in (1, -1):                                                      # metal rails, bolts and lights down the sides
        b.hull([(-1.44, .06, .04, .1), (1.44, .06, .04, .1)], "metal", 6, 5, s * 1.2)
        for k in range(6): b.ball((s * 1.2, -1.25 + k * .5, .1), (.035, .035, .02), "glow" if k % 2 else "metal_dark", 7, 3)
    for y in (-1.4, 1.4): b.hull([(y - .05, 1.14, .04, .085), (y + .05, 1.14, .04, .085)], "metal_dark", 4, 99)
    for y in (-1.0, -.1, .8):      # arrows point forwards, -Y
        for grow, z, color in ((.07, .078, "ink"), (0, .1, "yellow"), (-.1, .108, "glow")):
            tip = [(0, y - .3 - grow), (.95 + grow, y + .22 - grow * .4), (.95 + grow, y + .56 + grow), (0, y + .04 + grow), (-.95 - grow, y + .56 + grow), (-.95 - grow, y + .22 - grow * .4)]
            b.loft([[(x, yy, h) for x, yy in tip] for h in (.03, z)], color)


PROPS = (pine, round_tree, bush, rock, fence, cone, lamp_post, house, gravestone, pumpkin, boost_pad)


def build_prop(make, canvas, material):
    root = new_root(make.__name__)
    b = Solid(canvas)
    make(b)
    b.build("mesh", root, material)
    return root


# ---------------------------------------------------------------- scene and previews

def studio():
    """A separate scene, so whatever else is open in Blender is left alone."""
    scene = bpy.data.scenes.get("DriftCritters") or bpy.data.scenes.new("DriftCritters")
    for o in list(scene.collection.objects):    # its own sun, ground and camera, rebuilt below
        bpy.data.objects.remove(o)
    sun = bpy.data.objects.new("dc_sun", bpy.data.lights.new("dc_sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.data.color = 2.2, .25, (1, .96, .9)
    sun.rotation_euler = (math.radians(45), math.radians(-15), math.radians(-30))
    world = bpy.data.worlds.get("dc_sky") or bpy.data.worlds.new("dc_sky")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (.58, .74, .84, 1)
    bg.inputs["Strength"].default_value = .75
    scene.world = world
    mesh = bpy.data.meshes.new("dc_ground")
    mesh.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
    grass = bpy.data.materials.get("dc_grass") or bpy.data.materials.new("dc_grass")
    grass.use_nodes = True
    bsdf = next(n for n in grass.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (.33, .46, .25, 1)
    bsdf.inputs["Roughness"].default_value = 1
    bsdf.inputs["Specular IOR Level"].default_value = 0
    mesh.materials.append(grass)
    cam = bpy.data.objects.new("dc_camera", bpy.data.cameras.new("dc_camera"))
    cam.data.lens = 50
    for o in (sun, bpy.data.objects.new("dc_ground", mesh), cam):
        scene.collection.objects.link(o)
    scene.camera = cam
    scene.view_settings.view_transform = "Standard"
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = 320, 180, 100
    r.filter_size = .01    # no anti-aliasing: hard pixel edges, like the game
    if bpy.context.window:    # none when run headless with blender -b
        bpy.context.window.scene = scene
    return scene


def pixel_render(name, eye, target, scale=4):
    """Render at 320x180 and upscale with nearest neighbour to 1280x720."""
    cam = SCENE.camera
    cam.location = eye
    cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    os.makedirs(PREVIEWS, exist_ok=True)
    path = os.path.join(PREVIEWS, name + ".png")
    SCENE.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=SCENE.name)
    small = bpy.data.images.load(path, check_existing=False)
    w, h = small.size
    px = np.empty(w * h * 4, dtype=np.float32)
    small.pixels.foreach_get(px)
    bpy.data.images.remove(small)
    big = bpy.data.images.new("dc_preview", w * scale, h * scale)
    big.pixels.foreach_set(px.reshape(h, w, 4).repeat(scale, 0).repeat(scale, 1).ravel())
    big.filepath_raw, big.file_format = path, "PNG"
    big.save()
    bpy.data.images.remove(big)
    print(f"{path}: {w}x{h} -> {w * scale}x{h * scale}")


DRIVERS = {"cat": build_cat, "dog": build_dog, "frog": build_chad, "skeleton": build_skeleton,
           "elf": build_rivet, "toucan": build_skate, "sloth": build_sloth, "otter": build_zwip, "starsky": build_starsky, "merlor": build_merlor}
DRIVER_BUDGET = (3000, 10500)
VEHICLES = {"kart": build_kart, "car": build_car, "truck": build_truck, "roadster": build_roadster, "rally": build_rally, "vortex": build_vortex}

SCENE = studio()
ONLY = set(os.environ.get("DRIFT_MODEL_EXPORT", "").split(",")) - {""}
for name in [*DRIVERS, *VEHICLES, *(p.__name__ for p in PROPS), "faces", "line_up"]:
    clear(name)    # all of them first: a run that failed halfway leaves names taken

# export each model at the origin before building the next (see the renaming in export()), then park it
for i, (name, make) in enumerate(VEHICLES.items()):
    if ONLY and name not in ONLY: continue
    root = make()
    export(root, "vehicles", (3000, 14000))
    root.location = (i * 2.4, 0, 0)
for i, (name, make) in enumerate(DRIVERS.items()):
    if ONLY and name not in ONLY: continue
    root = make()
    export(root, "drivers", (3000, 18000) if name == "merlor" else DRIVER_BUDGET)
    root.location = (i * 1.0 - .3, 8, 0)
props = Canvas("dc_props", 64)
prop_material = props.material()
for i, make in enumerate(PROPS):
    if ONLY and make.__name__ not in ONLY: continue
    root = build_prop(make, props, prop_material)
    export(root, "props", (100, 4500))
    root.location = (i % 6 * 4 + (3 if i > 5 else 0), 45 + i // 6 * -6, 0)

if ONLY:
    raise SystemExit(0)

# display only: a driver in every vehicle
line_up = new_root("line_up")
for vehicle, driver in (("kart", "frog"), ("car", "dog"), ("truck", "skeleton")):
    o = bpy.data.objects.new(f"{driver}_in_{vehicle}", bpy.data.objects[f"{driver}_body"].data)
    o.location = bpy.data.objects[vehicle].location + bpy.data.objects[f"{vehicle}_seat"].location
    line_up.users_collection[0].objects.link(o)
o = bpy.data.objects.new("cat_in_kart", bpy.data.objects["cat_body"].data)
o.location = Vector((-4, 0, 0)) + bpy.data.objects["kart_seat"].location
line_up.users_collection[0].objects.link(o)
for part in [p for p in bpy.data.objects["kart"].children if p.type == "MESH"]:
    o = bpy.data.objects.new(f"shown_{part.name}", part.data)
    o.location = Vector((-4, 0, 0)) + part.location
    line_up.users_collection[0].objects.link(o)
pixel_render("drivers", (1.2, 2.2, 1.1), (1.2, 8, .5))
pixel_render("drivers_2", (5.2, 2.2, 1.1), (5.2, 8, .5))
pixel_render("vehicles", (5.2, -9.4, 3.2), (2.4, 0, .6))
pixel_render("vehicles_back", (-1.5, 7.4, 3.6), (2.3, 0, .6))
pixel_render("props", (11, 9, 12), (11, 43, 1.2))
pixel_render("cat_from_behind", (-4, 3.2, 1.7), (-4, 0, .55))
pixel_render("cat_from_behind_left", (-2.2, 2.7, 1.6), (-4, 0, .55))
pixel_render("cat_from_behind_right", (-5.8, 2.7, 1.6), (-4, 0, .55))

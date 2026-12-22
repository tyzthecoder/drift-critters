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

    def hull(self, sections, color, n=10, power=3, x=0):
        """Loft along Y. Each section is (y, half width, z bottom, z top)."""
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
    """Watertight and all one piece: no gaps at hands, feet, shoulders or anywhere else."""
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
    assert len(found) == 1, f"{label}: separate pieces (vertices, position): {found}"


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


def export(root, folder, budget):
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in root.children_recursive if o.type == "MESH"}
    total = sum(tris.values())
    assert budget[0] <= total <= budget[1], f"{root.name}: {total} triangles, wanted {budget}: {tris}"
    path = os.path.join(ROOT, "models", folder, root.name + ".glb")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        o.select_set(o == root or o in root.children_recursive)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, use_active_scene=True, export_yup=True)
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


def cat_texture(look):
    c = Canvas(f"dc_cat_{look}", 128)
    c.rect(0, 64, 128, 64, "fur")
    c.ellipse(32, 88, 11, 7.5, "cream")                       # snout
    for s in (1, -1):
        def bar(mid, x, y, w, h):
            c.rect(mid + x if s > 0 else mid - x - w, y, w, h, "fur_stripe")
        bar(32, 4, 107, 2, 8)                                 # forehead
        bar(32, 0, 105, 1, 10)
        for y in (90, 95):
            bar(32, 22, y, 10, 2)                             # cheeks
        bar(96, 6, 98, 3, 13)                                 # back of the head
        bar(96, 0, 94, 2, 18)
    paint_face(c, 32, 98, look, "fur_shade")
    return c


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


def build_cat():
    root, arm = new_driver("cat", TAIL | {"scarf": SCARF, "ear_L": (.14, 0, .69), "ear_R": (-.14, 0, .69)})
    c = cat_texture("smug")
    b = Solid(c)
    critter_body(b, "teal", "cream", "teal_dark", "fur", "cream", cuff="teal_dark")
    neckwear(b, "red")
    for s in (1, -1):     # ears: outer cone with a pink inside, both rooted in the skull
        b.rig = ear_rig(s, .42, .56)
        head_tube(b, [(s * .16, 0, .36, .135), (s * .215, 0, .5, .085), (s * .25, 0, .61, .018)], "fur", 5, 1, .55)
        head_tube(b, [(s * .17, -.045, .4, .085), (s * .213, -.037, .5, .052), (s * .238, -.02, .565, .01)], "pink",
                  5, 1, .45)
    tail(b, lambda i, j: "cream" if i >= 8 else "fur_stripe" if i in (2, 5) else "fur")
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.255, .135), (.115, .1, .075), 7, 4)  # short snout
    b.build("body", arm, c.material())
    return root


def build_dog():
    root, arm = new_driver("dog", TAIL | {"ear_L": (.2, 0, .72), "ear_R": (-.2, 0, .72)})
    c = Canvas("dc_dog_sleepy", 128)
    c.rect(0, 64, 128, 64, "tan")
    c.ellipse(43, 100, 9, 9, "brown")                         # patch over one eye
    c.ellipse(104, 108, 12, 9, "brown")                       # and one on the back of the head
    c.ellipse(32, 87, 12, 8.5, "cream")
    paint_face(c, 32, 99, "sleepy", "tan_dark", nose=None)
    c.ellipse(32, 92, 4, 2.6, "ink")                          # big nose
    c.rect(33, 82, 3, 5, "pink")                              # tongue hanging out
    b = Solid(c)
    critter_body(b, "yellow", "cream", "brown", "tan", "cream", cuff="wood_light")
    b.rig = "chest"
    b.lathe([(.08, .37), (.128, .38), (.128, .42), (.08, .43)], "red_dark", 8, Matrix.Translation((0, .015, 0)))
    b.ball((0, -.145, .375), (.034, .022, .036), "glow", 6, 3)    # name tag
    b.rig = "head"
    for s in (1, -1):     # floppy ears
        b.rig = ear_rig(s, .38, .16)
        head_tube(b, [(s * .2, 0, .39, .05), (s * .315, 0, .36, .065), (s * .37, -.01, .22, .07), (s * .365, -.02, .07, .045)],
                  "brown", 6, 2, 1.8)
    tail(b, lambda i, j: "cream" if i >= 8 else "brown")
    strap(b, "seat", .405, .36)                               # racing goggles, pushed up while he naps
    for s in (1, -1):
        b.tube([(*head_point(p), r) for p, r in (((s * .098, -.17, .4), .088), ((s * .105, -.268, .425), .088))], "metal_dark", 8, 1)
        b.ball(head_point((s * .106, -.265, .425)), (.062, .03, .06), "sky", 8, 3)
    b.tube([(*head_point((-.05, -.245, .42)), .02), (*head_point((.05, -.245, .42)), .02)], "metal_dark", 5, 1)
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.275, .165), (.13, .135, .09), 7, 4)   # high enough to clear the steering wheel rim
    b.build("body", arm, c.material())
    return root


def build_skeleton():
    root, arm = new_driver("skeleton", {"scarf": (.05, .11, .43)})
    c = Canvas("dc_skeleton_smug", 128)
    c.rect(0, 64, 128, 64, "bone")
    paint_face(c, 32, 98, "smug", "bone_dark", nose=None, eye="ink", pupil="glow")
    c.rect(30, 91, 2, 2, "ink")                               # nose holes
    c.rect(33, 91, 2, 2, "ink")
    for x in (28, 31, 34):
        c.rect(x, 84, 1, 3, "bone_dark")                      # teeth
    for x, y in ((100, 112), (101, 111), (101, 110), (102, 109), (101, 108), (102, 107), (103, 106), (44, 111), (45, 110), (45, 109)):
        c.rect(x, y, 1, 1, "bone_dark")                       # cracks
    b = Solid(c)
    b.rig = torso
    # a dark hollow inside an open ribcage, so the ribs read from the chase camera and from the side
    core = [(.08, .08, .09), (.16, .12, .12), (.26, .12, .12), (.36, .11, .1), (.42, .08, .07)]
    b.loft([[(x, y + .03, z) for x, y in superellipse(w, d, 2.2, 6)] for z, w, d in core], "ink")
    for k, z in enumerate((.35, .28, .21)):               # three ribs, shorter towards the bottom
        w = .175 - k * .01
        b.tube([(-w * .6, .13, z + .03, .02), (-w, .02, z, .024), (-w * .78, -.12, z - .025, .024), (0, -.165, z - .035, .022),
                (w * .78, -.12, z - .025, .024), (w, .02, z, .024), (w * .6, .13, z + .03, .02)], "bone", 4, 1)
    b.tube([(0, -.15, .39, .035), (0, -.175, .3, .032), (0, -.165, .19, .026)], "bone", 4, 1)          # breastbone
    b.tube([(0, .12, .06, .045), (0, .16, .2, .045), (0, .14, .33, .042), (0, .06, .44, .04)],
           lambda i, j: "bone_dark" if i % 2 else "bone", 5, 1)                                         # knobbly spine
    b.ball((0, .02, .09), (.15, .14, .07), "bone", 6, 3)                                                # pelvis
    for s in (1, -1):
        # thin bony arms with elbow and wrist knobs, reaching for the steering wheel
        side = "_L" if s > 0 else "_R"
        limb(b, s, ("arm", "fore", "hand"), JOINTS, [(.12, .0, .36, .034), (.215, -.1, .25, .03), (.18, -.29, .295, .027)], "bone", 5, 1, "chest")
        b.rig = "fore" + side
        b.ball((s * .215, -.1, .25), (.045, .045, .045), "bone_dark", 5, 3)
        b.rig = "hand" + side
        b.ball((s * .165, -.32, .31), (.052, .055, .047), "bone", 6, 3)                                # palm
        for x in (-.03, .004, .038):                                                                  # bony fingers round the wheel
            b.tube([(s * .165 + x, -.335, .33, .017), (s * .165 + x, -.392, .318, .017), (s * .165 + x, -.385, .27, .012)], "bone", 4, 1)
        # bony legs with knees, and big boots so it still sits right in every vehicle
        limb(b, s, ("thigh", "shin", "foot"), JOINTS, [(.08, -.02, .08, .038), (.14, -.22, .1, .032), (.152, -.36, .085, .03)], "bone", 5, 1, "hips")
        b.rig = "shin" + side
        b.ball((s * .14, -.22, .1), (.052, .052, .052), "bone_dark", 5, 3)
        sneaker(b, s, "ink", "grape")
    # a grape scarf round the neck bones, its end flapping out behind
    b.rig = "chest"
    b.lathe([(.08, .38), (.13, .395), (.135, .44), (.1, .46), (.06, .46)], "grape", 8)
    b.rig = chain(["chest", "scarf"], [(0, .02, .43), (.05, .11, .43), (.14, .28, .22)], .04)
    b.tube([(.05, .1, .43, .04), (.1, .2, .4, .042), (.13, .3, .33, .045), (.145, .38, .23, .032)], "grape", 5, 2, .5)
    b.tube([(-.02, .1, .43, .034), (-.02, .2, .38, .036), (-.01, .28, .3, .026)], "red_dark", 5, 1, .5)
    b.rig = "head"
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.12, .05), (.185, .175, .11), 8, 4)     # jaw
    b.build("body", arm, c.material())
    return root


def build_sloth():
    root, arm = new_driver("sloth", {"tuft": (0, .02, .76)})
    c = Canvas("dc_sloth_sleepy", 128)
    c.rect(0, 64, 128, 64, "sloth")
    for x, y in ((70, 100), (80, 110), (90, 96), (100, 106), (110, 98), (118, 112), (76, 88), (106, 86), (12, 110), (52, 108)):
        c.rect(x, y, 3, 1, "sloth_dark")                      # shaggy fur dashes
    c.ellipse(32, 95, 20, 14, "cream")                        # face mask
    for s in (1, -1):     # dark stripes running from the eyes down to the cheeks
        c.ellipse(32 + s * 12, 97, 7.5, 5, "sloth_dark")
        c.ellipse(32 + s * 17, 92, 5, 4, "sloth_dark")
    paint_face(c, 32, 98, "sleepy", "sloth_dark", nose=None)
    c.ellipse(32, 92, 3.5, 2.5, "ink")
    b = Solid(c)
    critter_body(b, "leaf_dark", "cream", "pine_dark", "sloth", "sloth_dark", cuff="pine_dark")

    def shaggy(v):
        return skull(v) * (1 + .05 * math.sin(v.x * 9 + v.z * 5) + .04 * math.sin(v.y * 11 + 2))
    for x, lean in ((0, 0), (.08, .06), (-.08, -.06)):      # bed-head tufts
        b.rig = lambda v: {"head": 1 - soft(.74, .86, v.z), "tuft": soft(.74, .86, v.z)}
        head_tube(b, [(x, .02, .42, .07), (x + lean, .05, .52, .035), (x + lean * 2, .1, .58, .008)], "sloth", 5, 1, .6)
    b.rig = "head"
    strap(b, "grape", .4, .33, .02)                           # sleep mask, up for the race
    for s in (1, -1):
        b.ball(head_point((s * .085, -.235, .405)), (.095, .045, .062), "grape", 8, 4)
        b.tube([(*head_point((s * .085 + x, y, z)), .011) for x, y, z in ((-.05, -.256, .41), (0, -.268, .392), (.05, -.256, .41))], "cream", 4, 1)
    head_ball(b, HEAD, (.31, .27, .27), 10, 7, shaggy)
    head_ball(b, (0, -.255, .13), (.1, .08, .065), 7, 4)
    b.build("body", arm, c.material())
    return root


def build_zwip():
    """Zwip the chillest alien there is. He took over the "otter" file name (Pebble), like Chad did with "frog"."""
    root, arm = new_driver("otter", {"tuft": (0, 0, .8)})
    c = Canvas("dc_zwip", 128)
    c.rect(0, 64, 128, 64, "alien")
    for x, y, r in ((82, 112, 4), (108, 104, 5), (94, 94, 3), (116, 90, 3), (76, 98, 2.5), (14, 114, 3), (51, 116, 2.5)):
        c.ellipse(x, y, r, r * .85, "alien_dark")             # freckles
    c.ellipse(32, 84, 11, 6, "alien_light")
    for s in (1, -1):                                         # big dark eyes, half shut: nothing bothers him
        for k in range(-9, 10):                               # big ovals
            x, half = 32 + s * 12.5 + k, 7.4 * math.sqrt(1 - (k / 9.6) ** 2)
            mid = 97 - s * k * .09
            for y in range(int(mid - half), int(mid + half) + 1):
                c.rect(int(x), y, 1, 1, "ink" if y < 98 else "alien_dark")
            c.rect(int(x), 98, 1, 1, "tabby_dark")
        c.rect(int(32 + s * 12.5) - 4, 93, 3, 2, "white")     # shine
        c.rect(int(32 + s * 12.5) + 1, 92, 1, 1, "alien_light")
    for x, y in ((-6, 85), (-5, 84), (-4, 83), (-3, 83), (-2, 83), (-1, 83), (0, 83), (1, 83), (2, 83), (3, 84), (4, 84), (5, 85), (6, 86), (7, 87)):
        c.rect(32 + x, y, 1, 1, "ink")                        # lazy grin
    b = Solid(c)
    critter_body(b, "grape", "yellow", "seat", "alien", "alien_dark", cuff="yellow", thin=.8)
    b.rig = "chest"                                           # hood of his jumper, lying on his back
    b.lathe([(.08, .36), (.15, .37), (.165, .4), (.14, .435), (.07, .43)], "grape", 8, Matrix.Translation((0, .02, 0)))
    b.ball((0, .15, .33), (.13, .075, .09), "grape", 8, 4)
    for s in (1, -1):                                         # antennae, wobbling on the "tuft" bone
        b.rig = lambda v: {"head": 1 - soft(.66, .86, v.z), "tuft": soft(.66, .86, v.z)}
        head_tube(b, [(s * .1, 0, .4, .045), (s * .13, .01, .54, .026), (s * .19, .02, .66, .022)], "alien_dark", 5, 2, 1)
        b.ball(head_point((s * .2, .02, .69)), (.052, .052, .052), "glow", 7, 4)
    b.rig = "head"

    def bulb(v):          # a big round dome above a small chin
        wide = 1.1 if v.z > 0 else 1.1 - .42 * (-v.z) ** 1.3
        return Vector((v.x * wide, v.y * (1.06 if v.z > 0 else 1.06 + .2 * v.z), v.z * (1.0 if v.z > 0 else .94)))
    head_ball(b, HEAD, (.31, .275, .275), 12, 8, bulb)
    b.build("body", arm, c.material())
    return root


class FurCanvas(Canvas):
    """A bigger, finer texture for Starsky: painted fur for the head (front, back), body, limbs and tail.
    Everything is drawn from masks over real distances, so edges are smooth and stripes taper."""
    PX = 320                      # pixels per metre on the head
    SHADES = {"fur": "9B7D5A", "light": "BFA078", "pale": "D9C29C", "mid": "7F6446", "dark": "33271F", "warm": "BE8850", "white": "FBF6EC",
              "shade": "DDD0BC", "nose": "C07A66", "nose_dark": "8E5348", "pink": "E2A29B", "pad": "3B302E", "red": "D0524E", "gold": "F0C456", "ink": "231B1B",
              "amber": "E3B53C", "amber_dark": "A8741F", "amber_light": "F6DD7E", "green": "B9BE58"}

    def __init__(self, name):
        self.name, self.size = name, 512
        self.px = np.ones((512, 512, 4), dtype=np.float32)
        self.names = list(self.SHADES)
        for i, n in enumerate(self.names):
            self.px[i // 16 * 32:i // 16 * 32 + 32, i % 16 * 32:i % 16 * 32 + 32, :3] = self.rgb(n)
        self.noise = np.random.default_rng(7)

    def rgb(self, n):
        return np.array([int(self.SHADES[n][i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)

    def swatch(self, color):
        i = self.names.index(color)
        return (i % 16 * 32 + 16) / 512, (i // 16 * 32 + 16) / 512

    def open(self, x, y, w, h):
        self.at = self.px[y:y + h, x:x + w, :3]

    def put(self, mask, color, power=1.0):
        m = np.clip(mask, 0, 1)[..., None] * power
        self.at[:] = self.at * (1 - m) + self.rgb(color) * m

    def fur(self, along, across, tick=.05):
        """Little hairs: noise stretched along one direction."""
        h, w = along.shape
        grid = self.noise.random((64, 256))
        hairs = grid[(along * 45).astype(int) % 64, (across * 300).astype(int) % 256] - .5
        self.at[:] = np.clip(self.at * (1 + hairs[..., None] * tick * 2), 0, 1)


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


def starsky_texture():
    c = FurCanvas("dc_starsky")
    ys, xs = np.mgrid[0:256, 0:256]
    x, z = (xs + .5 - 128) / c.PX, (ys + .5 - 128) / c.PX
    m = np.abs(x)                                             # both sides the same
    wave = .006 * np.sin(z * 60) + .004 * np.sin(m * 90 + 1)

    # ---- face
    c.open(0, 256, 256, 256)
    c.at[:] = c.rgb("fur")
    c.put(soft_edge(oval(m, z, .19, -.1, .13, .1), .08), "light", .7)
    c.put(soft_edge(oval(m, z, .125, .115, .055, .03, .2), .03), "pale", .75)      # pale brows and under the eyes
    c.put(soft_edge(oval(m, z, .15, -.055, .08, .03, -.1), .03), "pale", .7)
    c.put(soft_edge(oval(x, z, 0, .02, .042, .12), .03), "warm", .85)              # warm bridge of the nose
    c.fur(np.hypot(x, z + .05), np.arctan2(x, z + .05) + 4, .1)
    for points, w in ((((.018, .1), (.02, .17), (.03, .27)), .011), (((.05, .085), (.052, .15), (.075, .25)), .011), # the M on his forehead
                      (((.018, .105), (.034, .083), (.05, .1)), .008), (((.09, .12), (.095, .165), (.125, .235)), .011),
                      (((.052, .1), (.072, .105), (.092, .135)), .007), (((.135, .135), (.15, .17), (.18, .21)), .01),
                      (((.21, .02), (.26, .012), (.34, .04)), .011), (((.2, -.03), (.255, -.045), (.34, -.02)), .012),   # cheeks
                      (((.17, -.08), (.235, -.105), (.33, -.085)), .011), (((.15, -.15), (.21, -.17), (.29, -.15)), .010),
                      (((.22, .075), (.27, .085), (.34, .12)), .009)):
        c.put(soft_edge(stroke(m, z + wave, points, w), .007), "dark", .93)
    c.put(soft_edge(stroke(x, z, ((0, .15), (0, .2), (0, .29)), .008), .007), "dark", .9)
    white = np.minimum(np.minimum(oval(m, z, .05, -.105, .07, .052), oval(x, z, 0, -.17, .085, .05)), oval(m, z, .012, -.05, .022, .035))
    c.put(soft_edge(white + .004 * np.sin(m * 260), .014), "white")
    c.put(soft_edge(oval(x, z, 0, -.152, .05, .012), .02), "shade", .8)            # shadow under the lip
    c.put(soft_edge(stroke(x, z, ((0, -.085), (0, -.105), (0, -.125)), .004), .004), "ink")
    c.put(soft_edge(stroke(m, z, ((0, -.124), (.028, -.139), (.062, -.131)), .0045), .004), "ink")   # not impressed
    for k, (px, pz) in enumerate(((.045, -.088), (.066, -.092), (.086, -.1), (.05, -.106), (.072, -.112))):
        c.put(soft_edge(oval(m, z, px, pz, .0042, .0042), .003), "mid")            # whisker spots
    # eyes: dark rim, amber iris that is lighter at the bottom, upright pupil, two shines, heavy lid
    ex, ez = .128, .022
    rim = np.maximum(oval(m, z, ex, ez, .072, .058, .12), z - (ez + .034 + (m - ex) * .16))
    c.put(soft_edge(np.minimum(rim - .009, stroke(m, z, ((.075, .005), (.058, -.02), (.05, -.04)), .008)), .005), "ink")
    c.put(soft_edge(stroke(m, z, ((.18, .03), (.205, .036), (.235, .03)), .010), .005), "ink")
    eye = soft_edge(rim, .004)
    c.put(eye, "amber")
    c.put(eye * soft_edge(-oval(m, z, ex, ez, .056, .048), .02), "amber_dark", .8)
    c.put(eye * soft_edge(oval(m, z, ex, ez - .022, .04, .024), .022), "amber_light", .85)
    c.put(eye * soft_edge(oval(m, z, ex, ez, .03, .036), .012), "green", .75)
    c.put(eye * soft_edge(oval(m, z, ex - .002, ez - .002, .0175, .036), .004), "ink")
    c.put(eye * np.clip((z - (ez + .012 + (m - ex) * .16)) / .022, 0, 1), "ink", .5)   # shade under the lid
    for s in (1, -1):                                         # light comes from one side, so these are not mirrored
        c.put(soft_edge(oval(x, z, s * ex + .014, ez + .012, .0105, .0105), .004), "white")
        c.put(soft_edge(oval(x, z, s * ex - .014, ez - .02, .005, .005), .004), "white", .85)

    # ---- back of the head
    c.open(256, 256, 256, 256)
    c.at[:] = c.rgb("fur")
    c.put(soft_edge(oval(x, z, 0, -.2, .3, .1), .1), "light", .5)
    c.fur(z + 1, x + 2, .1)
    c.put(soft_edge(stroke(x + wave * .5, z, ((0, .3), (0, .1), (0, -.3)), .017), .008), "dark", .93)
    for k in range(6):
        top = .2 - k * .085
        c.put(soft_edge(stroke(m, z + wave, ((.05, top), (.15, top + .012), (.36, top - .045)), .0125), .008), "dark", .92)

    # ---- body: angle round it (0 = front) and height
    c.open(0, 64, 256, 192)
    a, h = (xs[:192] + .5 - 128) / 256 * 7.1, (ys[:192] + .5) / 192 * .5
    r = np.abs(np.arctan2(np.sin(a), np.cos(a)))
    c.at[:] = c.rgb("fur")
    c.put(np.clip(1.25 - r, 0, 1), "warm", .75)               # ginger tummy
    c.fur(h * 1.4, a * .16 + 3, .12)
    for k in range(6):
        at = .05 + k * .07
        band = np.abs(h - at - .02 * np.cos(r * 1.5) - .005 * np.sin(a * 9 + k)) - .0135 * np.clip((r - .62) / .6, 0, 1)
        c.put(soft_edge(band, .008) * (r > .62), "dark", .92)
    c.put(soft_edge(np.abs(np.pi - r) * .15 - .02, .01), "dark", .92)               # line down his back
    c.put(soft_edge(np.hypot(r * .16, (h - .36) * .75) - .075 + .008 * np.sin(a * 16), .02), "white")  # white bib

    # ---- legs and arms, then the tail: distance along (up) and round
    for left, rings, tip in ((256, 5, .9), (384, 7, .74)):
        c.open(left, 64, 128, 192)
        u, t = (xs[:192, :128] + .5) / 128, (ys[:192, :128] + .5) / 192
        c.at[:] = c.rgb("fur")
        c.put(np.clip(np.abs(u - .5) * 2 - .2, 0, 1), "light", .6)
        c.fur(t * 1.5, u * .5, .12)
        for k in range(rings):
            c.put(soft_edge(np.abs(t - (k + .6) / rings * tip - .012 * np.sin(u * 12.57 + k)) - .032, .02), "dark", .9)
        if left == 384:
            c.put(np.clip((t - .84) / .03, 0, 1), "dark")     # black tip
        else:
            c.put(np.clip((t - .9) / .06, 0, 1), "light", .8)
    return c


def fur_head(co, mid):
    """Flat projection like on_head, onto the finer texture."""
    p, m = ((v - Vector((0, 0, NECK))) / HEAD_SCALE - HEAD for v in (co, mid))
    x, z = (max(-126, min(126, q * FurCanvas.PX)) for q in (p.x, p.z))
    return (128 if m.y < .03 else 384) + x, 384 + z


def fur_body(co, mid):
    a, m = (math.atan2(v.x, -(v.y - .02)) for v in (co, mid))
    a += math.tau * round((m - a) / math.tau)
    return 128 + a / 7.1 * 256, 64 + max(1, min(191, co.z / .5 * 192))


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
        return left + 64 + max(-60, min(60, (co.z - mid.z) * 500)), 64 + 2 + best[1] / whole * 188
    return Project(to_pixel)


def build_starsky():
    """The real Starsky: a brown tabby with an M on his forehead, amber eyes, a white chin and bib, a ginger tummy,
    a ringed tail with a black tip, black toe beans and a nick in his left ear."""
    root, arm = new_driver("starsky", TAIL | {"scarf": SCARF, "ear_L": (.14, 0, .69), "ear_R": (-.14, 0, .69)})
    c = starsky_texture()
    b = Solid(c)
    b.rig = torso
    rows = [(0, .13, .12), (.04, .19, .172), (.09, .205, .188), (.14, .203, .185), (.19, .187, .172), (.25, .168, .155), (.31, .148, .14), (.42, .1, .1)]
    b.loft([[(x, y + .02, z) for x, y in superellipse(w, d, 2.1, 14)] for z, w, d in rows], Project(fur_body))
    for s in (1, -1):
        reach = [(s * .1, .01, .3, .062), (s * .215, -.1, .25, .07), (s * .18, -.29, .295, .056)]
        limb(b, s, ("arm", "fore", "hand"), JOINTS, [(s * p[0], *p[1:]) for p in reach], fur_along(reach, 256), 8, 4, start="chest")
        b.rig = "hand_L" if s > 0 else "hand_R"
        b.ball((s * .165, -.33, .315), (.068, .075, .068), "light", 8, 4)
        b.ball((s * .118, -.338, .352), (.03, .042, .026), "light", 6, 3)            # thumb over the rim
        for k in (-1, 0, 1):                                                          # knuckles
            b.ball((s * .172 + k * .036, -.372, .345 - abs(k) * .008), (.022, .032, .025), "pale", 6, 3)
        leg = [(s * .08, -.02, .08, .09), (s * .14, -.22, .1, .086), (s * .152, -.36, .085, .07)]
        limb(b, s, ("thigh", "shin", "foot"), JOINTS, [(s * p[0], *p[1:]) for p in leg], fur_along(leg, 256), 8, 4, start="hips")
        b.rig = "foot_L" if s > 0 else "foot_R"
        b.ball((s * .155, -.385, .1), (.08, .068, .1), "light", 8, 5)
        b.ball((s * .155, -.443, .082), (.04, .02, .033), "pad", 7, 3)               # toe beans
        for x in (-.05, -.018, .018, .05):
            z = .176 - abs(x) * .45
            b.ball((s * .155 + x, -.412, z), (.022, .034, .029), "light", 6, 3)
            b.ball((s * .155 + x, -.441, z - .004), (.012, .012, .015), "pad", 5, 3)
    neckwear(b, "red")
    b.rig = "chest"                                                                    # a gold star on his collar, for Starsky
    star = [(math.sin(math.tau * i / 10) * (.034 if i % 2 == 0 else .015), math.cos(math.tau * i / 10) * (.034 if i % 2 == 0 else .015)) for i in range(10)]
    b.loft([[(x * k, y, .362 + z * k) for x, z in star] for y, k in ((-.11, 1), (-.166, 1), (-.176, .6))], "gold")
    tail_path = [(.1, .06, .2, .052), (.17, .22, .36, .056), (.21, .35, .4, .06), (.23, .44, .31, .063), (.25, .47, .18, .06), (.28, .5, .09, .028)]
    b.rig = chain(["hips", "tail_1", "tail_2", "tail_3"], [(.06, 0, .12), *TAIL.values(), (.28, .5, .09)], .07)
    b.tube(tail_path, fur_along(tail_path, 384), 8, 3, up=(1, 0, 0))

    head = Project(fur_head)
    for s in (1, -1):
        b.rig = ear_rig(s, .42, .56)
        nicked = s > 0
        tip = [(s * .214, 0, .5, .088), (s * .236, 0, .56, .052)] if nicked else [(s * .214, 0, .5, .088), (s * .238, 0, .565, .052), (s * .252, 0, .625, .012)]
        dark = 2 if nicked else 3
        head_tube(b, [(s * .155, .005, .34, .145), *tip], lambda i, j: "dark" if i >= dark else "mid", 7, 2, .5)
        top = (s * .226, -.038, .535, .034) if nicked else (s * .24, -.024, .58, .01)
        head_tube(b, [(s * .168, -.05, .39, .088), (s * .212, -.043, .5, .054), top], "pink", 6, 1, .42)
        for x, z, lean in ((.135, .4, .055), (.165, .385, .035)):                      # white fluff inside his ears
            head_tube(b, [(s * x, -.075, z, .026), (s * (x + lean * .5), -.088, z + .055, .016), (s * (x + lean), -.08, z + .105, .004)], "pale", 4, 1, .6)
        b.rig = "head"
        for y, z, out, drop, w in ((-.02, .13, .04, .045, .075), (.04, .195, .034, .03, .07), (-.05, .065, .022, .055, .07)):   # fluffy cheeks
            head_tube(b, [(s * .26, y, z, w), (s * (.31 + out * .4), y + .015, z - drop * .4, w * .62), (s * (.315 + out), y + .035, z - drop, .006)],
                      "light" if z < .1 else "fur", 6, 1, .7)
        b.ball(head_point((s * .046, -.292, .128)), Vector((.062, .062, .046)) * HEAD_SCALE, head, 9, 5)                   # whisker pads
        b.ball(head_point((s * .127, -.212, .252)), Vector((.074, .05, .062)) * HEAD_SCALE, head, 12, 6)                    # eyes stand out a little
        for k, (dz, up) in enumerate(((.012, .03), (-.002, 0), (-.016, -.035))):                                               # whiskers
            root_at = (s * .085, -.325, .125 + dz)
            b.tube([(*head_point(root_at), .0045), (*head_point((s * .21, -.345, .135 + dz + up * .8)), .0038),
                    (*head_point((s * .345, -.3, .122 + dz + up * 1.7)), .0012)], "white", 3, 2)
    b.ball(head_point((0, -.262, .07)), Vector((.066, .068, .042)) * HEAD_SCALE, head, 8, 4)                                   # chin
    b.ball(head_point((0, -.34, .17)), Vector((.03, .024, .02)) * HEAD_SCALE, "nose", 7, 4,
           lambda v: Vector((v.x * (1.1 if v.z > 0 else .62), v.y, v.z)))                                                       # nose
    b.tube([(*head_point((0, -.2, .285)), .035), (*head_point((0, -.285, .225)), .034), (*head_point((0, -.325, .178)), .024)], head, 7, 2, .8, (1, 0, 0))
    b.ball(head_point(HEAD), Vector((.305, .268, .268)) * HEAD_SCALE, head, 18, 11, skull)
    b.build("body", arm, c.material())
    return root


# These three new designs retain their legacy asset IDs for saved games and leaderboard compatibility.
def human_face(name, look, hair, beard=False):
    c = Canvas("dc_" + name, 128)
    c.rect(0, 64, 128, 64, "skin")
    c.rect(0, 113, 128, 15, hair)
    paint_face(c, 32, 98, look, "skin_shade", nose=None)
    c.rect(30, 91, 4, 2, "skin_shade")
    for s in (-1, 1):
        c.rect(32+s*11-5, 105, 10, 2, hair)
    if beard:
        c.rect(25, 83, 14, 3, "brown")
        c.rect(22, 86, 3, 4, "brown")
        c.rect(39, 86, 3, 4, "brown")
    return c

def human_head(b, width=.24, height=.255, jaw=.91):
    b.rig = lambda v: {"chest": 1 - soft(.36, .44, v.z), "head": soft(.36, .44, v.z)}
    b.ball((0,0,.40),(.106,.10,.105),"skin",8,4)
    b.rig = "head"
    head_ball(b, HEAD, (width,.22,height), 10, 7,
              lambda v: Vector((v.x*(jaw if v.z<-.1 else 1), v.y, v.z)))
    for s in (-1,1):
        b.ball(head_point((s*(width-.015),0,.19)), (.048,.042,.061), "skin", 6, 3)
    b.ball(head_point((0,-.22,.20)), (.036,.044,.044), "skin", 6, 3)


HUMAN_JOINTS = JOINTS | {"arm": (.15, .01, .315), "fore": (.232, -.10, .255), "hand": (.172, -.3, .305),
                         "thigh": (.08, .02, .13), "shin": (.15, -.22, .108)}


def build_chad():
    root, arm = new_driver("frog", joints=HUMAN_JOINTS)
    c=human_face("chad","smug","brown")
    c.rect(0,113,128,15,"skin")
    b=Solid(c)
    b.rig = torso
    body=[(.015,.145,.112),(.075,.168,.13),(.1,.158,.127),(.15,.142,.12),(.23,.18,.15),(.31,.224,.14),(.37,.19,.12),(.415,.10,.09)]
    b.loft([[(x,y+.026,z) for x,y in superellipse(w,d,2.55,10)] for z,w,d in body],
           lambda i,j:"iron" if i<1 else "brown" if i<2 else "skin")
    for s in (-1,1):
        b.ball((s*.094,-.087,.297),(.105,.085,.083),"skin",8,4)
        b.ball((s*.085,.125,.3),(.085,.05,.08),"skin",7,4)      # shoulder blades, for the view from behind
    # gold chain, lying on the chest and round the back of the neck
    b.rig = "chest"
    b.tube([(.1,.075,.41,.016),(.125,-.02,.4,.016),(.09,-.13,.365,.016),(0,-.178,.325,.017),(-.09,-.13,.365,.016),(-.125,-.02,.4,.016),(-.1,.075,.41,.016),(0,.125,.41,.016),(.1,.075,.41,.016)],"yellow",4,1)
    b.ball((0,-.186,.302),(.032,.02,.032),"glow",6,3)
    for s in (-1,1):
        limb(b,s,("arm","fore","hand"),HUMAN_JOINTS,[(.14,.012,.32,.088),(.235,-.10,.255,.088),(.17,-.31,.312,.062)],"skin",7,2,"chest")
        b.rig = "arm_L" if s > 0 else "arm_R"
        b.ball((s*.215,-.015,.31),(.09,.08,.085),"skin",7,4)
        b.rig = "hand_L" if s > 0 else "hand_R"
        b.tube([(s*.186,-.215,.29,.08),(s*.178,-.262,.301,.078)],"cream",8,1)    # sweatbands
        fist(b,s,"skin")
        limb(b,s,("thigh","shin","foot"),HUMAN_JOINTS,[(.08,.02,.13,.092),(.15,-.22,.108,.086),(.155,-.36,.09,.066)],"iron",7,2,"hips")
        sneaker(b,s,"white","ink","red")
    human_head(b,.245,.255,1.04)
    material=c.material()
    b.build("body",arm,material)
    hair=Solid(c)
    crew_cut(hair,(.245,.22,.255),quiff=True)
    hair.build("hair",arm,material)
    merge(arm)
    return root


def crew_cut(b, size, quiff=False, top="brown", sides="bark", nape=.06):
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
    b.loft(rows, lambda band, j: sides if band < 2 else top)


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
           lambda band,j:"tan" if band==0 else "yellow")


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
    crown.loft(rings,lambda band,j: band_color if band==1 else crown_color(band,j) if crown_color else "ink")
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


def build_skate():
    root, arm = new_driver("toucan")
    c=human_face("skate","sleepy","brown")
    c.rect(0,113,128,15,"skin")
    b=Solid(c)
    critter_body(b,"ink","ink","metal","seat","skin",sleeve="metal",thin=1.08,baggy=True,foot="ink",sole="cream",layered=True)
    # the grey hoodie under his tee: hood bunched up behind the neck, two drawstrings in front
    b.rig = "chest"
    b.tube([(.1,-.08,.385,.028),(.155,.02,.4,.045),(.11,.13,.395,.062),(0,.18,.375,.072),(-.11,.13,.395,.062),(-.155,.02,.4,.045),(-.1,-.08,.385,.028)],"metal",6,1)
    for s in (-1,1):
        b.tube([(s*.05,-.1,.385,.013),(s*.055,-.155,.32,.013),(s*.05,-.168,.255,.015)],"cream",4,1)
    human_head(b,.217,.264,.79)
    material=c.material()
    b.build("body",arm,material)
    hair=Solid(c)
    skate_hair(hair)
    hair.build("hair",arm,material)
    skate_cap(c,arm,material)
    merge(arm)
    return root

def build_rivet():
    root, arm = new_driver("elf")
    c=human_face("rivet","smug","brown",True)
    c.rect(0,113,128,15,"skin")
    b=Solid(c)
    # mechanic's overalls: bib in front, straps crossed on the back, over an orange work shirt
    critter_body(b,"cone","cone","seat","seat","tan_dark",cuff="red_dark",foot="brown",sole="ink",
                 bands=lambda i,j:"seat" if i<3 else "cone")
    b.rig = torso
    b.hull([(-.165,.085,.13,.315),(-.08,.1,.12,.33)],"seat",8,4)
    b.hull([(-.182,.045,.2,.275),(-.12,.045,.2,.275)],"tan",6,4)       # chest pocket with a pencil
    b.tube([(.025,-.17,.25,.012),(.03,-.178,.32,.012)],"yellow",4,1)
    for s in (-1,1):
        b.tube([(s*.075,-.145,.3,.024),(s*.1,-.09,.385,.024),(s*.1,.04,.42,.026),(s*.055,.15,.34,.026),(-s*.09,.185,.17,.026)],"seat",5,2,.8)
        b.ball((s*.075,-.162,.305),(.026,.018,.026),"glow",6,3)
    # wrench down the back
    b.tube([(-.085,.215,.13,.02),(.06,.215,.32,.02)],"metal",5,1)
    b.tube([(.045,.215,.3,.032),(.085,.215,.35,.042)],"metal",6,1)
    human_head(b,.24,.25,1.02)
    material=c.material()
    b.build("body",arm,material)
    hair=Solid(c)
    crew_cut(hair,(.24,.22,.25),nape=.075)
    hair.build("hair",arm,material)
    profile=lambda a,z,pad: on_skull(a,z,pad+.004,(.24,.22,.264))
    skate_cap(c,arm,material,profile,lambda a:.37+.035*math.cos(a),True,
              lambda band,j:"cream" if band>1 and band<4 and (j<4 or j>=24) else "pine_dark","pine_dark","pine")
    merge(arm)
    return root

# ---------------------------------------------------------------- vehicles

def wheel(canvas, name, parent, material, location, r, w):
    s = Solid(canvas)
    h = w / 2
    s.lathe([(r * .88, -h), (r, -h * .55), (r, h * .55), (r * .88, h), (r * .62, h), (r * .5, h * 1.08),
             (r * .42, h * .8), (r * .24, h * .8), (r * .24, h * 1.12), (r * .12, h * 1.3)],
            lambda i, j: ("ink" if i == 1 and j % 2 else "tyre") if i < 4 else "cream" if i < 5 else "metal" if i < 7 and j % 2 else "yellow" if i < 7 else "red_dark", 8,
            Matrix.Rotation(math.copysign(math.pi / 2, location[0]), 4, "Y"))
    s.build(name, parent, material, location)


def steering_wheel(canvas, root, material, seat):
    """Placed so every driver's paws meet it: the same offset from the seat in every vehicle."""
    sw = Solid(canvas)
    tilt = Matrix.Rotation(math.radians(48), 3, "X")
    sw.loft([[tilt @ Vector(((.15 + .028 * math.cos(t)) * math.cos(a), (.15 + .028 * math.cos(t)) * math.sin(a),
                             .028 * math.sin(t))) for a in (math.tau * i / 8 for i in range(8))]
             for t in (math.tau * k / 4 for k in range(4))], "ink", closed=True)
    for a in (0, math.pi, math.pi * 1.5):
        sw.tube([(0, 0, 0, .022), (*(tilt @ Vector((.15 * math.cos(a), .15 * math.sin(a), 0))), .018)], "metal", 4, 1)
    sw.ball((0, 0, 0), (.045, .045, .045), "yellow", 6, 3)
    sw.build("steering_wheel", root, material, Vector(seat) + Vector((0, -.42, .3)))
    marker("seat", root, seat)    # the driver's origin goes here


def wheels(canvas, root, material, front, rear):
    for end, (x, y, r, w) in (("F", front), ("R", rear)):
        for s, tag in ((1, "L"), (-1, "R")):
            wheel(canvas, f"wheel_{end}{tag}", root, material, (s * x, y, r), r, w)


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
           lambda i, j: "cream" if j in (1, 2) else "red", 10, 2.8)
    # side pods
    for s in (1, -1):
        b.hull([(-.33, .07, .19, .29), (-.28, .13, .14, .36), (-.05, .16, .12, .41), (.15, .15, .12, .39),
                (.24, .09, .17, .33)], lambda i, j: "yellow" if i == 2 else "red", 8, 2.8, x=s * .47)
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
           lambda i, j: "cream" if j in (1, 2) else "sky", 10, 3.2)
    for s in (1, -1):
        b.hull([(-.5, .06, .15, .53), (.05, .07, .13, .5), (.55, .06, .15, .5)], "sky", 6, 4, x=s * .385)
    b.hull([(.44, .41, .15, .5), (.5, .44, .13, .53), (.9, .42, .13, .52), (1.07, .36, .15, .44), (1.13, .27, .19, .36)],
           lambda i, j: "cream" if j in (1, 2) else "sky", 10, 3.2)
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
           lambda i, j: "yellow" if j in (1, 2) else "grape", 10, 3.4)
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
    b.build("body", root, material)
    wheels(c, root, material, (.62, -.68, .42, .34), (.62, .68, .42, .34))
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
           lambda i,j: "cream" if j in (1,2) else "teal",10,3.2)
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
           lambda i,j:"cream" if j in (1,2) else "yellow",10,3.1)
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
    b.build("body",root,material)
    wheels(c,root,material,(.55,-.65,.33,.28),(.57,.67,.34,.30))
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
           lambda i,j:"yellow" if j in (1,2) else "iron",10,3.3)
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
           lambda i,j:"yellow" if j in (1,2) else "iron",10,3.4)
    b.hull([(.46,.12,.49,.70),(.59,.13,.51,.75),(.75,.10,.48,.63)],"ink",6,4)
    # Rear wing sits above the engine cover; two stacked planes and coloured end plates.
    b.hull([(.62,.52,.72,.79),(.88,.52,.74,.82),(.94,.49,.76,.83)],"iron",8,5)
    b.hull([(.72,.48,.81,.865),(.94,.48,.82,.89)],"yellow",6,5)
    b.hull([(.90,.31,.11,.24),(1.16,.25,.13,.27)],"ink",8,4)
    b.tube([(0,-.45,.36,.033),(0,-.30,.54,.033)],"metal_dark",6,1)
    b.build("body",root,material)
    wheels(c,root,material,(.62,-.76,.245,.22),(.65,.78,.28,.33))
    sport_steering(c,root,material,(0,.12,.26))
    return root


# ---------------------------------------------------------------- props

def box(b, x, y, z, w, d, h, color):
    """Plain block: centre x, y, bottom z, then width, depth, height."""
    b.hull([(y - d / 2, w / 2, z, z + h), (y + d / 2, w / 2, z, z + h)], color, 4, 99, x)


def slab(b, outline, y0, y1, color):
    """Flat (x, z) outline pushed out along Y."""
    b.loft([[(x, y, z) for x, z in outline] for y in (y0, y1)], color)


def pine(b):
    b.lathe([(.28, 0), (.2, 1.3)], "bark", 6)
    for r0, z0, r1, z1, color in ((1.45, .9, .35, 2.5, "pine_dark"), (1.15, 2.0, .28, 3.5, "pine"), (.85, 3.05, .04, 4.8, "pine")):
        b.lathe([(r0 * .8, z0), (r0, z0 + .12), (r1, z1)], color, 8)


def round_tree(b):
    b.tube([(0, 0, -.01, .26), (.06, 0, .9, .2), (0, .04, 1.9, .18)], "bark", 6, 1)
    b.ball((0, 0, 2.7), (1.3, 1.25, 1.1), "leaf", 8, 5)
    b.ball((.8, -.2, 2.2), (.75, .75, .65), "leaf_dark", 7, 4)
    b.ball((-.7, .3, 2.35), (.8, .75, .7), "leaf_dark", 7, 4)


def bush(b):
    b.ball((0, 0, .42), (.75, .65, .55), "leaf", 8, 4)
    b.ball((.6, -.05, .3), (.5, .48, .4), "leaf_dark", 7, 4)
    b.ball((-.58, .08, .33), (.52, .5, .42), "leaf_dark", 7, 4)


def rock(b):
    def lumpy(v):
        return v * (1 + .13 * math.sin(v.x * 5.1 + v.z * 3.3) + .1 * math.sin(v.y * 6.7 + 1.3))
    b.ball((0, 0, .38), (.8, .65, .55), "stone", 7, 4, lumpy)
    b.ball((.55, -.3, .18), (.38, .34, .28), "stone_dark", 6, 3, lumpy)


def fence(b):
    for x in (-.8, .8):
        box(b, x, 0, 0, .16, .16, 1.0, "wood")
        b.lathe([(.12, .98), (.02, 1.12)], "wood", 4, Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(math.pi / 4, 4, "Z"))
    for z in (.35, .7):
        box(b, 0, -.02, z, 2.4, .08, .14, "wood_light")


def cone(b):
    box(b, 0, 0, 0, .56, .56, .07, "ink")
    b.lathe([(.21, .05), (.16, .25), (.11, .42), (.045, .7)], lambda i, j: "cream" if i == 1 else "cone", 8)


def lamp_post(b):
    b.lathe([(.22, 0), (.2, .25), (.08, .35), (.065, 2.9)], "iron", 6)
    b.lathe([(.1, 2.85), (.26, 3.0), (.28, 3.05)], "iron", 6)
    b.lathe([(.2, 3.02), (.25, 3.45)], "glow", 6)
    b.lathe([(.34, 3.43), (.3, 3.5), (.05, 3.75)], "iron", 6)


def house(b):
    box(b, 0, 0, 0, 5, 4, 2.7, "cream")
    box(b, 0, 0, 0, 5.2, 4.2, .35, "stone")
    slab(b, [(-3.0, 2.45), (3.0, 2.45), (3.0, 2.65), (.1, 4.9), (-.1, 4.9), (-3.0, 2.65)], -2.4, 2.4, "red_dark")
    slab(b, [(-2.3, 2.6), (2.3, 2.6), (0, 4.5)], -2.46, 2.46, "wood_light")
    box(b, 1.5, .7, 3.2, .6, .6, 1.9, "stone_dark")
    box(b, 0, -2.0, .3, 1.0, .3, 1.75, "wood")
    b.ball((.32, -2.17, 1.1), (.06, .06, .06), "yellow", 6, 3)
    for x in (-1.6, 1.6):
        box(b, x, -2.0, 1.0, 1.05, .2, 1.05, "wood")
        box(b, x, -2.0, 1.1, .85, .26, .85, "glow")
        box(b, x, -2.0, 1.48, .85, .3, .08, "wood")
        box(b, x, -2.0, 1.1, .075, .3, .85, "wood")
        box(b, x, -2.1, .86, 1.15, .36, .16, "wood_light")
    b.ball((0, -2.45, 3.4), (.36, .06, .36), "glow", 8, 4)


def gravestone(b):
    arch = [(-.36, 0), (.36, 0), (.36, .7), (.26, .95), (0, 1.08), (-.26, .95), (-.36, .7)]
    slab(b, arch, -.1, .1, "stone")
    box(b, 0, 0, 0, .95, .42, .15, "stone_dark")
    box(b, 0, -.1, .42, .07, .05, .42, "ink")
    box(b, 0, -.1, .64, .26, .046, .07, "ink")
    b.ball((.2, -.2, .1), (.28, .2, .12), "leaf_dark", 6, 3)


def pumpkin(b):
    def ribbed(v):
        k = 1 - .1 * (round(math.atan2(v.y, v.x) / math.tau * 12 - .5) % 2)
        return Vector((v.x * k, v.y * k, v.z))
    b.ball((0, 0, .32), (.44, .44, .34), "cone", 12, 5, ribbed)
    b.tube([(0, 0, .58, .07), (.02, 0, .7, .05), (.09, 0, .8, .045)], "leaf_dark", 5, 1)
    for s in (1, -1):
        slab(b, [(s * .08, .36), (s * .24, .36), (s * .17, .5)], -.47, -.2, "ink")
    slab(b, [(-.22, .28), (-.1, .22), (0, .25), (.1, .22), (.22, .28), (.12, .14), (-.12, .14)], -.47, -.2, "ink")


def boost_pad(b):
    b.hull([(-1.5, 1.2, 0, .05), (-1.42, 1.3, 0, .07), (1.42, 1.3, 0, .07), (1.5, 1.2, 0, .05)], "seat", 4, 99)
    for y in (-1.0, -.1, .8):      # arrows point forwards, -Y
        tip = [(0, y - .3), (.95, y + .22), (.95, y + .56), (0, y + .04), (-.95, y + .56), (-.95, y + .22)]
        b.loft([[(x, yy, z) for x, yy in tip] for z in (.03, .1)], "yellow")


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
           "elf": build_rivet, "toucan": build_skate, "sloth": build_sloth, "otter": build_zwip, "starsky": build_starsky}
DRIVER_BUDGET = (1000, 2800)
VEHICLES = {"kart": build_kart, "car": build_car, "truck": build_truck, "roadster": build_roadster, "rally": build_rally, "vortex": build_vortex}

SCENE = studio()
ONLY = set(os.environ.get("DRIFT_MODEL_EXPORT", "").split(",")) - {""}
for name in [*DRIVERS, *VEHICLES, *(p.__name__ for p in PROPS), "faces", "line_up"]:
    clear(name)    # all of them first: a run that failed halfway leaves names taken

# export each model at the origin before building the next (see the renaming in export()), then park it
for i, (name, make) in enumerate(VEHICLES.items()):
    if ONLY and name not in ONLY: continue
    root = make()
    export(root, "vehicles", (1500, 2600))
    root.location = (i * 2.4, 0, 0)
for i, (name, make) in enumerate(DRIVERS.items()):
    if ONLY and name not in ONLY: continue
    root = make()
    export(root, "drivers", (3000, 7000) if name == "starsky" else DRIVER_BUDGET)    # he is the star: more detail
    root.location = (i * 1.0 - .3, 8, 0)
props = Canvas("dc_props", 64)
prop_material = props.material()
for i, make in enumerate(PROPS):
    if ONLY and make.__name__ not in ONLY: continue
    root = build_prop(make, props, prop_material)
    export(root, "props", (30, 800))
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

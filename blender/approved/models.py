"""Builds the Drift Critters models and exports them to /models as .glb.

Run inside Blender:  exec(compile(open(PATH).read(), PATH, "exec"), {"__file__": PATH, "__name__": "models"})
Models face -Y here, which becomes +Z in three.js. The driver's left is +X in both.

Style: chunky cute shapes, few segments, flat shaded, one small pixel texture per model. Each object is
modelled as simple overlapping solids which are then fused, so it ends up as one watertight skin.
"""
import bpy, bmesh, json, math, os
import numpy as np
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREVIEWS = os.path.join(ROOT, "blender", "previews")

PALETTE = {
    "red": "D66A60", "red_dark": "AC4B4E", "cream": "F3E6CC", "yellow": "E8BD66",
    "tyre": "443F4E", "metal": "A5AEBB", "metal_dark": "6E7486", "seat": "59658C",
    "fur": "E89B5A", "fur_shade": "CF8347", "fur_stripe": "BC6C3F", "pink": "E5959E", "ink": "2F2836",
    "white": "FAF6EE", "teal": "58AEA6", "teal_dark": "418886",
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


def paint_face(c, cx, cy, look, lid):
    """Eyes, nose and mouth around pixel (cx, cy), the point between the eyes. lid is the eyelid colour."""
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
        c.ellipse(cx + ex, cy, rx, ry, "white")
        size = 2 if big else 4
        c.ellipse(cx + ex + px + size / 2, cy + py + size / 2, size / 2, size / 2, "ink")
        if not big:
            c.ellipse(cx + ex, cy, rx, ry, lid, above=cy + edge)
            half = int(rx * math.sqrt(max(0, 1 - (edge / ry) ** 2)))
            c.rect(cx + ex - half, cy + edge, half * 2, 1, "fur_stripe" if look == "derpy" else "ink")
    c.rect(cx - 2, cy - 7, 4, 2, "pink")
    if look == "derpy":        # tiny wobbly smile
        dots("ink", (-6, -9), (-5, -10), (-4, -11), (-3, -11), (-2, -11), (-1, -10), (0, -10), (1, -11), (2, -11),
             (3, -11), (4, -10), (5, -9))
    elif look == "sleepy":
        dots("ink", (-2, -11), (-1, -11), (0, -11), (1, -11))
    elif look == "shocked":
        c.ellipse(cx, cy - 11, 2.2, 2.6, "ink")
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

    def _paint(self, face, uv, color):
        flat = None if isinstance(color, Project) else self.canvas.swatch(color)
        mid = face.calc_center_median()
        for loop in face.loops:
            loop[uv].uv = flat or [p / self.canvas.size for p in color.to_pixel(loop.vert.co, mid)]

    def loft(self, rings, color, closed=False):
        """Skin a list of point rings, capped both ends, or joined end to end when closed."""
        bm = bmesh.new()
        self.shapes.append(bm)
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
        col, objs = parent.users_collection[0], []
        for bm in self.shapes:
            mesh = bpy.data.meshes.new("dc_tmp")
            bm.to_mesh(mesh)
            bm.free()
            mesh.materials.append(material)
            objs.append(bpy.data.objects.new("dc_tmp", mesh))
            col.objects.link(objs[-1])
        for other in objs[1:]:
            mod = objs[0].modifiers.new("fuse", "BOOLEAN")
            mod.operation, mod.solver, mod.object = "UNION", "MANIFOLD", other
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


def check(mesh, label):
    """Watertight and all one piece: no gaps at hands, feet, shoulders or anywhere else."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    assert all(len(e.link_faces) == 2 for e in bm.edges), f"{label}: open or doubled edges"
    left, pieces = set(bm.verts), []
    while left:
        todo, size = [left.pop()], 1
        while todo:
            for e in todo.pop().link_edges:
                for v in e.verts:
                    if v in left:
                        left.remove(v)
                        todo.append(v)
                        size += 1
        pieces.append(size)
    bm.free()
    assert len(pieces) == 1, f"{label}: separate pieces with {pieces} vertices"


# ---------------------------------------------------------------- objects and files

def clear(name):
    col = bpy.data.collections.get(name)
    if col:
        for o in list(col.objects):
            mesh = o.data
            bpy.data.objects.remove(o)
            if mesh and not mesh.users:
                bpy.data.meshes.remove(mesh)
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
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in root.children if o.type == "MESH"}
    total = sum(tris.values())
    assert budget[0] <= total <= budget[1], f"{root.name}: {total} triangles, wanted {budget}: {tris}"
    path = os.path.join(ROOT, "models", folder, root.name + ".glb")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        o.select_set(o == root or o in root.children_recursive)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True)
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


def build_cat():
    root = new_root("cat")
    c = cat_texture("derpy")
    b = Solid(c)
    # stripy jumper
    body = [(0, .13, .12), (.04, .185, .165), (.12, .195, .175), (.19, .18, .165), (.25, .165, .15),
            (.31, .145, .135), (.42, .1, .1)]
    b.loft([[(x, y + .02, z) for x, y in superellipse(w, d, 2.2, 8)] for z, w, d in body],
           lambda i, j: "teal_dark" if i == 0 else "cream" if i in (2, 4) else "teal")
    for s in (1, -1):
        # arms start inside the jumper and end inside the paws
        b.tube([(s * .1, .01, .3, .06), (s * .215, -.1, .25, .066), (s * .18, -.29, .295, .056)], "teal", 6, 1)
        b.ball((s * .165, -.33, .315), (.068, .075, .068), "cream", 6, 3)
        b.tube([(s * .08, -.02, .08, .085), (s * .14, -.22, .1, .08), (s * .152, -.36, .085, .07)], "fur", 6, 1)
        b.ball((s * .155, -.385, .1), (.08, .068, .1), "cream", 6, 3)

        # ears: outer cone with a pink inside, both rooted in the skull
        def ear(*pts):
            return [(*head_point((s * x, y, z)), r * HEAD_SCALE) for x, y, z, r in pts]
        b.tube(ear((.16, 0, .36, .135), (.215, 0, .5, .085), (.25, 0, .61, .018)), "fur", 5, 1, .55, (0, 1, 0))
        b.tube(ear((.17, -.045, .4, .085), (.213, -.037, .5, .052), (.238, -.02, .565, .01)), "pink", 5, 1,
               .45, (0, 1, 0))
    # tail leaves the back above the seat, then curls up
    b.tube([(.03, .08, .24, .05), (.08, .2, .37, .052), (.17, .32, .47, .056), (.27, .4, .6, .06),
            (.27, .39, .76, .058), (.19, .36, .81, .04)],
           lambda i, j: "cream" if i >= 4 else "fur_stripe" if i == 2 else "fur", 6, 1, up=(0, 1, 0))

    def skull(v):
        cheek = 1 + .16 * math.exp(-((v.z + .3) / .4) ** 2)          # wide low cheeks
        return Vector((v.x * cheek, v.y * (1.05 if v.z < 0 else 1), v.z * (.92 if v.z > 0 else .96)))
    b.ball(head_point(HEAD), Vector((.3, .27, .27)) * HEAD_SCALE, Project(on_head), 10, 7, skull)
    b.ball(head_point((0, -.255, .135)), Vector((.115, .1, .075)) * HEAD_SCALE, Project(on_head), 7, 4)  # short snout
    b.build("body", root, c.material())
    return root


# ---------------------------------------------------------------- vehicles

def wheel(canvas, name, parent, material, location, r, w):
    s = Solid(canvas)
    h = w / 2
    s.lathe([(r * .88, -h), (r, -h * .55), (r, h * .55), (r * .88, h), (r * .62, h), (r * .5, h * 1.08),
             (r * .42, h * .8), (r * .24, h * .8), (r * .24, h * 1.12), (r * .12, h * 1.3)],
            lambda i, j: "tyre" if i < 4 else "cream" if i < 5 else "yellow" if i < 7 else "red_dark", 8,
            Matrix.Rotation(math.copysign(math.pi / 2, location[0]), 4, "Y"))
    s.build(name, parent, material, location)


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

    for tag, x, y, r, w in (("FL", .53, -.58, .22, .2), ("FR", -.53, -.58, .22, .2),
                            ("RL", .56, .55, .27, .28), ("RR", -.56, .55, .27, .28)):
        wheel(c, "wheel_" + tag, root, material, (x, y, r), r, w)

    sw = Solid(c)
    tilt = Matrix.Rotation(math.radians(48), 3, "X")
    sw.loft([[tilt @ Vector(((.15 + .028 * math.cos(t)) * math.cos(a), (.15 + .028 * math.cos(t)) * math.sin(a),
                             .028 * math.sin(t))) for a in (math.tau * i / 8 for i in range(8))]
             for t in (math.tau * k / 4 for k in range(4))], "ink", closed=True)
    for a in (0, math.pi, math.pi * 1.5):
        sw.tube([(0, 0, 0, .022), (*(tilt @ Vector((.15 * math.cos(a), .15 * math.sin(a), 0))), .018)], "metal", 4, 1)
    sw.ball((0, 0, 0), (.045, .045, .045), "yellow", 6, 3)
    sw.build("steering_wheel", root, material, (0, -.26, .59))

    marker("seat", root, (0, .16, .29))    # the driver's origin goes here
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


SCENE = studio()
for name in ("kart", "cat", "faces"):    # all of them first: a run that failed halfway leaves names taken
    clear(name)
# export each model before building the next, see the renaming in export()
kart = build_kart()
export(kart, "vehicles", (1900, 2300))
cat = build_cat()
export(cat, "drivers", (900, 1150))

# display only, after exporting at the origin: the cat in the kart, and one cat per face off to the side
cat.location = (0, .16, .29)
row = new_root("faces")
row.location = (8, 0, 0)
for i, look in enumerate(FACES):
    mesh = cat.children[0].data.copy()
    if look != "derpy":
        mesh.materials[0] = cat_texture(look).material()
    o = bpy.data.objects.new("face_" + look, mesh)
    o.parent, o.location = row, ((i - 1.5) * .85, 0, 0)
    row.users_collection[0].objects.link(o)
pixel_render("cat_kart_front", (0, -4.0, 1.35), (0, 0, .6))
pixel_render("cat_kart_three_quarter", (2.8, -3.35, 1.85), (0, 0, .5))
pixel_render("cat_faces", (8, -4.6, 1.0), (8, 0, .5))

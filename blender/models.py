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
    "tan": "DDB88C", "tan_dark": "C29A6E", "brown": "94664B", "frog": "8DB96B", "frog_dark": "6A9653",
    "frog_belly": "DCE0A8", "bone": "EEE7D3", "bone_dark": "C9BDA4", "grape": "8573A8", "sky": "7FB2CC",
    "glow": "FFE29A", "bark": "8A6450", "pine": "5F9070", "pine_dark": "4C7A62", "leaf": "8FB765",
    "leaf_dark": "719B55", "stone": "A6A5A8", "stone_dark": "817F88", "wood": "8F6B52", "wood_light": "B58D68",
    "cone": "E88B4E", "iron": "4F5063",
    "skin": "F1C9A5", "skin_shade": "D9A988", "feather": "38323F", "beak": "F59A3C", "blue": "5F9BD3",
    "sloth": "8E7D69", "sloth_dark": "5E5143", "otter": "7E5539", "otter_dark": "5A3A26", "otter_light": "9E7150",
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


def critter_body(b, jumper, stripe, dark, limb, paw, sleeve=None, thin=1.0, baggy=False, foot=None, layered=False):
    """The approved body: bean jumper, stubby arms on the steering wheel, stubby legs."""
    body = [(0, .13, .12), (.04, .185, .165), (.12, .195, .175), (.19, .18, .165), (.25, .165, .15),
            (.31, .145, .135), (.42, .1, .1)]
    b.loft([[(x, y + .02, z) for x, y in superellipse(w, d, 2.2, 8)] for z, w, d in body],
           lambda i, j: dark if i == 0 else stripe if i in (2, 4) else jumper)
    for s in (1, -1):
        # arms start inside the jumper and end inside the paws
        b.tube([(s * .1, .01, .3, .06 * thin), (s * .215, -.1, .25, .066 * thin), (s * .18, -.29, .295, .056 * thin)],
               (lambda i,j: jumper if i==0 else sleeve) if layered else sleeve or jumper, 6, 1)
        b.ball((s * .165, -.33, .315), (.068, .075, .068), paw, 6, 3)
        b.tube([(s * .08, -.02, .08, .085 * thin), (s * .14, -.22, .1, (.113 if baggy else .08) * thin), (s * .152, -.36, .085, (.092 if baggy else .07) * thin)],
               limb, 6, 1)
        b.ball((s * .155, -.385, .1), (.085, .085, .1) if foot else (.08, .068, .1), foot or paw, 6, 3)


def tail(b, color):
    """Hangs over the back of the seat. The chase camera looks from behind, so it must stay below the head."""
    b.tube([(.1, .06, .2, .05), (.17, .22, .36, .05), (.21, .35, .4, .052), (.23, .44, .31, .055), (.25, .47, .18, .055),
            (.28, .5, .09, .036)], color, 6, 1, up=(1, 0, 0))


def head_tube(b, points, color, n, steps, squash):
    b.tube([(*head_point(p[:3]), p[3] * HEAD_SCALE) for p in points], color, n, steps, squash, (0, 1, 0))


def head_ball(b, center, size, n, rings, shape=lambda v: v):
    b.ball(head_point(center), Vector(size) * HEAD_SCALE, Project(on_head), n, rings, shape)


def skull(v):
    cheek = 1 + .16 * math.exp(-((v.z + .3) / .4) ** 2)          # wide low cheeks
    return Vector((v.x * cheek, v.y * (1.05 if v.z < 0 else 1), v.z * (.92 if v.z > 0 else .96)))


def build_cat():
    root = new_root("cat")
    c = cat_texture("smug")
    b = Solid(c)
    critter_body(b, "teal", "cream", "teal_dark", "fur", "cream")
    for s in (1, -1):     # ears: outer cone with a pink inside, both rooted in the skull
        head_tube(b, [(s * .16, 0, .36, .135), (s * .215, 0, .5, .085), (s * .25, 0, .61, .018)], "fur", 5, 1, .55)
        head_tube(b, [(s * .17, -.045, .4, .085), (s * .213, -.037, .5, .052), (s * .238, -.02, .565, .01)], "pink",
                  5, 1, .45)
    tail(b, lambda i, j: "cream" if i >= 4 else "fur_stripe" if i == 2 else "fur")
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.255, .135), (.115, .1, .075), 7, 4)  # short snout
    b.build("body", root, c.material())
    return root


def build_dog():
    root = new_root("dog")
    c = Canvas("dc_dog_sleepy", 128)
    c.rect(0, 64, 128, 64, "tan")
    c.ellipse(43, 100, 9, 9, "brown")                         # patch over one eye
    c.ellipse(104, 108, 12, 9, "brown")                       # and one on the back of the head
    c.ellipse(32, 87, 12, 8.5, "cream")
    paint_face(c, 32, 99, "sleepy", "tan_dark", nose=None)
    c.ellipse(32, 92, 4, 2.6, "ink")                          # big nose
    c.rect(33, 82, 3, 5, "pink")                              # tongue hanging out
    b = Solid(c)
    critter_body(b, "yellow", "cream", "brown", "tan", "cream")
    for s in (1, -1):     # floppy ears
        head_tube(b, [(s * .2, 0, .39, .05), (s * .315, 0, .36, .065), (s * .37, -.01, .22, .07), (s * .365, -.02, .07, .045)],
                  "brown", 6, 1, 1.8)
    tail(b, "brown")
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.275, .165), (.13, .135, .09), 7, 4)   # high enough to clear the steering wheel rim
    b.build("body", root, c.material())
    return root


def build_frog():
    root = new_root("frog")
    c = Canvas("dc_frog_shocked", 128)
    c.rect(0, 64, 128, 64, "frog")
    c.ellipse(32, 80, 22, 9, "frog_belly")
    for x, y, r in ((96, 104, 4), (86, 96, 3), (107, 95, 3)):  # spots on the back of the head
        c.ellipse(x, y, r, r, "frog_dark")
    paint_face(c, 32, 112, "shocked", "frog_dark", nose=None, mouth_drop=23)
    for x in (28, 35):
        c.rect(x, 97, 1, 1, "ink")                            # nostrils
    for s in (1, -1):
        c.rect(32 + 15 if s > 0 else 32 - 18, 92, 3, 2, "pink")
    b = Solid(c)
    critter_body(b, "pink", "cream", "red_dark", "frog", "frog_dark")
    head_ball(b, (0, -.02, .19), (.33, .27, .215), 10, 6, skull)
    for s in (1, -1):     # eyes sit on top of the head
        head_ball(b, (s * .1375, -.07, .415), (.12, .11, .12), 8, 5)
    b.build("body", root, c.material())
    return root


def build_skeleton():
    root = new_root("skeleton")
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
        b.tube([(s * .12, .0, .36, .032), (s * .215, -.1, .25, .028), (s * .18, -.29, .295, .024)], "bone", 4, 1)
        b.ball((s * .215, -.1, .25), (.045, .045, .045), "bone_dark", 5, 3)
        b.ball((s * .165, -.32, .31), (.05, .055, .045), "bone", 6, 3)                                 # palm
        b.tube([(s * .165, -.34, .325, .02), (s * .165, -.385, .31, .018), (s * .165, -.385, .27, .015)], "bone", 4, 1)  # bony fingers round the wheel
        # bony legs with knees, and big boots so it still sits right in every vehicle
        b.tube([(s * .08, -.02, .08, .036), (s * .14, -.22, .1, .03), (s * .152, -.36, .085, .028)], "bone", 4, 1)
        b.ball((s * .14, -.22, .1), (.05, .05, .05), "bone_dark", 5, 3)
        b.ball((s * .155, -.4, .095), (.075, .1, .06), "ink", 5, 3)
    # a grape scarf round the neck bones, its end flapping out behind
    b.lathe([(.08, .38), (.13, .395), (.135, .44), (.1, .46), (.06, .46)], "grape", 8)
    b.tube([(.05, .11, .43, .04), (.1, .2, .38, .035), (.13, .26, .3, .03), (.14, .28, .22, .022)], "grape", 5, 1)
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.12, .05), (.185, .175, .11), 8, 4)     # jaw
    b.build("body", root, c.material())
    return root


def build_elf():
    root = new_root("elf")
    c = Canvas("dc_elf_smug", 128)
    c.rect(0, 64, 128, 64, "skin")
    c.rect(0, 106, 128, 4, "cream")                           # hat band, front and back
    c.rect(0, 110, 128, 18, "red")
    for s in (1, -1):
        c.ellipse(32 + s * 16, 89, 3.5, 2.5, "pink")          # rosy cheeks
    paint_face(c, 32, 98, "smug", "skin_shade")
    b = Solid(c)
    critter_body(b, "pine", "red", "pine_dark", "red", "skin")
    for s in (1, -1):     # pointy ears sticking out sideways
        head_tube(b, [(s * .26, 0, .24, .075), (s * .37, .01, .3, .045), (s * .47, .03, .39, .012)], "skin", 5, 1, .5)
    # floppy hat rooted in the top of the head, flopping backwards onto a gold bell
    head_tube(b, [(0, 0, .4, .23), (0, .05, .55, .17), (0, .16, .66, .1), (0, .3, .66, .055), (0, .39, .58, .035)],
              "red", 8, 1, 1)
    b.ball(head_point((0, .41, .53)), Vector((.06, .06, .06)) * HEAD_SCALE, "yellow", 6, 3)
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.255, .14), (.07, .06, .055), 6, 3)     # button nose
    b.build("body", root, c.material())
    return root


def build_toucan():
    root = new_root("toucan")
    c = Canvas("dc_toucan_shocked", 128)
    c.rect(0, 64, 128, 64, "feather")
    c.ellipse(32, 84, 18, 11, "white")                        # bib under the beak
    for s in (1, -1):
        c.ellipse(32 + s * 11, 108, 8, 8.5, "blue")           # eye rings
    paint_face(c, 32, 108, "smug", "feather", nose=None, mouth_drop=14)
    b = Solid(c)
    critter_body(b, "feather", "feather", "ink", "feather", "beak")
    b.ball((0, -.1, .27), (.13, .09, .12), "white", 7, 4)     # white chest
    # giant beak at eye height, so it passes over the steering wheel rim
    b.tube([(*head_point(p[:3]), p[3] * HEAD_SCALE) for p in
            [(0, -.18, .2, .08), (0, -.34, .21, .085), (0, -.5, .18, .07), (0, -.62, .12, .045), (0, -.68, .06, .02)]],
           lambda i, j: "red" if i >= 3 else "beak", 8, 1, 1.35)
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    b.build("body", root, c.material())
    return root


def build_sloth():
    root = new_root("sloth")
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
    critter_body(b, "leaf_dark", "cream", "pine_dark", "sloth", "sloth_dark")

    def shaggy(v):
        return skull(v) * (1 + .05 * math.sin(v.x * 9 + v.z * 5) + .04 * math.sin(v.y * 11 + 2))
    for x, lean in ((0, 0), (.08, .06), (-.08, -.06)):      # bed-head tufts
        head_tube(b, [(x, .02, .42, .07), (x + lean, .05, .52, .035), (x + lean * 2, .1, .58, .008)], "sloth", 5, 1, .6)
    head_ball(b, HEAD, (.31, .27, .27), 10, 7, shaggy)
    head_ball(b, (0, -.255, .13), (.1, .08, .065), 7, 4)
    b.build("body", root, c.material())
    return root


def build_otter():
    root = new_root("otter")
    c = Canvas("dc_otter_derpy", 128)
    c.rect(0, 64, 128, 64, "otter")
    c.ellipse(32, 88, 15, 10, "cream")                        # muzzle and cheeks
    c.rect(28, 109, 8, 1, "otter_light")                      # glossy shine
    c.rect(30, 110, 4, 1, "otter_light")
    paint_face(c, 32, 98, "smug", "otter_dark", nose=None)
    c.ellipse(32, 93, 3, 2, "ink")
    for s in (1, -1):     # whiskers
        for y, dy in ((90, 1), (88, 0), (86, -1)):
            for k in range(6):
                c.rect(32 + s * (11 + k), y + (dy * k) // 3, 1, 1, "ink")
    b = Solid(c)
    critter_body(b, "teal", "cream", "teal_dark", "otter", "otter_dark")
    tail(b, "otter")
    for s in (1, -1):     # tiny round ears
        b.ball(head_point((s * .21, 0, .42)), Vector((.065, .045, .055)) * HEAD_SCALE, "otter_dark", 6, 3)
    head_ball(b, HEAD, (.3, .27, .27), 10, 7, skull)
    head_ball(b, (0, -.26, .13), (.12, .1, .075), 7, 4)
    b.build("body", root, c.material())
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
    b.ball((0,0,.40),(.106,.10,.105),"skin",8,4)
    head_ball(b, HEAD, (width,.22,height), 10, 7,
              lambda v: Vector((v.x*(jaw if v.z<-.1 else 1), v.y, v.z)))
    for s in (-1,1):
        b.ball(head_point((s*(width-.015),0,.19)), (.048,.042,.061), "skin", 6, 3)
    b.ball(head_point((0,-.22,.20)), (.036,.044,.044), "skin", 6, 3)

def human_legs(b, pants, shoes, baggy=False):
    for s in (-1,1):
        r=.099 if baggy else .084
        b.tube([(s*.08,.02,.15,r),(s*.15,-.23,.105,r),(s*.155,-.39,.08,r*.83)],
               pants, 7, 1)
        b.ball((s*.155,-.39,.075),(.092,.11,.067),lambda i,j: "cream" if i==2 else shoes,7,4)

def human_arms(b, sleeve, thick=.064, under=None):
    for s in (-1,1):
        b.tube([(s*.13,.015,.32,thick),(s*.225,-.10,.255,thick),(s*.165,-.33,.315,thick*.83)],
               sleeve if under is None else lambda i,j: sleeve if i==0 else under, 7, 2)
        b.ball((s*.165,-.33,.315), (.066,.075,.063), "skin", 7, 3)

def build_chad():
    root = new_root("frog")
    c=human_face("chad","smug","brown")
    b=Solid(c)
    body=[(.015,.145,.112),(.075,.168,.13),(.15,.14,.12),(.23,.18,.15),(.31,.224,.14),(.37,.19,.12),(.415,.10,.09)]
    b.loft([[(x,y+.026,z) for x,y in superellipse(w,d,2.55,10)] for z,w,d in body],
           lambda i,j:"iron" if i<2 else "skin")
    for s in (-1,1):
        b.ball((s*.094,-.087,.297),(.105,.085,.083),"skin",8,4)
        b.ball((s*.22,-.019,.303),(.085,.076,.083),"skin",7,4)
    human_arms(b,"skin",.084)
    human_legs(b,"iron","ink")
    human_head(b,.245,.255,1.04)
    # Colour the crew cut with a distinct cap of low-poly hair.
    # head_ball uses facial projection; a solid brown crown reads from all angles.
    b.ball(head_point((0,.015,.405)),(.208,.181,.115),"brown",10,5)
    head_tube(b,[(-.12,-.115,.42,.09),(-.04,-.135,.49,.083),(.055,-.118,.50,.065),(.145,-.09,.45,.029)],"brown",6,1,.8)
    b.build("body",root,c.material())
    return root

def fringe_lock(b, points, shade="yellow"):
    """Flattened, swept four-sided strands: wide at the root, razor-tapered at the end."""
    rings=[]
    for x,y,z,w,d in points:
        rings.append([head_point(q) for q in [(x-w,y,z),(x,y-d,z+.009),(x+w,y,z),(x,y+d,z-.009)]])
    b.loft(rings,lambda i,j: shade if j in (0,1) else "tan")

def build_skate():
    root = new_root("toucan")
    c=human_face("skate","sleepy","brown")
    # No painted helmet-like hair band; the real swept fringe supplies the silhouette.
    c.rect(0,113,128,15,"skin")
    b=Solid(c)
    critter_body(b,"ink","ink","metal","seat","skin",sleeve="metal",thin=1.08,baggy=True,foot="ink",layered=True)
    human_head(b,.217,.264,.79)
    # A continuous blond underlayer and individually shaped asymmetrical strands.
    b.ball(head_point((0,.005,.405)),(.192,.169,.105),"tan",9,5)
    locks=[
      [(-.15,-.065,.440,.033,.034),(-.184,-.145,.397,.034,.021),(-.211,-.180,.337,.019,.014),(-.214,-.198,.275,.002,.002)],
      [(-.111,-.075,.471,.041,.036),(-.143,-.172,.424,.037,.022),(-.166,-.224,.360,.019,.012),(-.197,-.237,.316,.002,.002)],
      [(-.067,-.065,.477,.042,.040),(-.108,-.184,.434,.038,.024),(-.127,-.231,.380,.020,.013),(-.170,-.242,.336,.002,.002)],
      [(-.025,-.064,.493,.039,.047),(-.047,-.192,.447,.038,.026),(-.068,-.230,.385,.020,.013),(-.109,-.248,.289,.002,.002)],
      [(.017,-.066,.492,.040,.043),(.004,-.193,.460,.036,.026),(-.010,-.226,.397,.018,.015),(-.053,-.240,.351,.002,.002)],
      [(.058,-.071,.480,.040,.041),(.032,-.184,.433,.039,.023),(.027,-.235,.365,.020,.015),(-.006,-.241,.315,.002,.002)],
      [(.102,-.065,.465,.037,.039),(.101,-.183,.428,.034,.024),(.084,-.227,.372,.018,.013),(.057,-.240,.345,.002,.002)],
      [(.142,-.048,.446,.038,.037),(.146,-.162,.401,.034,.022),(.167,-.218,.353,.020,.012),(.147,-.228,.281,.002,.002)],
      [(.179,-.006,.411,.034,.032),(.195,-.100,.373,.033,.022),(.204,-.166,.317,.017,.012),(.195,-.190,.250,.002,.002)],
      [(-.184,.004,.410,.027,.025),(-.208,-.056,.357,.029,.018),(-.202,-.119,.293,.002,.002)],
    ]
    for i,lock in enumerate(locks):
        fringe_lock(b,lock,"yellow" if i in (0,2,3,5,7,9) else "tan")
    # Backward cap: rounded crown sitting back on the hair, a curved bill and
    # a slim front opening that leaves the messy fringe visible.
    b.ball(head_point((0,.073,.443)),(.205,.185,.105),"ink",12,5)
    b.hull([(.148,.162,.733,.777),(.215,.166,.730,.773),(.292,.140,.724,.755),(.346,.086,.727,.750)],
           "iron",8,2.6)
    # b.hull is in world coordinates; the bill starts inside the crown.
    material=c.material()
    b.build("body",root,material)
    # Hair is a separate skinned-to-head accessory. It overlaps the scalp
    # and moves with the same driver transform, so delicate strand booleans
    # cannot destroy the body mesh.
    hair=Solid(c)
    # Full blond scalp underneath the rear-facing cap. The underlayer
    # follows the skull into the nape and wraps forward behind both ears.
    hair.ball(head_point((0,.115,.287)),(.165,.119,.155),"tan",12,6)
    for side in (-1,1):
        hair.ball(head_point((side*.154,.082,.304)),(.071,.104,.116),"tan",8,5)
    rear_locks = [
      [(-.155,.103,.423,.039,.039),(-.181,.151,.344,.039,.025),(-.191,.163,.247,.026,.016),(-.176,.177,.160,.002,.002)],
      [(-.107,.155,.422,.044,.037),(-.128,.218,.343,.043,.027),(-.135,.247,.220,.026,.018),(-.118,.230,.111,.002,.002)],
      [(-.055,.185,.422,.041,.039),(-.065,.233,.331,.046,.030),(-.073,.254,.218,.027,.018),(-.091,.222,.102,.002,.002)],
      [(0,.195,.423,.039,.038),(.008,.244,.341,.043,.027),(-.009,.258,.218,.029,.017),(.017,.215,.077,.002,.002)],
      [(.058,.173,.416,.043,.040),(.074,.232,.335,.042,.027),(.064,.254,.217,.026,.019),(.083,.224,.106,.002,.002)],
      [(.114,.142,.419,.043,.038),(.138,.208,.335,.041,.027),(.145,.230,.229,.026,.018),(.130,.223,.125,.002,.002)],
      [(.167,.085,.402,.034,.032),(.190,.139,.344,.039,.025),(.199,.161,.237,.022,.016),(.184,.177,.163,.002,.002)],
    ]
    for i,lock in enumerate(rear_locks):
        fringe_lock(hair,lock,"yellow" if i in (0,2,4,6) else "tan")
    # Joining closed overlapping hair strands (rather than boolean-fusing
    # their pointed ends) avoids tiny broken triangles at the scalp.
    parts=[]
    for bm in hair.shapes:
        mesh=bpy.data.meshes.new("hair_layer")
        bm.to_mesh(mesh); bm.free(); mesh.materials.append(material); mesh.shade_flat()
        obj=bpy.data.objects.new("hair_layer",mesh)
        root.users_collection[0].objects.link(obj); obj.parent=root; parts.append(obj)
    bpy.context.view_layer.update()
    for obj in bpy.context.view_layer.objects: obj.select_set(obj in parts)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    parts[0].name="hair_back"
    return root

def build_rivet():
    root = new_root("elf")
    c=human_face("rivet","smug","brown",True)
    b=Solid(c)
    critter_body(b,"cone","brown","iron","iron","skin",sleeve="cone",foot="brown")
    b.ball((0,-.075,.25),(.075,.07,.12),"cream",7,4)
    human_head(b,.24,.25,1.02)
    b.ball(head_point((0,.015,.405)),(.222,.19,.13),"pine_dark",10,5)
    b.ball(head_point((0,-.195,.403)),(.18,.125,.035),"pine_dark",9,3)
    b.ball(head_point((0,-.174,.45)),(.065,.034,.039),"cream",6,3)
    b.build("body",root,c.material())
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
           "elf": build_rivet, "toucan": build_skate, "sloth": build_sloth, "otter": build_otter}
# the skeleton is all thin bones and an open ribcage, which cost more triangles than a jumper
DRIVER_BUDGET = {"skeleton": (700, 1700), "frog": (700, 2400), "toucan": (700, 2400), "elf": (700, 2400)}
VEHICLES = {"kart": build_kart, "car": build_car, "truck": build_truck}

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
    export(root, "drivers", DRIVER_BUDGET.get(name, (700, 1150)))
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

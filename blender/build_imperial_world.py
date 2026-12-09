"""
Imperial College London & South Kensington (SW7) — High-Detail 3D Open-World Builder for Blender 5.x.
Constructs an authentic ~1.0km x 0.95km open world centered on Queen's Tower (0, 0):
  - Queen's Tower (87m Victorian Renaissance campanile with belfry bells & verdigris copper dome)
  - Queen's Lawn, Sherfield Building & Walkway, Central Library, City & Guilds Tower,
    Imperial Business School glass pavilion, SAF Building, Huxley & Blackett Labs,
    Royal School of Mines, Beit Quadrangle & Imperial College Union
  - Royal Albert Hall (84m elliptical crimson-brick rotunda, mosaic frieze & ribbed glass dome)
  - Royal College of Music & Hyde Park with the Golden Albert Memorial spire
  - Exhibition Road (iconic diagonal diamond-chequered granite shared-space promenade!)
  - Natural History Museum (190m striped terracotta facade + twin 58m Romanesque bell towers!)
  - Science Museum & Victoria & Albert Museum (with central Crown Dome Tower)
  - Queen's Gate, Prince Consort Rd, Imperial College Rd, Cromwell Rd & South Kensington Tube Station
  - Destructible street bollards, barriers & lamp posts + 6 Stunt Ramps + 15 Golden Imperial Crests

Outputs:
  - blender/imperial_south_kensington.blend
  - public/models/world_imperial.glb
  - public/data/world_manifest.json
"""

import os
import sys
import json
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from textures_imperial import generate_imperial_materials


def b2t(x, y, z):
    """Blender Z-up (x=E, y=N, z=Up) -> Three.js Y-up (x=E, y=Up, z=S=-N)."""
    return [round(float(x), 3), round(float(z), 3), round(float(-y), 3)]


class MeshBuilder:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")
        self.materials = []
        self.mat_idx = {}

    def _mi(self, mat):
        if mat.name not in self.mat_idx:
            self.mat_idx[mat.name] = len(self.materials)
            self.materials.append(mat)
        return self.mat_idx[mat.name]

    def _box_uv(self, faces, uv_scale=(0.08, 0.08), origin=(0.0, 0.0, 0.0)):
        sx, sy = uv_scale
        ox, oy, oz = origin
        for f in faces:
            n = f.normal
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for loop in f.loops:
                co = loop.vert.co
                lx, ly, lz = co.x - ox, co.y - oy, co.z - oz
                if az >= ax and az >= ay:
                    u, v = lx * sx, ly * sy
                elif ax >= ay:
                    u, v = ly * sx, lz * sy
                else:
                    u, v = lx * sx, lz * sy
                loop[self.uv_layer].uv = (u, v)

    def add_box(self, cx, cy, z0, sx, sy, sz, mat, uv_scale=(0.08, 0.08), rot_z=0.0, top_mat=None):
        mi = self._mi(mat)
        tmi = self._mi(top_mat) if top_mat else mi
        xf = (
            Matrix.Translation((cx, cy, z0 + sz * 0.5))
            @ Matrix.Rotation(rot_z, 4, 'Z')
            @ Matrix.Diagonal((sx, sy, sz, 1.0))
        )
        ret = bmesh.ops.create_cube(self.bm, size=1.0, matrix=xf)
        vset = set(ret["verts"])
        faces = [f for f in self.bm.faces if all(v in vset for v in f.verts)]
        for f in faces:
            f.material_index = tmi if f.normal.z > 0.7 else mi
        self._box_uv(faces, uv_scale=uv_scale, origin=(cx - sx * 0.5, cy - sy * 0.5, z0))
        return faces

    def add_pitched_roof(self, cx, cy, z0, sx, sy, ridge_h, mat, rot_z=0.0, hip=True):
        mi = self._mi(mat)
        hx, hy = sx * 0.5, sy * 0.5
        ix = min(hx * 0.38, ridge_h * 0.9) if hip else 0.0
        iy = min(hy * 0.38, ridge_h * 0.9) if hip else 0.0
        xf = Matrix.Translation((cx, cy, z0)) @ Matrix.Rotation(rot_z, 4, 'Z')
        bv = [self.bm.verts.new(xf @ Vector(p)) for p in [(-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0)]]
        tv = [self.bm.verts.new(xf @ Vector(p)) for p in [(-hx + ix, -hy + iy, ridge_h), (hx - ix, -hy + iy, ridge_h),
                                                           (hx - ix, hy - iy, ridge_h), (-hx + ix, hy - iy, ridge_h)]]
        faces = [self.bm.faces.new((bv[i], bv[(i + 1) % 4], tv[(i + 1) % 4], tv[i])) for i in range(4)]
        faces.append(self.bm.faces.new((tv[0], tv[1], tv[2], tv[3])))
        for f in faces:
            f.material_index = mi
        self._box_uv(faces, uv_scale=(0.14, 0.14), origin=(cx, cy, z0))
        return faces

    def add_elliptical_cylinder(self, cx, cy, z0, rx_bot, ry_bot, rx_top, ry_top, height, segs, mat, uv_scale=(0.06, 0.06), smooth=True, cap_ends=True):
        mi = self._mi(mat)
        xf = Matrix.Translation((cx, cy, z0 + height * 0.5)) @ Matrix.Diagonal((1.0, ry_bot / max(rx_bot, 1e-4), 1.0, 1.0))
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=cap_ends, cap_tris=False, segments=segs,
            radius1=rx_bot, radius2=rx_top, depth=height, matrix=xf
        )
        vset = set(ret["verts"])
        faces = [f for f in self.bm.faces if all(v in vset for v in f.verts)]
        circum = 2 * math.pi * (rx_bot + ry_bot) * 0.5
        for f in faces:
            f.material_index = mi
            f.smooth = smooth
            for loop in f.loops:
                co = loop.vert.co
                ang = math.atan2(co.y - cy, co.x - cx)
                u = (ang / (2 * math.pi) + 0.5) * circum * uv_scale[0]
                v = (co.z - z0) * uv_scale[1]
                loop[self.uv_layer].uv = (u, v)
        return faces

    def add_dome(self, cx, cy, z0, rx, ry, rz, segs, rings, mat, uv_scale=(0.08, 0.08)):
        """Add an architectural half-dome / cupola (Royal Albert Hall, Queen's Tower, V&A!)."""
        mi = self._mi(mat)
        ring_verts = []
        for r_i in range(rings):
            phi = (r_i / rings) * (math.pi * 0.48)
            cp, sp = math.cos(phi), math.sin(phi)
            row = []
            for s_i in range(segs):
                th = (s_i / segs) * (2 * math.pi)
                x = cx + rx * cp * math.cos(th)
                y = cy + ry * cp * math.sin(th)
                z = z0 + rz * sp
                row.append(self.bm.verts.new((x, y, z)))
            ring_verts.append(row)
        apex = self.bm.verts.new((cx, cy, z0 + rz))
        faces = []
        for r_i in range(rings - 1):
            for s_i in range(segs):
                ns = (s_i + 1) % segs
                faces.append(self.bm.faces.new((ring_verts[r_i][s_i], ring_verts[r_i][ns],
                                                ring_verts[r_i + 1][ns], ring_verts[r_i + 1][s_i])))
        top_row = ring_verts[-1]
        for s_i in range(segs):
            ns = (s_i + 1) % segs
            faces.append(self.bm.faces.new((top_row[s_i], top_row[ns], apex)))
        for f in faces:
            f.material_index = mi
            f.smooth = True
        self._box_uv(faces, uv_scale=uv_scale, origin=(cx, cy, z0))
        return faces

    def add_icosphere(self, cx, cy, cz, rx, ry, rz, subs, mat, smooth=True):
        mi = self._mi(mat)
        xf = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((rx, ry, rz, 1.0))
        ret = bmesh.ops.create_icosphere(self.bm, subdivisions=subs, radius=1.0, matrix=xf)
        vset = set(ret["verts"])
        faces = [f for f in self.bm.faces if all(v in vset for v in f.verts)]
        for f in faces:
            f.material_index = mi
            f.smooth = smooth
        self._box_uv(faces, uv_scale=(0.25, 0.25), origin=(cx, cy, cz))
        return faces

    def add_wedge_ramp(self, cx, cy, z0, w, l, h, rot_z, mat_body, mat_top):
        mi_b, mi_t = self._mi(mat_body), self._mi(mat_top)
        hw, hl = w * 0.5, l * 0.5
        xf = Matrix.Translation((cx, cy, z0)) @ Matrix.Rotation(rot_z, 4, 'Z')
        v0 = self.bm.verts.new(xf @ Vector((-hw, -hl, 0)))
        v1 = self.bm.verts.new(xf @ Vector((hw, -hl, 0)))
        v2 = self.bm.verts.new(xf @ Vector((hw, hl, 0)))
        v3 = self.bm.verts.new(xf @ Vector((-hw, hl, 0)))
        v4 = self.bm.verts.new(xf @ Vector((hw, hl, h)))
        v5 = self.bm.verts.new(xf @ Vector((-hw, hl, h)))
        f_slope = self.bm.faces.new((v0, v1, v4, v5))
        f_back = self.bm.faces.new((v2, v3, v5, v4))
        f_l = self.bm.faces.new((v3, v0, v5))
        f_r = self.bm.faces.new((v1, v2, v4))
        f_slope.material_index = mi_t
        for f in (f_back, f_l, f_r):
            f.material_index = mi_b
        self._box_uv([f_slope, f_back, f_l, f_r], uv_scale=(0.25, 0.25), origin=(cx, cy, z0))

    def add_leaf_card(self, cx, cy, cz, w, h, rot_z, tilt_x, mat):
        """Add a UV-mapped (0..1) organic foliage card for photorealistic alpha-cutout trees!"""
        mi = self._mi(mat)
        hw, hh = w * 0.5, h * 0.5
        xf = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rot_z, 4, 'Z') @ Matrix.Rotation(tilt_x, 4, 'X')
        v0 = self.bm.verts.new(xf @ Vector((-hw, 0, -hh)))
        v1 = self.bm.verts.new(xf @ Vector((hw, 0, -hh)))
        v2 = self.bm.verts.new(xf @ Vector((hw, 0, hh)))
        v3 = self.bm.verts.new(xf @ Vector((-hw, 0, hh)))
        f = self.bm.faces.new((v0, v1, v2, v3))
        f.material_index = mi
        uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
        for loop, uv in zip(f.loops, uvs):
            loop[self.uv_layer].uv = uv
        return f

    def add_tilted_branch(self, x0, y0, z0, dx, dy, dz, r_bot, r_top, mat):
        """Add an angled tapered tree branch cylinder from (x0,y0,z0) by (dx,dy,dz)."""
        mi = self._mi(mat)
        v = Vector((dx, dy, dz))
        length = v.length
        if length < 0.05:
            return
        quat = Vector((0, 0, 1)).rotation_difference(v.normalized())
        mid = Vector((x0 + dx * 0.5, y0 + dy * 0.5, z0 + dz * 0.5))
        xf = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=6,
            radius1=r_bot, radius2=r_top, depth=length, matrix=xf
        )
        vset = set(ret["verts"])
        faces = [f for f in self.bm.faces if all(vt in vset for vt in f.verts)]
        for f in faces:
            f.material_index = mi
            f.smooth = True
        self._box_uv(faces, uv_scale=(0.35, 0.35), origin=(x0, y0, z0))

    def add_gable_roof(self, cx, cy, z0, sx, sy, ridge_h, wall_mat, roof_mat, ridge_along_y=True):
        """Build a true architectural pitched roof with matching triangular gable walls (NO flat grey slab!)."""
        mi_w, mi_r = self._mi(wall_mat), self._mi(roof_mat)
        hx, hy = sx * 0.5, sy * 0.5
        if ridge_along_y:
            v0 = self.bm.verts.new((cx - hx, cy - hy, z0))
            v1 = self.bm.verts.new((cx + hx, cy - hy, z0))
            v2 = self.bm.verts.new((cx + hx, cy + hy, z0))
            v3 = self.bm.verts.new((cx - hx, cy + hy, z0))
            r0 = self.bm.verts.new((cx, cy - hy, z0 + ridge_h))
            r1 = self.bm.verts.new((cx, cy + hy, z0 + ridge_h))
            f_front = self.bm.faces.new((v0, v1, r0))
            f_back = self.bm.faces.new((v2, v3, r1))
            f_sl1 = self.bm.faces.new((v1, v2, r1, r0))
            f_sl2 = self.bm.faces.new((v3, v0, r0, r1))
        else:
            v0 = self.bm.verts.new((cx - hx, cy - hy, z0))
            v1 = self.bm.verts.new((cx + hx, cy - hy, z0))
            v2 = self.bm.verts.new((cx + hx, cy + hy, z0))
            v3 = self.bm.verts.new((cx - hx, cy + hy, z0))
            r0 = self.bm.verts.new((cx - hx, cy, z0 + ridge_h))
            r1 = self.bm.verts.new((cx + hx, cy, z0 + ridge_h))
            f_front = self.bm.faces.new((v3, v0, r0))
            f_back = self.bm.faces.new((v1, v2, r1))
            f_sl1 = self.bm.faces.new((v0, v1, r1, r0))
            f_sl2 = self.bm.faces.new((v2, v3, r0, r1))
        for f in (f_front, f_back):
            f.material_index = mi_w
        for f in (f_sl1, f_sl2):
            f.material_index = mi_r
        self._box_uv([f_front, f_back], uv_scale=(0.06, 0.06), origin=(cx, cy, z0))
        self._box_uv([f_sl1, f_sl2], uv_scale=(0.14, 0.14), origin=(cx, cy, z0))

    def add_curved_segment(self, p0, p1, r0, r1, mat, segs=8):
        """Connect two 3D points with a smooth tapered organic bone / iron rib cylinder!"""
        v = Vector(p1) - Vector(p0)
        length = v.length
        if length < 0.03:
            return
        mi = self._mi(mat)
        quat = Vector((0, 0, 1)).rotation_difference(v.normalized())
        mid = (Vector(p0) + Vector(p1)) * 0.5
        xf = Matrix.Translation(mid) @ quat.to_matrix().to_4x4()
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=True, cap_tris=False, segments=segs,
            radius1=r0, radius2=r1, depth=length, matrix=xf
        )
        vset = set(ret["verts"])
        faces = [f for f in self.bm.faces if all(vt in vset for vt in f.verts)]
        for f in faces:
            f.material_index = mi
            f.smooth = True
        self._box_uv(faces, uv_scale=(0.45, 0.45), origin=p0)

    def finalize(self, col):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in self.materials:
            mesh.materials.append(m)
        obj = bpy.data.objects.new(self.name, mesh)
        col.objects.link(obj)
        return obj


def add_collider(manifest, cx, cy, z0, sx, sy, sz, tag="building"):
    manifest["colliders"].append({
        "minX": round(cx - sx * 0.5, 2), "maxX": round(cx + sx * 0.5, 2),
        "minY": round(z0, 2), "maxY": round(z0 + sz, 2),
        "minZ": round(-(cy + sy * 0.5), 2), "maxZ": round(-(cy - sy * 0.5), 2),
        "tag": tag,
    })


def build_lush_london_tree(mb, mats, x, y, z=0.0, scale=1.0, seed=0):
    """Photorealistic Branched London Plane Tree with Alpha-Cutout Multi-Leaf Canopy Cards!"""
    rng = random.Random(seed)
    th = 3.8 * scale
    tr = 0.28 * scale
    # Mottled London Plane trunk
    mb.add_elliptical_cylinder(x, y, z, tr * 1.4, tr * 1.4, tr * 0.72, tr * 0.72, th, 8, mats["tree_bark"], uv_scale=(0.4, 0.25))
    # 4 natural forked primary boughs
    bough_tips = []
    for i in range(4):
        ang = i * (math.pi * 0.5) + rng.uniform(-0.35, 0.35)
        spread = rng.uniform(1.8, 2.8) * scale
        rise = rng.uniform(2.0, 3.0) * scale
        bx, by = math.cos(ang) * spread, math.sin(ang) * spread
        mb.add_tilted_branch(x, y, z + th * 0.85, bx, by, rise, tr * 0.62, tr * 0.24, mats["tree_bark"])
        bough_tips.append((x + bx, y + by, z + th * 0.85 + rise))
    # Central upper crown leader
    bough_tips.append((x, y, z + th + 3.0 * scale))

    # Crossed organic alpha-cutout leaf cards at every bough tip + crown center (15 cards total!)
    for idx, (cx, cy, cz) in enumerate(bough_tips):
        cw = rng.uniform(3.8, 5.2) * scale
        ch = cw * rng.uniform(0.85, 1.08)
        base_rot = rng.uniform(0, math.pi)
        for k in range(3):
            rz = base_rot + k * (math.pi / 3.0) + rng.uniform(-0.18, 0.18)
            tx = rng.uniform(-0.42, 0.42)
            mb.add_leaf_card(cx, cy, cz + rng.uniform(-0.3, 0.4) * scale, cw, ch, rz, tx, mats["leaf_foliage"])


def add_rooftop_hvac(mb, mats, cx, cy, z0, sx, sy, seed=0):
    """Add realistic Imperial rooftop chiller units, ducts & lift penthouses."""
    rng = random.Random(seed)
    mb.add_box(cx - sx * 0.22, cy + sy * 0.15, z0, min(9.0, sx * 0.28), min(7.0, sy * 0.24), 3.0, mats["portland_stone"])
    for i in range(3):
        ux = cx + rng.uniform(-sx * 0.32, sx * 0.32)
        uy = cy + rng.uniform(-sy * 0.32, sy * 0.32)
        mb.add_box(ux, uy, z0, rng.uniform(2.2, 4.2), rng.uniform(1.8, 3.0), rng.uniform(1.3, 2.2), mats["hvac_metal"])


def add_rooftop_chimneys(mb, mats, cx, cy, z0, sx, sy):
    """Add classic Victorian/Edwardian brick chimney stacks with terracotta chimney pots."""
    long_x = sx >= sy
    span = sx if long_x else sy
    count = max(2, min(6, int(span / 24.0)))
    for i in range(count):
        off = -span * 0.38 + (i / max(1, count - 1)) * (span * 0.76)
        x = cx + off if long_x else cx
        y = cy if long_x else cy + off
        mb.add_box(x, y, z0, 2.4, 1.3, 2.8, mats["beit_brick"], uv_scale=(0.2, 0.2))
        mb.add_box(x, y, z0 + 2.8, 2.6, 1.5, 0.28, mats["portland_stone"])
        for p in (-0.7, 0.0, 0.7):
            mb.add_elliptical_cylinder(x + p, y, z0 + 3.08, 0.18, 0.18, 0.14, 0.14, 0.65, 6, mats["terracotta_pot"])


def add_building_relief(mb, mats, cx, cy, z0, sx, sy, sz, trim_mat=None, pilasters=True, parapet=True):
    """Add sculpted 3D ground plinth, horizontal cornice bands, corner pilasters & roof parapet!"""
    tm = trim_mat or mats["portland_stone"]
    # Ground-floor projecting stone plinth (grounds the facade physically!)
    mb.add_box(cx, cy, z0, sx + 0.75, sy + 0.75, 1.45, tm, uv_scale=(0.12, 0.12))
    # First-floor string course belt
    if sz > 10.0:
        mb.add_box(cx, cy, z0 + 4.4, sx + 0.55, sy + 0.55, 0.48, tm, uv_scale=(0.12, 0.12))
    # Projecting top eaves cornice
    mb.add_box(cx, cy, z0 + sz - 0.65, sx + 1.15, sy + 1.15, 0.72, tm, uv_scale=(0.12, 0.12))
    # Rooftop parapet walls
    if parapet:
        mb.add_box(cx, cy, z0 + sz + 0.05, sx + 0.45, sy + 0.45, 0.85, tm, uv_scale=(0.12, 0.12))
    # Vertical corner & mid-facade pilasters to eliminate flat rectangular silhouettes
    if pilasters:
        hx, hy = sx * 0.5, sy * 0.5
        for px in (-hx, hx):
            for py in (-hy, hy):
                mb.add_box(cx + px, cy + py, z0, 1.15, 1.15, sz, tm, uv_scale=(0.12, 0.12))
        if sx > 52.0:
            for side in (-hy, hy):
                mb.add_box(cx, cy + side, z0, 1.10, 0.85, sz, tm, uv_scale=(0.12, 0.12))
        if sy > 52.0:
            for side in (-hx, hx):
                mb.add_box(cx + side, cy, z0, 0.85, 1.10, sz, tm, uv_scale=(0.12, 0.12))


def build_railings_line(mb, mats, x0, y0, x1, y1, z=0.18, pier_step=16.0):
    """Ornate London Victorian cast-iron railings on Portland stone dwarf wall with stone piers!"""
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy)
    if length < 1.0:
        return
    ang = math.atan2(dy, dx)
    cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
    # Low Portland stone kerb wall + top/bottom cast-iron rails
    mb.add_box(cx, cy, z, length, 0.34, 0.44, mats["portland_stone"], rot_z=ang)
    mb.add_box(cx, cy, z + 1.55, length, 0.10, 0.08, mats["cast_iron"], rot_z=ang)
    mb.add_box(cx, cy, z + 0.58, length, 0.08, 0.06, mats["cast_iron"], rot_z=ang)
    # Regular iron pickets & monumental stone piers
    n_p = max(2, int(length / 1.35))
    ux, uy = dx / length, dy / length
    for i in range(n_p + 1):
        d = (i / n_p) * length
        px, py = x0 + ux * d, y0 + uy * d
        if i == 0 or i == n_p or (d % pier_step < 1.35):
            mb.add_box(px, py, z, 0.62, 0.62, 1.85, mats["portland_stone"])
            mb.add_box(px, py, z + 1.85, 0.72, 0.72, 0.22, mats["portland_stone"])
        else:
            mb.add_box(px, py, z + 0.44, 0.05, 0.05, 1.24, mats["cast_iron"])


def build_tfl_bus_shelter(mb, mats, x, y, z=0.18, rot_z=0.0):
    """Authentic London TfL Glass Bus Shelter with Glowing Ad Panel, Bench & Red Roundel Stop Flag!"""
    c, s = math.cos(rot_z), math.sin(rot_z)
    # Dark steel roof canopy + twin vertical frame posts + glass back wall
    mb.add_box(x, y, z + 2.45, 4.4, 1.65, 0.14, mats["cast_iron"], rot_z=rot_z)
    mb.add_box(x - s * 0.68, y + c * 0.68, z + 0.15, 4.1, 0.08, 2.30, mats["imperial_glass"], rot_z=rot_z)
    for sx_p in (-2.05, 0.2, 2.05):
        mb.add_box(x + c * sx_p - s * 0.65, y + s * sx_p + c * 0.65, z, 0.12, 0.12, 2.50, mats["cast_iron"], rot_z=rot_z)
    # Glowing illuminated Museum/Imperial ad panel on left end!
    mb.add_box(x - c * 2.05, y - s * 2.05, z + 0.25, 0.24, 1.45, 2.15, mats["cast_iron"], rot_z=rot_z)
    mb.add_box(x - c * 2.18, y - s * 2.18, z + 0.40, 0.06, 1.25, 1.85, mats["ad_panel"], rot_z=rot_z, uv_scale=(0.8, 0.54))
    # Bench & Red TfL Bus Stop Flag post
    mb.add_box(x + c * 0.2 - s * 0.36, y + s * 0.2 + c * 0.36, z + 0.48, 2.2, 0.42, 0.10, mats["ramp_wood"], rot_z=rot_z)
    px, py = x + c * 2.85, y + s * 2.85
    mb.add_elliptical_cylinder(px, py, z, 0.07, 0.07, 0.07, 0.07, 3.2, 8, mats["chrome_steel"])
    mb.add_box(px, py, z + 2.65, 0.58, 0.10, 0.68, mats["tfl_red"], rot_z=rot_z)
    mb.add_box(px, py, z + 2.95, 0.60, 0.12, 0.16, mats["white_paint"], rot_z=rot_z)


def build_postbox(mb, mats, x, y, z=0.18):
    """Iconic Red Royal Mail Cylindrical Pillar Postbox!"""
    mb.add_elliptical_cylinder(x, y, z, 0.34, 0.34, 0.34, 0.34, 0.32, 12, mats["cast_iron"])
    mb.add_elliptical_cylinder(x, y, z + 0.32, 0.29, 0.29, 0.29, 0.29, 1.15, 12, mats["tfl_red"])
    mb.add_dome(x, y, z + 1.45, 0.33, 0.33, 0.18, 12, 4, mats["tfl_red"])


def build_bench_and_bin(mb, mats, x, y, z=0.18, rot_z=0.0):
    """Detailed Slatted London Timber Park Bench with Wrought-Iron Armrests & Westminster Litter Bin."""
    c, s = math.cos(rot_z), math.sin(rot_z)
    # 3 distinct slatted wooden seat planks + 2 backrest planks
    for sy_off in (-0.16, 0.0, 0.16):
        mb.add_box(x - s * sy_off, y + c * sy_off, z + 0.44, 1.88, 0.12, 0.055, mats["ramp_wood"], rot_z=rot_z)
    for sz_off in (0.64, 0.80):
        mb.add_box(x - s * 0.24, y + c * 0.24, z + sz_off, 1.88, 0.06, 0.12, mats["ramp_wood"], rot_z=rot_z)
    for lx in (-0.82, 0.82):
        mb.add_box(x + c * lx, y + s * lx, z, 0.09, 0.54, 0.46, mats["cast_iron"], rot_z=rot_z)
        mb.add_box(x + c * lx - s * 0.04, y + s * lx + c * 0.04, z + 0.62, 0.08, 0.48, 0.06, mats["cast_iron"], rot_z=rot_z)
        mb.add_box(x + c * lx - s * 0.24, y + s * lx + c * 0.24, z + 0.44, 0.08, 0.08, 0.46, mats["cast_iron"], rot_z=rot_z)
    # Cylindrical black Westminster litter bin beside bench
    mb.add_elliptical_cylinder(x + c * 1.48, y + s * 1.48, z, 0.24, 0.24, 0.26, 0.26, 0.92, 10, mats["cast_iron"])
    mb.add_elliptical_cylinder(x + c * 1.48, y + s * 1.48, z + 0.88, 0.27, 0.27, 0.27, 0.27, 0.06, 10, mats["gold"])


def build_cafe_terrace(mb, mats, x, y, z=0.18, count=4, along_x=True):
    """Detailed South Kensington Bistro Tables, Sculpted Chairs, Espresso Cups & Cream Parasols!"""
    for i in range(count):
        tx = x + (i * 4.2 if along_x else 0.0)
        ty = y + (0.0 if along_x else i * 4.2)
        mb.add_elliptical_cylinder(tx, ty, z, 0.24, 0.24, 0.06, 0.06, 0.08, 10, mats["cast_iron"])
        mb.add_elliptical_cylinder(tx, ty, z + 0.08, 0.05, 0.05, 0.05, 0.05, 0.68, 8, mats["cast_iron"])
        mb.add_elliptical_cylinder(tx, ty, z + 0.75, 0.56, 0.56, 0.56, 0.56, 0.05, 14, mats["white_paint"])
        # Twin ceramic espresso cups & saucers on table!
        for cx_c in (-0.22, 0.22):
            mb.add_elliptical_cylinder(tx + cx_c, ty + 0.14, z + 0.80, 0.08, 0.08, 0.08, 0.08, 0.02, 8, mats["white_paint"])
            mb.add_elliptical_cylinder(tx + cx_c, ty + 0.14, z + 0.82, 0.045, 0.045, 0.05, 0.05, 0.08, 8, mats["white_paint"])
        # Two sculpted Parisian-style South Ken bistro chairs flanking each table!
        for side in (-0.92, 0.92):
            chx = tx + (side if along_x else 0.0)
            chy = ty + (0.0 if along_x else side)
            mb.add_box(chx, chy, z + 0.44, 0.44, 0.44, 0.05, mats["ramp_wood"])
            mb.add_box(chx + (side * 0.20 if along_x else 0), chy + (0 if along_x else side * 0.20), z + 0.66, 0.05 if along_x else 0.42, 0.42 if along_x else 0.05, 0.42, mats["cast_iron"])
            for lx in (-0.18, 0.18):
                for ly in (-0.18, 0.18):
                    mb.add_box(chx + lx, chy + ly, z, 0.04, 0.04, 0.44, mats["cast_iron"])
        mb.add_elliptical_cylinder(tx, ty, z + 0.78, 0.032, 0.032, 0.032, 0.032, 1.85, 6, mats["ramp_wood"])
        mb.add_dome(tx, ty, z + 2.35, 1.38, 1.38, 0.36, 12, 3, mats["white_paint"])


def build_santander_dock(mb, mats, x, y, z=0.18, rot_z=0.0):
    """Iconic London Santander Cycles (Boris Bikes!) Docking Station!"""
    c, s = math.cos(rot_z), math.sin(rot_z)
    # Blue payment totem kiosk
    mb.add_box(x - c * 4.5, y - s * 4.5, z, 0.55, 0.45, 2.15, mats["tfl_blue"], rot_z=rot_z)
    # Row of 7 gleaming red London rental bikes on docks
    for i in range(7):
        off = -3.0 + i * 1.15
        bx, by = x + c * off, y + s * off
        mb.add_box(bx, by, z, 0.22, 0.55, 0.72, mats["cast_iron"], rot_z=rot_z)
        mb.add_box(bx, by + 0.35 * c, z + 0.45, 0.14, 1.35, 0.52, mats["tfl_red"], rot_z=rot_z)
        mb.add_box(bx, by - 0.15 * c, z + 0.86, 0.52, 0.10, 0.08, mats["chrome_steel"], rot_z=rot_z)


def build_lamp(mb, mats, manifest, x, y, z=0.18, modern_exhibition=False, banner_idx=0):
    h = 9.2 if modern_exhibition else 6.4
    if modern_exhibition:
        mb.add_elliptical_cylinder(x, y, z, 0.16, 0.16, 0.08, 0.08, h, 8, mats["chrome_steel"])
        mb.add_box(x, y, z + h - 0.1, 0.9, 0.25, 0.14, mats["chrome_steel"])
        mb.add_box(x, y, z + h - 0.2, 0.75, 0.20, 0.12, mats["lamp_glow"])
        # Iconic hanging Exhibition Road museum banner flags!
        bmat = mats["imperial_blue"] if banner_idx % 2 == 0 else mats["banner_burgundy"]
        side = 0.62 if x < 165 else -0.62
        mb.add_box(x + side, y, z + 4.4, 0.92, 0.08, 2.45, bmat)
    else:
        mb.add_elliptical_cylinder(x, y, z, 0.24, 0.24, 0.16, 0.16, 1.1, 8, mats["cast_iron"])
        mb.add_elliptical_cylinder(x, y, z + 1.1, 0.10, 0.10, 0.07, 0.07, h - 1.1, 8, mats["cast_iron"])
        mb.add_elliptical_cylinder(x, y, z + h, 0.18, 0.18, 0.26, 0.26, 0.55, 6, mats["lamp_glow"])
        mb.add_elliptical_cylinder(x, y, z + h + 0.55, 0.30, 0.30, 0.04, 0.04, 0.22, 6, mats["cast_iron"])
    manifest["streetLights"].append({"pos": b2t(x, y, z + h + 0.2), "color": "#ffd08a" if not modern_exhibition else "#e8f0ff"})


def build_queens_tower_and_campus(mb, mats, manifest):
    """
    HERO CENTERPIECE: Imperial College London South Kensington Campus!
    Queen's Tower (87m tall!), Queen's Lawn, Sherfield Building, Central Library,
    City & Guilds Tower, Imperial Business School, SAF Building, Huxley & Blackett,
    Royal School of Mines, and Beit Quadrangle!
    """
    # ---- 1. QUEEN'S TOWER (87m Victorian Renaissance Campanile at X = 0, Y = +8) ----
    qx, qy = 0.0, 8.0
    # Stepped Portland stone plinth & base pavilion (with sculptural arched bays)
    mb.add_box(qx, qy, 0.0, 15.0, 15.0, 4.5, mats["portland_stone"], uv_scale=(0.10, 0.10))
    mb.add_box(qx, qy, 4.5, 13.0, 13.0, 14.5, mats["edwardian_stone_facade"], uv_scale=(1.0 / 13.0, 1.0 / 14.5))
    mb.add_box(qx, qy, 19.0, 14.0, 14.0, 1.4, mats["portland_stone"])
    # Main soaring Portland stone shaft (19m -> 52m) with corner pilasters!
    mb.add_box(qx, qy, 20.4, 11.2, 11.2, 31.6, mats["portland_stone"], uv_scale=(0.10, 0.09))
    for px in (-5.4, 5.4):
        for py in (-5.4, 5.4):
            mb.add_box(qx + px, qy + py, 20.4, 1.3, 1.3, 32.0, mats["portland_stone"])
    # Deep vertical Renaissance window recesses on all 4 sides of shaft
    for side in (-5.65, 5.65):
        mb.add_box(qx, qy + side, 26.0, 3.2, 0.4, 18.0, mats["imperial_glass"])
        mb.add_box(qx + side, qy, 26.0, 0.4, 3.2, 18.0, mats["imperial_glass"])
    # Ornate cantilevered viewing gallery & balustrade (52m)
    mb.add_box(qx, qy, 52.0, 13.4, 13.4, 2.0, mats["portland_stone"])
    # Open Belfry Pavilion housing the Alexandra Peal of 10 bells (54m -> 66m)!
    for px in (-4.4, 4.4):
        for py in (-4.4, 4.4):
            mb.add_box(qx + px, qy + py, 54.0, 2.2, 2.2, 12.0, mats["portland_stone"])
            # 4 Victorian corner tourelles capped with miniature green copper domes!
            mb.add_elliptical_cylinder(qx + px * 1.12, qy + py * 1.12, 66.0, 1.15, 1.15, 1.05, 1.05, 3.5, 10, mats["portland_stone"])
            mb.add_dome(qx + px * 1.12, qy + py * 1.12, 69.5, 1.15, 1.15, 2.2, 10, 4, mats["verdigris_copper"])
    # Glowing belfry chamber + golden bell silhouette
    mb.add_box(qx, qy, 54.0, 6.2, 6.2, 11.5, mats["pub_glow"])
    mb.add_box(qx, qy, 66.0, 12.2, 12.2, 2.2, mats["portland_stone"])
    # Octagonal Drum + Iconic Verdigris Green Copper Cupola Dome + Gilded Finial (68m -> 87m!)
    mb.add_elliptical_cylinder(qx, qy, 68.2, 5.4, 5.4, 5.2, 5.2, 5.5, 12, mats["portland_stone"], uv_scale=(0.12, 0.12))
    mb.add_dome(qx, qy, 73.7, 5.4, 5.4, 8.8, 16, 7, mats["verdigris_copper"])
    mb.add_elliptical_cylinder(qx, qy, 82.0, 1.2, 1.2, 0.9, 0.9, 2.8, 10, mats["portland_stone"])
    mb.add_elliptical_cylinder(qx, qy, 84.8, 0.45, 0.45, 0.06, 0.06, 3.0, 8, mats["gold"])
    add_collider(manifest, qx, qy, 0.0, 15.6, 15.6, 87.0, tag="queens_tower")
    manifest["streetLights"].append({"pos": b2t(qx, qy, 60.0), "color": "#ffd278"})

    # ---- 2. QUEEN'S LAWN (Lush central campus green!) ----
    mb.add_box(0.0, 18.0, 0.10, 108.0, 112.0, 0.16, mats["lawn"], uv_scale=(0.06, 0.06))
    # Cross campus Yorkstone promenades around Queen's Tower
    mb.add_box(0.0, 8.0, 0.20, 26.0, 118.0, 0.08, mats["yorkstone"], uv_scale=(0.14, 0.14))
    mb.add_box(0.0, 8.0, 0.20, 116.0, 16.0, 0.08, mats["yorkstone"], uv_scale=(0.14, 0.14))
    for i, (tx, ty) in enumerate([(-34, 48), (34, 48), (-34, -22), (34, -22), (-42, 18), (42, 18)]):
        build_lush_london_tree(mb, mats, tx, ty, z=0.22, scale=1.25, seed=200 + i)

    # ---- 3. SHERFIELD BUILDING & GREAT HALL (West of Queen's Lawn: X = -96, Y = +32) ----
    mod_uv = (1.0 / 16.0, 1.0 / 13.6)
    mb.add_box(-96.0, 32.0, 0.0, 42.0, 92.0, 22.0, mats["imperial_modern"], uv_scale=mod_uv, top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, -96.0, 32.0, 0.0, 42.0, 92.0, 22.0)
    # Raised concrete Sherfield Walkway overhang facing Queen's Lawn!
    mb.add_box(-68.0, 32.0, 4.6, 16.0, 86.0, 1.1, mats["portland_stone"])
    for wy in range(-6, 72, 14):
        mb.add_elliptical_cylinder(-62.0, wy, 0.0, 0.42, 0.42, 0.42, 0.42, 4.7, 8, mats["portland_stone"])
    add_rooftop_hvac(mb, mats, -96.0, 32.0, 22.0, 42.0, 92.0, seed=1)
    add_collider(manifest, -96.0, 32.0, 0.0, 43.0, 93.0, 23.0, tag="sherfield")

    # ---- 4. ABDUS SALAM CENTRAL LIBRARY (South-West of Queen's Lawn: X = -72, Y = -28) ----
    mb.add_box(-72.0, -28.0, 0.0, 56.0, 22.0, 19.0, mats["imperial_modern"], uv_scale=mod_uv, top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, -72.0, -28.0, 0.0, 56.0, 22.0, 19.0)
    add_rooftop_hvac(mb, mats, -72.0, -28.0, 19.9, 52.0, 18.0, seed=2)
    add_collider(manifest, -72.0, -28.0, 0.0, 57.0, 23.0, 20.0, tag="library")

    # ---- 5. CITY & GUILDS BUILDING + MECHANICAL ENGINEERING 14-STOREY TOWER (East of Queen's Lawn!) ----
    # Low academic engineering wing + iconic 54m tall Mechanical Engineering skyscraper!
    mb.add_box(106.0, 28.0, 0.0, 54.0, 82.0, 20.0, mats["imperial_modern"], uv_scale=mod_uv, top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, 106.0, 28.0, 0.0, 54.0, 82.0, 20.0)
    mb.add_box(96.0, 12.0, 20.0, 24.0, 48.0, 34.0, mats["imperial_modern"], uv_scale=mod_uv, top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, 96.0, 12.0, 20.0, 24.0, 48.0, 34.0)
    add_rooftop_hvac(mb, mats, 96.0, 12.0, 55.4, 22.0, 44.0, seed=3)
    add_collider(manifest, 106.0, 28.0, 0.0, 55.0, 83.0, 55.0, tag="city_guilds")

    # ---- 6. IMPERIAL BUSINESS SCHOOL (Norman Foster Blue Glass Drum + Main Entrance Sign! X = 122, Y = -32) ----
    mb.add_elliptical_cylinder(122.0, -32.0, 0.0, 18.0, 18.0, 18.0, 18.0, 18.5, 24, mats["imperial_glass"], uv_scale=(0.06, 0.06))
    mb.add_elliptical_cylinder(122.0, -32.0, 18.5, 18.6, 18.6, 18.2, 18.2, 1.0, 24, mats["chrome_steel"])
    # Illuminated "IMPERIAL" Royal Blue Portal Arch spanning Imperial College Rd entrance!
    mb.add_box(144.0, -49.0, 0.0, 2.2, 2.2, 7.2, mats["chrome_steel"])
    mb.add_box(144.0, -67.0, 0.0, 2.2, 2.2, 7.2, mats["chrome_steel"])
    mb.add_box(144.0, -58.0, 6.8, 2.8, 21.0, 1.6, mats["imperial_blue"])
    add_collider(manifest, 122.0, -32.0, 0.0, 35.0, 35.0, 20.0, tag="business_school")

    # ---- 7. ROYAL SCHOOL OF MINES (Aston Webb, North Campus fronting Prince Consort Rd: X = +46, Y = +104) ----
    mb.add_box(46.0, 104.0, 0.0, 118.0, 34.0, 21.0, mats["edwardian_stone_facade"], uv_scale=(1.0 / 16.0, 1.0 / 14.0), top_mat=mats["slate_roof"])
    add_building_relief(mb, mats, 46.0, 104.0, 0.0, 118.0, 34.0, 21.0, parapet=False)
    mb.add_pitched_roof(46.0, 104.0, 21.0, 117.0, 33.0, 3.8, mats["slate_roof"], hip=True)
    # Grand Edwardian Baroque Central Arch Portico & Twin Green Copper Cupolas!
    mb.add_box(46.0, 122.5, 0.0, 26.0, 5.0, 17.0, mats["portland_stone"])
    for cx_d in (28.0, 64.0):
        mb.add_elliptical_cylinder(cx_d, 118.0, 21.0, 4.2, 4.2, 4.0, 4.0, 4.5, 12, mats["portland_stone"])
        mb.add_dome(cx_d, 118.0, 25.5, 4.2, 4.2, 5.2, 12, 5, mats["verdigris_copper"])
    add_collider(manifest, 46.0, 104.0, 0.0, 120.0, 38.0, 28.0, tag="rsm")

    # ---- 8. SOUTH OF IMPERIAL COLLEGE ROAD: Sir Alexander Fleming (SAF), Huxley, Blackett & Skempton ----
    # SAF Building (Modern Glass & Brick Atrium: X = -92, Y = -92)
    mb.add_box(-92.0, -92.0, 0.0, 66.0, 38.0, 22.0, mats["imperial_glass"], uv_scale=(1.0 / 16.0, 1.0 / 14.0), top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, -92.0, -92.0, 0.0, 66.0, 38.0, 22.0, trim_mat=mats["chrome_steel"])
    add_collider(manifest, -92.0, -92.0, 0.0, 67.0, 39.0, 23.0, tag="saf_building")

    # Huxley Building (Maths & Computing) + Blackett Physics Lab along Queen's Gate!
    mb.add_box(-142.0, -142.0, 0.0, 44.0, 74.0, 28.0, mats["imperial_modern"], uv_scale=mod_uv, top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, -142.0, -142.0, 0.0, 44.0, 74.0, 28.0)
    add_rooftop_hvac(mb, mats, -142.0, -142.0, 28.9, 40.0, 68.0, seed=4)
    add_collider(manifest, -142.0, -142.0, 0.0, 45.0, 75.0, 29.0, tag="huxley_blackett")

    # Skempton Civil Engineering & Dyson Building facing Exhibition Rd!
    mb.add_box(86.0, -96.0, 0.0, 96.0, 38.0, 24.0, mats["imperial_modern"], uv_scale=mod_uv, top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, 86.0, -96.0, 0.0, 96.0, 38.0, 24.0)
    add_rooftop_hvac(mb, mats, 86.0, -96.0, 24.9, 90.0, 32.0, seed=5)
    add_collider(manifest, 86.0, -96.0, 0.0, 97.0, 39.0, 25.0, tag="skempton")

    # ---- 9. BEIT QUADRANGLE & IMPERIAL COLLEGE UNION (North of Prince Consort Rd: X = -102, Y = +186) ----
    # Edwardian Red-Brick Quad with a DRIVABLE/WALKABLE Central Archway into Beit Quad!
    bq_uv = (1.0 / 14.5, 1.0 / 13.5)
    # South wing split for central arch (arch X in [-109, -95], height 6.4m clear!)
    mb.add_box(-128.0, 155.0, 0.0, 38.0, 14.0, 19.0, mats["beit_brick"], uv_scale=bq_uv, top_mat=mats["slate_roof"])
    mb.add_box(-76.0, 155.0, 0.0, 38.0, 14.0, 19.0, mats["beit_brick"], uv_scale=bq_uv, top_mat=mats["slate_roof"])
    mb.add_box(-102.0, 155.0, 6.4, 16.0, 14.4, 14.6, mats["beit_brick"], uv_scale=bq_uv)
    mb.add_box(-102.0, 147.8, 6.2, 16.0, 0.5, 1.1, mats["portland_stone"])
    add_collider(manifest, -128.0, 155.0, 0.0, 38.5, 14.5, 20.0, tag="beit_quad")
    add_collider(manifest, -76.0, 155.0, 0.0, 38.5, 14.5, 20.0, tag="beit_quad")
    # West, East, North wings enclosing Beit Quad courtyard!
    mb.add_box(-140.0, 190.0, 0.0, 14.0, 64.0, 19.0, mats["beit_brick"], uv_scale=bq_uv, top_mat=mats["slate_roof"])
    mb.add_box(-64.0, 190.0, 0.0, 14.0, 64.0, 19.0, mats["beit_brick"], uv_scale=bq_uv, top_mat=mats["slate_roof"])
    mb.add_box(-102.0, 218.0, 0.0, 88.0, 14.0, 20.0, mats["beit_brick"], uv_scale=bq_uv, top_mat=mats["slate_roof"])
    mb.add_pitched_roof(-102.0, 218.0, 20.0, 87.0, 13.5, 3.0, mats["slate_roof"], hip=True)
    add_collider(manifest, -140.0, 190.0, 0.0, 14.5, 64.5, 20.0, tag="beit_quad")
    add_collider(manifest, -64.0, 190.0, 0.0, 14.5, 64.5, 20.0, tag="beit_quad")
    add_collider(manifest, -102.0, 218.0, 0.0, 88.5, 14.5, 23.0, tag="beit_quad")
    # Illuminated glowing Imperial College Union Bar entrance in Beit Quad North Wing!
    mb.add_box(-102.0, 210.8, 3.6, 14.0, 1.8, 0.35, mats["cafe_awning"])
    mb.add_box(-102.0, 210.8, 4.1, 11.0, 0.4, 0.75, mats["pub_glow"])
    # Beit Quad lawn & Union Bar warm lights!
    mb.add_box(-102.0, 188.0, 0.12, 54.0, 42.0, 0.14, mats["lawn"], uv_scale=(0.08, 0.08))
    manifest["streetLights"].append({"pos": b2t(-102.0, 188.0, 7.0), "color": "#ffbb66"})
    manifest["unionBar"] = {"pos": b2t(-102.0, 207.5, 0.2), "radius": 8.0}
    manifest["queensTowerLift"] = {"ground": b2t(0.0, -2.5, 0.22), "roof": b2t(0.0, 13.0, 54.2)}
    # City & Guilds Rooftop Helipad ("H") on 55m Mechanical Engineering Tower!
    mb.add_elliptical_cylinder(96.0, 12.0, 55.45, 9.5, 9.5, 9.5, 9.5, 0.22, 24, mats["asphalt"])
    mb.add_box(96.0 - 2.4, 12.0, 55.68, 0.85, 6.2, 0.06, mats["yellow_line"])
    mb.add_box(96.0 + 2.4, 12.0, 55.68, 0.85, 6.2, 0.06, mats["yellow_line"])
    mb.add_box(96.0, 12.0, 55.68, 5.2, 0.85, 0.06, mats["yellow_line"])

    # ---- 10. ROYAL COLLEGE OF MUSIC (North of Prince Consort Rd: X = +28, Y = +186) ----
    mb.add_box(28.0, 186.0, 0.0, 88.0, 34.0, 22.0, mats["beit_brick"], uv_scale=bq_uv, top_mat=mats["slate_roof"])
    mb.add_pitched_roof(28.0, 186.0, 22.0, 87.0, 33.0, 4.5, mats["slate_roof"], hip=True)
    # Twin Victorian turret spires on the Royal College of Music
    for tx_rcm in (-12.0, 68.0):
        mb.add_elliptical_cylinder(tx_rcm, 170.0, 22.0, 4.2, 4.2, 4.0, 4.0, 6.0, 10, mats["portland_stone"])
        mb.add_elliptical_cylinder(tx_rcm, 170.0, 28.0, 4.2, 4.2, 0.2, 0.2, 9.0, 10, mats["slate_roof"])
    add_collider(manifest, 28.0, 186.0, 0.0, 89.0, 35.0, 34.0, tag="rcm")


def build_royal_albert_hall_and_hyde_park(mb, mats, manifest):
    """
    MONUMENTAL NORTHERN LANDMARKS:
      - Royal Albert Hall (84m x 72m elliptical crimson brick rotunda, mosaic frieze & ribbed glass dome!)
      - Hyde Park & Kensington Gardens + The 54m Golden Albert Memorial Spire!
    """
    rx, ry = -32.0, 298.0
    # ---- ENTERABLE ROYAL ALBERT HALL CONCERT ARENA! ----
    # Open South Entrance Archway + Hollow Ring Rotunda Wall + Grand Circular Arena Floor & Velvet Seating Tiers!
    mb.add_elliptical_cylinder(rx, ry, 0.08, 45.5, 39.0, 45.5, 39.0, 0.14, 36, mats["portland_stone"])
    # Build 20 exterior/interior segmented rotunda bays leaving the South Portico bay WIDE OPEN (12m drive-in arch)!
    n_seg = 20
    for si in range(n_seg):
        a0 = (si / n_seg) * (2 * math.pi)
        a1 = ((si + 1) / n_seg) * (2 * math.pi)
        am = (a0 + a1) * 0.5
        # Open South Entrance Archway centered at angle -pi/2 (facing Prince Consort Rd / Imperial!)
        ang_diff = abs(((am + math.pi * 0.5 + math.pi) % (2 * math.pi)) - math.pi)
        is_door = ang_diff < 0.24
        px = rx + 40.2 * math.cos(am)
        py = ry + 34.2 * math.sin(am)
        seg_w = 2 * math.pi * 38.0 / n_seg + 1.2
        rot_wall = am + math.pi * 0.5
        if is_door:
            # Lintels ABOVE the open 8.5m drive-in portico arch!
            mb.add_box(px, py, 8.6, seg_w, 4.4, 14.2, mats["rah_facade"], uv_scale=(0.05, 0.05), rot_z=rot_wall)
        else:
            mb.add_box(px, py, 0.2, seg_w, 4.4, 22.6, mats["rah_facade"], uv_scale=(0.05, 0.05), rot_z=rot_wall)
            # Curved crimson Victorian seating tier inside the hollow concert hall!
            ix = rx + 31.5 * math.cos(am)
            iy = ry + 26.8 * math.sin(am)
            mb.add_box(ix, iy, 0.2, seg_w * 0.85, 7.5, 3.8, mats["banner_burgundy"], rot_z=rot_wall)
            add_collider(manifest, px, py, 0.0, 9.0, 9.0, 26.0, tag="royal_albert_hall")
    # Polished concert arena center floor & Sculpted Multi-Tiered Royal Albert Hall Grand Pipe Organ!
    mb.add_elliptical_cylinder(rx, ry, 0.20, 27.0, 22.5, 27.0, 22.5, 0.06, 28, mats["ramp_wood"])
    mb.add_box(rx, ry + 20.5, 0.25, 22.0, 8.8, 1.8, mats["portland_stone"])
    # Dark Victorian mahogany organ casework + tiered choir balcony plinth
    mb.add_box(rx, ry + 24.8, 2.0, 16.4, 2.6, 3.6, mats["banner_burgundy"])
    mb.add_box(rx, ry + 25.0, 5.6, 15.8, 2.2, 8.2, mats["ramp_wood"])
    mb.add_box(rx, ry + 24.6, 13.6, 16.6, 2.8, 0.85, mats["gold"])
    # 17 Graduated Gilded Organ Pipes in symmetrical Victorian cathedral arch formation!
    for pi in range(-8, 9):
        px_o = rx + pi * 0.90
        arch_h = 8.4 - abs(pi) * 0.42 + (1.8 if abs(pi) in (0, 4, 8) else 0.0)
        prad = 0.30 if abs(pi) in (0, 4, 8) else 0.22
        mb.add_elliptical_cylinder(px_o, ry + 23.85, 5.2, prad, prad, prad * 0.96, prad * 0.96, arch_h, 8, mats["gold"])
        mb.add_elliptical_cylinder(px_o, ry + 23.85, 5.2 + arch_h, prad, prad, 0.04, 0.04, 0.75, 8, mats["gold"])
    # Ornate dark console & gilded side pilasters framing the grand organ
    mb.add_box(rx, ry + 22.8, 2.0, 3.6, 1.6, 1.4, mats["cast_iron"])
    for sx_o in (-7.6, -3.6, 3.6, 7.6):
        mb.add_box(rx + sx_o, ry + 23.6, 2.0, 0.72, 1.2, 11.8, mats["portland_stone"])
    # Iconic Cream-and-Gold "Triumph of Arts and Sciences" Mosaic Frieze Band (HOLLOW so ribbed glass dome shines inside!)
    mb.add_elliptical_cylinder(rx, ry, 22.7, 43.2, 36.8, 43.2, 36.8, 3.6, 36, mats["rah_frieze"], uv_scale=(0.05, 0.28), cap_ends=False)
    # Upper Terracotta Attics & Cornice Parapet (HOLLOW!)
    mb.add_elliptical_cylinder(rx, ry, 26.3, 43.8, 37.4, 43.0, 36.6, 2.8, 36, mats["portland_stone"], cap_ends=False)
    # Iconic Elliptical Wrought-Iron & Illuminated Glass Dome + 16 Real 3D Structural Meridian Ribs!
    mb.add_dome(rx, ry, 29.0, 41.2, 34.8, 13.5, 32, 8, mats["rah_dome_glass"], uv_scale=(0.06, 0.06))
    for rib_i in range(16):
        th = (rib_i / 16.0) * (2 * math.pi)
        pts = []
        for k in range(6):
            phi = (k / 5.0) * (math.pi * 0.45)
            pts.append((rx + 41.5 * math.cos(phi) * math.cos(th), ry + 35.1 * math.cos(phi) * math.sin(th), 29.0 + 13.7 * math.sin(phi)))
        for k in range(5):
            mb.add_curved_segment(pts[k], pts[k + 1], 0.28, 0.24, mats["cast_iron"], segs=6)
    mb.add_elliptical_cylinder(rx, ry, 42.0, 4.8, 4.0, 4.2, 3.5, 3.2, 16, mats["portland_stone"])
    mb.add_dome(rx, ry, 45.0, 4.2, 3.5, 2.5, 12, 4, mats["gold"])
    # North & South Classical Entrance Porticoes (South Portico is OPEN drive-through arch!)
    mb.add_box(rx, ry + 38.5, 0.0, 26.0, 7.5, 11.5, mats["portland_stone"])
    mb.add_gable_roof(rx, ry + 38.5, 11.5, 26.8, 8.2, 3.4, mats["portland_stone"], mats["slate_roof"], ridge_along_y=True)
    # Open South Portico Columns + Overhead Pediment Canopy (clear 12m gap in center!)
    mb.add_box(rx, ry - 38.5, 8.4, 26.0, 7.5, 3.2, mats["portland_stone"])
    mb.add_gable_roof(rx, ry - 38.5, 11.6, 26.8, 8.2, 3.4, mats["portland_stone"], mats["slate_roof"], ridge_along_y=True)
    for cx_c in (-11.0, -7.2, 7.2, 11.0):
        mb.add_elliptical_cylinder(rx + cx_c, ry - 41.8, 0.0, 0.72, 0.72, 0.65, 0.65, 8.6, 10, mats["portland_stone"])
        mb.add_elliptical_cylinder(rx + cx_c, ry + 42.2, 0.0, 0.65, 0.65, 0.58, 0.58, 11.2, 10, mats["portland_stone"])
    manifest["streetLights"].append({"pos": b2t(rx, ry, 18.0), "color": "#ffda88"})
    manifest["streetLights"].append({"pos": b2t(rx, ry + 42.0, 10.0), "color": "#ffca72"})
    manifest["streetLights"].append({"pos": b2t(rx, ry - 42.0, 10.0), "color": "#ffca72"})

    # Flanking Mansion Blocks along Kensington Gore (Albert Court & Royal Geographical Society!)
    mb.add_box(-132.0, 304.0, 0.0, 56.0, 74.0, 26.0, mats["beit_brick"], uv_scale=(1.0 / 15.0, 1.0 / 14.0), top_mat=mats["slate_roof"])
    add_building_relief(mb, mats, -132.0, 304.0, 0.0, 56.0, 74.0, 26.0, parapet=False)
    mb.add_pitched_roof(-132.0, 304.0, 26.0, 55.0, 73.0, 3.5, mats["slate_roof"], hip=True)
    add_rooftop_chimneys(mb, mats, -132.0, 304.0, 28.5, 55.0, 73.0)
    add_collider(manifest, -132.0, 304.0, 0.0, 57.0, 75.0, 30.0, tag="albert_court")

    mb.add_box(92.0, 302.0, 0.0, 76.0, 72.0, 24.0, mats["beit_brick"], uv_scale=(1.0 / 15.0, 1.0 / 14.0), top_mat=mats["slate_roof"])
    add_building_relief(mb, mats, 92.0, 302.0, 0.0, 76.0, 72.0, 24.0, parapet=False)
    mb.add_pitched_roof(92.0, 302.0, 24.0, 75.0, 71.0, 3.5, mats["slate_roof"], hip=True)
    add_rooftop_chimneys(mb, mats, 92.0, 302.0, 26.5, 75.0, 71.0)
    add_collider(manifest, 92.0, 302.0, 0.0, 77.0, 73.0, 28.0, tag="rgs_mansion")

    # ---- HYDE PARK & KENSINGTON GARDENS (North of Kensington Gore: Y in [392, 540]) ----
    mb.add_box(0.0, 468.0, 0.08, 920.0, 152.0, 0.16, mats["lawn"], uv_scale=(0.03, 0.03))
    # Ornate Victorian Hyde Park Cast-Iron Railings along Kensington Gore (with grand gap for Albert Memorial!)
    build_railings_line(mb, mats, -380.0, 392.0, -54.0, 392.0, z=0.20, pier_step=28.0)
    build_railings_line(mb, mats, -10.0, 392.0, 380.0, 392.0, z=0.20, pier_step=28.0)
    # Grand Hyde Park Broad Walk promenade + Hyde Park Helipad (for Flyable Helicopter!)
    mb.add_box(-32.0, 445.0, 0.20, 34.0, 106.0, 0.08, mats["yorkstone"], uv_scale=(0.12, 0.12))
    hx_hp, hy_hp = -78.0, 418.0
    mb.add_elliptical_cylinder(hx_hp, hy_hp, 0.20, 11.5, 11.5, 11.5, 11.5, 0.14, 28, mats["asphalt"])
    mb.add_elliptical_cylinder(hx_hp, hy_hp, 0.34, 9.8, 9.8, 9.8, 9.8, 0.03, 28, mats["yellow_line"])
    mb.add_elliptical_cylinder(hx_hp, hy_hp, 0.36, 9.0, 9.0, 9.0, 9.0, 0.03, 28, mats["asphalt"])
    mb.add_box(hx_hp - 2.6, hy_hp, 0.38, 0.9, 6.8, 0.04, mats["yellow_line"])
    mb.add_box(hx_hp + 2.6, hy_hp, 0.38, 0.9, 6.8, 0.04, mats["yellow_line"])
    mb.add_box(hx_hp, hy_hp, 0.38, 5.6, 0.9, 0.04, mats["yellow_line"])
    manifest["helipads"] = [
        {"name": "Hyde Park Helipad", "pos": b2t(hx_hp, hy_hp, 0.40)},
        {"name": "City & Guilds Rooftop Helipad", "pos": b2t(96.0, 12.0, 55.75)},
    ]
    # ---- THE GOLDEN ALBERT MEMORIAL (54m Neo-Gothic Spire directly opposite Royal Albert Hall!) ----
    ax, ay = -32.0, 452.0
    mb.add_box(ax, ay, 0.2, 26.0, 26.0, 3.5, mats["portland_stone"])
    mb.add_box(ax, ay, 3.7, 16.0, 16.0, 4.5, mats["portland_stone"])
    for px in (-4.8, 4.8):
        for py in (-4.8, 4.8):
            mb.add_elliptical_cylinder(ax + px, ay + py, 8.2, 0.85, 0.85, 0.75, 0.75, 14.0, 8, mats["portland_stone"])
    mb.add_box(ax, ay, 8.2, 3.6, 3.6, 5.5, mats["gold"])
    mb.add_pitched_roof(ax, ay, 22.2, 12.5, 12.5, 8.0, mats["gold"], hip=True)
    mb.add_elliptical_cylinder(ax, ay, 29.5, 3.8, 3.8, 0.25, 0.25, 24.5, 8, mats["gold"])
    add_collider(manifest, ax, ay, 0.0, 26.5, 26.5, 54.0, tag="albert_memorial")

    # Dense Multi-Row Royal Park Woodland Trees across Hyde Park!
    for i, tx in enumerate(range(-380, 400, 24)):
        if abs(tx - ax) < 24:
            continue
        build_lush_london_tree(mb, mats, tx, 408.0 + (i % 3) * 12.0, z=0.22, scale=1.45 + (i % 2) * 0.22, seed=400 + i)
        build_lush_london_tree(mb, mats, tx + 11, 460.0 + (i % 2) * 18.0, z=0.22, scale=1.68, seed=460 + i)
        if i % 2 == 0:
            build_lush_london_tree(mb, mats, tx - 6, 515.0 + (i % 3) * 16.0, z=0.22, scale=1.85, seed=520 + i)


def build_museum_quarter(mb, mats, manifest):
    """
    SOUTH KENSINGTON MUSEUM QUARTER:
      - Natural History Museum (190m Waterhouse Romanesque Terracotta Cathedral + Twin 58m Bell Towers!)
      - Science Museum (Monumental Portland Stone Colonnade on Exhibition Rd)
      - Victoria & Albert Museum (Ornate Red-Brick/Terracotta + Central Crown Dome Tower)
      - South Kensington Tube Station & Queen's Gate White Stucco Mansions!
    """
    # ---- 1. NATURAL HISTORY MUSEUM + ENTERABLE HINTZE HALL (WITH SUSPENDED BLUE WHALE SKELETON!) ----
    nx, ny = 12.0, -218.0
    nhm_uv = (1.0 / 18.0, 1.0 / 16.0)
    mb.add_box(nx, -274.0, 0.12, 220.0, 40.0, 0.16, mats["lawn"], uv_scale=(0.06, 0.06))
    # Grand Yorkstone approach walkway straight into Hintze Hall!
    mb.add_box(nx, -264.0, 0.21, 18.0, 62.0, 0.08, mats["yorkstone"], uv_scale=(0.14, 0.14))
    for i, tx in enumerate(range(-82, 110, 26)):
        if abs(tx - nx) < 18:
            continue
        build_lush_london_tree(mb, mats, tx, -278.0, z=0.22, scale=1.35, seed=600 + i)

    # Cast-iron Victorian museum railings along Cromwell Rd front gardens (open at central entrance!)
    build_railings_line(mb, mats, -96.0, -294.0, 0.0, -294.0, z=0.20, pier_step=20.0)
    build_railings_line(mb, mats, 24.0, -294.0, 122.0, -294.0, z=0.20, pier_step=20.0)
    # Split East & West Museum Wings leaving an OPEN 24m-wide enterable Hintze Hall Atrium in the center!
    mb.add_box(nx - 58.0, ny, 0.0, 82.0, 48.0, 22.0, mats["nhm_terracotta"], uv_scale=nhm_uv, top_mat=mats["slate_roof"])
    mb.add_box(nx + 58.0, ny, 0.0, 82.0, 48.0, 22.0, mats["nhm_terracotta"], uv_scale=nhm_uv, top_mat=mats["slate_roof"])
    add_building_relief(mb, mats, nx - 58.0, ny, 0.0, 82.0, 48.0, 22.0, parapet=False)
    add_building_relief(mb, mats, nx + 58.0, ny, 0.0, 82.0, 48.0, 22.0, parapet=False)
    mb.add_pitched_roof(nx - 58.0, ny, 22.0, 81.0, 47.0, 7.5, mats["slate_roof"], hip=True)
    mb.add_pitched_roof(nx + 58.0, ny, 22.0, 81.0, 47.0, 7.5, mats["slate_roof"], hip=True)

    # HINTZE HALL INTERIOR (Enterable grand Romanesque hall X in [-4, +28], Y in [-242, -172]!)
    mb.add_box(nx, ny + 48.0, 0.0, 152.0, 22.0, 22.0, mats["nhm_terracotta"], uv_scale=nhm_uv, top_mat=mats["slate_roof"])
    mb.add_box(nx, ny + 12.0, 18.0, 36.0, 72.0, 4.0, mats["portland_stone"])
    mb.add_gable_roof(nx, ny + 12.0, 22.0, 36.0, 72.0, 7.5, mats["nhm_terracotta"], mats["slate_roof"], ridge_along_y=True)
    # Warm polished limestone museum floor & twin interior Romanesque colonnades!
    mb.add_box(nx, ny + 6.0, 0.14, 34.0, 68.0, 0.14, mats["portland_stone"], uv_scale=(0.14, 0.14))
    for cy_h in range(-232, -182, 10):
        mb.add_elliptical_cylinder(nx - 12.5, cy_h, 0.25, 0.65, 0.65, 0.58, 0.58, 17.5, 10, mats["portland_stone"])
        mb.add_elliptical_cylinder(nx + 12.5, cy_h, 0.25, 0.65, 0.65, 0.58, 0.58, 17.5, 10, mats["portland_stone"])
        # Romanesque arch lintels bridging colonnade bays
        mb.add_box(nx - 12.5, cy_h + 5.0, 16.5, 1.2, 10.0, 1.5, mats["portland_stone"])
        mb.add_box(nx + 12.5, cy_h + 5.0, 16.5, 1.2, 10.0, 1.5, mats["portland_stone"])
    # Grand Rear Museum Staircase & Darwin Statue Plinth!
    for st in range(6):
        mb.add_box(nx, ny + 32.0 + st * 1.1, 0.25 + st * 0.45, 14.0, 1.2, 0.45, mats["portland_stone"])

    # SCULPTED ORGANIC 25-METER SUSPENDED BLUE WHALE SKELETON ("HOPE") HANGING IN HINTZE HALL!!
    bone = mats["ivory_bone"]
    spine_pts = []
    for seg in range(21):
        t = seg / 20.0
        wy = (ny - 13.5) + t * 27.0
        # Graceful diving S-curve: skull tilts down over entrance, back arches up, tail sweeps gracefully!
        wz = 7.4 + math.sin(t * math.pi) * 3.1 - (1.0 - t) * 1.1 + math.sin(t * math.pi * 2.0) * 0.35
        spine_pts.append((nx, wy, wz))
    for seg in range(20):
        t = seg / 19.0
        r0 = 0.42 * (1.0 - t * 0.72) + 0.10
        r1 = 0.42 * (1.0 - ((seg + 1) / 20.0) * 0.72) + 0.10
        mb.add_curved_segment(spine_pts[seg], spine_pts[seg + 1], r0, r1, bone, segs=10)
        # Dorsal neural spine fin on every vertebra
        px, py, pz = spine_pts[seg]
        mb.add_curved_segment((px, py, pz + r0 * 0.6), (px, py + 0.35, pz + r0 * 0.6 + 0.75 * (1.0 - t * 0.6)), 0.12, 0.04, bone, segs=6)
        # 12 Pairs of Smooth 3-Segment Sweeping Curved Ivory Ribs!
        if 2 <= seg <= 13:
            rib_t = (seg - 2.0) / 11.0
            span = 0.75 + 2.55 * math.sin(rib_t * math.pi)
            drop = 1.0 + 2.35 * math.sin(rib_t * math.pi)
            for side in (-1, 1):
                p0 = (px, py, pz - 0.12)
                p1 = (px + side * span * 0.72, py - 0.25, pz - drop * 0.28)
                p2 = (px + side * span * 1.04, py - 0.55, pz - drop * 0.72)
                p3 = (px + side * span * 0.64, py - 0.85, pz - drop * 1.05)
                mb.add_curved_segment(p0, p1, 0.13, 0.11, bone, segs=7)
                mb.add_curved_segment(p1, p2, 0.11, 0.09, bone, segs=7)
                mb.add_curved_segment(p2, p3, 0.09, 0.05, bone, segs=7)
    # Sculpted Tapered Whale Skull Rostrum & Sweeping Curved Mandibles (Lower Jaws)!
    head_p = spine_pts[0]
    mb.add_curved_segment((head_p[0], head_p[1], head_p[2] + 0.15), (head_p[0], head_p[1] - 5.4, head_p[2] - 1.35), 1.05, 0.22, bone, segs=10)
    for side in (-1, 1):
        # Curved arched baleen mandible jawbones meeting at chin tip!
        j0 = (head_p[0] + side * 0.92, head_p[1] + 0.2, head_p[2] - 0.45)
        j1 = (head_p[0] + side * 1.38, head_p[1] - 2.6, head_p[2] - 1.45)
        j2 = (head_p[0] + side * 0.18, head_p[1] - 5.6, head_p[2] - 1.85)
        mb.add_curved_segment(j0, j1, 0.22, 0.18, bone, segs=8)
        mb.add_curved_segment(j1, j2, 0.18, 0.11, bone, segs=8)
        # Sculpted Pectoral Flippers sweeping gracefully downward!
        fl0 = (nx + side * 1.65, ny - 9.8, 7.3)
        fl1 = (nx + side * 3.85, ny - 8.2, 5.6)
        mb.add_curved_segment(fl0, fl1, 0.32, 0.12, bone, segs=7)
    # Sweeping Tail Flukes at Rear!
    tail_p = spine_pts[-1]
    for side in (-1, 1):
        mb.add_curved_segment(tail_p, (tail_p[0] + side * 2.85, tail_p[1] + 1.35, tail_p[2] + 0.45), 0.24, 0.06, bone, segs=7)
    # Thin Dark Steel Suspension Cables holding Hope from Hintze Hall vaulted ceiling!
    for idx_c in (2, 8, 14, 19):
        cp = spine_pts[idx_c]
        mb.add_curved_segment(cp, (cp[0], cp[1], 18.0), 0.03, 0.03, mats["cast_iron"], segs=5)

    manifest["streetLights"].append({"pos": b2t(nx, ny, 14.0), "color": "#ffe2aa"})
    manifest["streetLights"].append({"pos": b2t(nx, ny + 18.0, 14.0), "color": "#ffd896"})

    # Grand Central Cathedral Entrance Gable ABOVE the open 10m arch — Proper Triangular Terracotta Pediment + Rose Medallion!
    mb.add_box(nx, ny - 26.0, 10.5, 32.0, 14.0, 19.5, mats["nhm_terracotta"], uv_scale=nhm_uv)
    mb.add_gable_roof(nx, ny - 26.0, 30.0, 33.0, 15.0, 11.5, mats["nhm_terracotta"], mats["slate_roof"], ridge_along_y=True)
    # Carved Romanesque Rose Window Medallion & Stone Arch Molding above open archway!
    mb.add_elliptical_cylinder(nx, ny - 33.2, 33.5, 3.2, 0.45, 3.2, 0.45, 0.5, 16, mats["portland_stone"])
    mb.add_box(nx, ny - 33.3, 10.2, 16.0, 1.0, 1.4, mats["portland_stone"])
    for tx_off in (-16.5, 16.5):
        mb.add_box(nx + tx_off, ny - 24.0, 0.0, 11.5, 11.5, 44.0, mats["nhm_terracotta"], uv_scale=nhm_uv)
        mb.add_box(nx + tx_off, ny - 24.0, 43.2, 12.6, 12.6, 1.2, mats["portland_stone"])
        mb.add_elliptical_cylinder(nx + tx_off, ny - 24.0, 44.4, 6.2, 6.2, 0.25, 0.25, 15.0, 4, mats["slate_roof"])
    for cx_off in (-94.0, 94.0):
        mb.add_box(nx + cx_off, ny - 4.0, 0.0, 18.0, 56.0, 28.0, mats["nhm_terracotta"], uv_scale=nhm_uv)
        add_building_relief(mb, mats, nx + cx_off, ny - 4.0, 0.0, 18.0, 56.0, 28.0, parapet=False)
        mb.add_pitched_roof(nx + cx_off, ny - 4.0, 28.0, 19.0, 57.0, 9.5, mats["slate_roof"], hip=True)
    # Separate Left, Right & Rear colliders so the central Hintze Hall entrance is COMPLETELY OPEN!
    add_collider(manifest, nx - 59.0, ny + 4.0, 0.0, 84.0, 68.0, 58.0, tag="nhm")
    add_collider(manifest, nx + 59.0, ny + 4.0, 0.0, 84.0, 68.0, 58.0, tag="nhm")
    add_collider(manifest, nx, ny + 48.0, 0.0, 154.0, 24.0, 24.0, tag="nhm")
    manifest["streetLights"].append({"pos": b2t(nx, ny - 36.0, 11.0), "color": "#ffd284"})

    # ---- 2. SCIENCE MUSEUM (East of Exhibition Rd: X = +258, Y = -88) ----
    smx, smy = 258.0, -88.0
    mb.add_box(smx, smy, 0.0, 134.0, 98.0, 24.0, mats["edwardian_stone_facade"], uv_scale=(1.0 / 16.0, 1.0 / 14.0), top_mat=mats["portland_stone"])
    add_building_relief(mb, mats, smx, smy, 0.0, 134.0, 98.0, 24.0)
    # Monumental Classical Colonnade Columns fronting Exhibition Road!
    for cy_col in range(-124, -48, 12):
        mb.add_elliptical_cylinder(189.0, cy_col, 0.0, 1.1, 1.1, 0.95, 0.95, 18.0, 12, mats["portland_stone"])
    mb.add_box(189.0, smy, 18.0, 4.0, 88.0, 2.4, mats["portland_stone"])
    add_collider(manifest, smx, smy, 0.0, 140.0, 100.0, 26.0, tag="science_museum")

    # ---- 3. VICTORIA & ALBERT MUSEUM (East of Exhibition Rd, facing Cromwell Rd: X = +262, Y = -225) ----
    vx, vy = 262.0, -225.0
    mb.add_box(vx, vy, 0.0, 140.0, 116.0, 23.0, mats["beit_brick"], uv_scale=(1.0 / 16.0, 1.0 / 14.0), top_mat=mats["slate_roof"])
    add_building_relief(mb, mats, vx, vy, 0.0, 140.0, 116.0, 23.0, parapet=False)
    mb.add_pitched_roof(vx, vy, 23.0, 139.0, 115.0, 5.0, mats["slate_roof"], hip=True)
    # V&A Iconic Central Imperial Crown Dome Tower (52m tall overlooking Cromwell Rd!)
    mb.add_box(vx, vy - 54.0, 0.0, 22.0, 18.0, 32.0, mats["portland_stone"], uv_scale=(0.10, 0.10))
    mb.add_elliptical_cylinder(vx, vy - 54.0, 32.0, 7.5, 7.5, 6.8, 6.8, 7.5, 12, mats["portland_stone"])
    mb.add_dome(vx, vy - 54.0, 39.5, 7.0, 7.0, 9.5, 12, 6, mats["portland_stone"])
    mb.add_elliptical_cylinder(vx, vy - 54.0, 48.8, 1.2, 1.2, 0.1, 0.1, 4.5, 8, mats["gold"])
    add_collider(manifest, vx, vy, 0.0, 142.0, 120.0, 52.0, tag="va_museum")

    # ---- 4. ENTERABLE "SOUTH KEN CUSTOMS" RESPRAY & MOD GARAGE + PRINCE'S GARDENS (East of Exhibition Rd!) ----
    # Authentic industrial London Mews Mod Garage right off Exhibition Road (X = +194, Y = +8)!
    gx, gy = 194.0, 8.0
    mb.add_box(gx, gy, 0.14, 24.0, 18.0, 0.12, mats["asphalt"], uv_scale=(0.15, 0.15))
    # Industrial workshop brick + concrete dado walls (NO apartment windows!)
    mb.add_box(gx, gy + 9.2, 0.0, 24.0, 1.2, 7.2, mats["garage_brick"], uv_scale=(0.12, 0.14))
    mb.add_box(gx, gy - 9.2, 0.0, 24.0, 1.2, 7.2, mats["garage_brick"], uv_scale=(0.12, 0.14))
    mb.add_box(gx + 11.8, gy, 0.0, 1.4, 19.6, 7.2, mats["garage_brick"], uv_scale=(0.12, 0.14))
    # Steel front jamb pillars & partially rolled-up galvanized steel roller shutter door!
    mb.add_box(gx - 11.8, gy + 8.6, 0.0, 1.4, 2.2, 7.2, mats["garage_brick"], uv_scale=(0.12, 0.14))
    mb.add_box(gx - 11.8, gy - 8.6, 0.0, 1.4, 2.2, 7.2, mats["garage_brick"], uv_scale=(0.12, 0.14))
    mb.add_box(gx - 11.4, gy, 4.35, 0.35, 15.4, 1.55, mats["roller_shutter"], uv_scale=(0.18, 0.45))
    mb.add_box(gx, gy, 7.0, 25.4, 20.4, 1.2, mats["portland_stone"])
    # Sleek Neon Cyan & Gold "SOUTH KEN CUSTOMS" Fascia Sign + Workshop Interior Details!
    mb.add_box(gx - 12.1, gy, 5.75, 1.4, 19.6, 1.75, mats["cast_iron"])
    mb.add_box(gx - 12.85, gy, 6.10, 0.25, 14.5, 0.85, mats["imperial_blue"])
    mb.add_box(gx - 12.85, gy, 5.25, 0.25, 12.5, 0.30, mats["pub_glow"])
    # Twin Red Hydraulic Lift Posts + Overhead Workshop LED Strip Lights + Tool Chest & Tyre Stacks!
    for ly_p in (gy - 3.8, gy + 3.8):
        mb.add_box(gx + 2.0, ly_p, 0.25, 0.52, 0.52, 4.4, mats["tfl_red"])
        mb.add_box(gx + 2.0, ly_p, 0.25, 0.95, 0.95, 0.12, mats["cast_iron"])
    for lx_s in (gx - 5.0, gx + 1.5, gx + 7.5):
        mb.add_box(lx_s, gy, 6.72, 0.45, 10.5, 0.18, mats["lamp_glow"])
    mb.add_box(gx + 9.8, gy + 5.8, 0.26, 1.2, 2.8, 1.25, mats["tfl_red"])
    mb.add_box(gx + 9.8, gy + 5.8, 1.52, 1.25, 2.85, 0.08, mats["chrome_steel"])
    for tz in range(4):
        mb.add_elliptical_cylinder(gx + 9.6, gy - 6.0, 0.26 + tz * 0.34, 0.44, 0.44, 0.44, 0.44, 0.30, 12, mats["cast_iron"])
        mb.add_elliptical_cylinder(gx + 8.3, gy - 6.6, 0.26 + tz * 0.34, 0.44, 0.44, 0.44, 0.44, 0.30, 12, mats["cast_iron"])
    # Side & rear wall colliders (bay wide open to Exhibition Rd!)
    add_collider(manifest, gx, gy + 9.4, 0.0, 24.5, 1.6, 8.0, tag="customs_garage")
    add_collider(manifest, gx, gy - 9.4, 0.0, 24.5, 1.6, 8.0, tag="customs_garage")
    add_collider(manifest, gx + 12.0, gy, 0.0, 1.8, 20.0, 8.0, tag="customs_garage")
    manifest["streetLights"].append({"pos": b2t(gx, gy, 6.2), "color": "#55ddff"})
    manifest["customsGarage"] = {"pos": b2t(gx + 1.0, gy, 0.2), "radius": 9.5}
    manifest["hintzeHall"] = {"pos": b2t(12.0, -212.0, 0.2)}
    manifest["reverbZones"] = [
        {"name": "Hintze Hall", "minX": -6, "maxX": 30, "minZ": 176, "maxZ": 248, "wet": 0.62},
        {"name": "South Ken Customs", "minX": 182, "maxX": 207, "minZ": -18, "maxZ": 2, "wet": 0.42},
        {"name": "Royal Albert Hall Arena", "minX": -72, "maxX": 8, "minZ": -334, "maxZ": -262, "wet": 0.78},
        {"name": "South Kensington Tube Platform", "minX": 95, "maxX": 235, "minZ": 388, "maxZ": 416, "wet": 0.68},
    ]

    # Prince's Gardens lush green square (X = 258, Y = +64)
    mb.add_box(258.0, 64.0, 0.12, 92.0, 74.0, 0.16, mats["lawn"], uv_scale=(0.06, 0.06))
    for i, (tx, ty) in enumerate([(228, 42), (258, 64), (288, 42), (234, 86), (284, 86)]):
        build_lush_london_tree(mb, mats, tx, ty, z=0.22, scale=1.35, seed=720 + i)
    mb.add_box(258.0, 224.0, 0.0, 128.0, 118.0, 22.0, mats["south_ken_stucco"], uv_scale=(1.0 / 15.0, 1.0 / 14.0), top_mat=mats["slate_roof"])
    add_building_relief(mb, mats, 258.0, 224.0, 0.0, 128.0, 118.0, 22.0, parapet=False)
    mb.add_pitched_roof(258.0, 224.0, 22.0, 127.0, 117.0, 3.2, mats["slate_roof"], hip=True)
    add_collider(manifest, 258.0, 224.0, 0.0, 129.0, 119.0, 26.0, tag="south_ken_mansion")

    # ---- 5. GRAND SOUTH KENSINGTON WHITE STUCCO MANSIONS ALONG QUEEN'S GATE (West of X = -185) ----
    stucco_uv = (1.0 / 14.5, 1.0 / 13.8)
    for by in (-210, -70, 55, 225, 325):
        h = 22.0 if by % 2 == 0 else 25.0
        mb.add_box(-275.0, by, 0.0, 134.0, 96.0, h, mats["south_ken_stucco"], uv_scale=stucco_uv, top_mat=mats["slate_roof"])
        add_building_relief(mb, mats, -275.0, by, 0.0, 134.0, 96.0, h, parapet=False)
        # Grand Stucco Entrance Portico Columns facing Queen's Gate!
        for py_c in (by - 26.0, by + 26.0):
            mb.add_box(-206.5, py_c, 0.0, 3.6, 8.2, 4.6, mats["portland_stone"])
            mb.add_elliptical_cylinder(-204.8, py_c - 3.2, 0.0, 0.34, 0.34, 0.30, 0.30, 4.4, 8, mats["white_paint"])
            mb.add_elliptical_cylinder(-204.8, py_c + 3.2, 0.0, 0.34, 0.34, 0.30, 0.30, 4.4, 8, mats["white_paint"])
        mb.add_pitched_roof(-275.0, by, h, 133.0, 95.0, 3.2, mats["slate_roof"], hip=True)
        add_rooftop_chimneys(mb, mats, -275.0, by, h + 2.4, 133.0, 95.0)
        add_collider(manifest, -275.0, by, 0.0, 135.0, 97.0, h + 3.0, tag="queens_gate_mansion")

    # ---- 6. SOUTH KENSINGTON UNDERGROUND STATION & CAFÉ STRIP (South of Cromwell Rd, Y = -355) ----
    for bx in (-75, 55, 265):
        mb.add_box(bx, -350.0, 0.0, 110.0, 42.0, 17.5, mats["south_ken_shops"], uv_scale=(1.0 / 15.0, 1.0 / 14.0), top_mat=mats["slate_roof"])
        add_building_relief(mb, mats, bx, -350.0, 0.0, 110.0, 42.0, 17.5, parapet=False)
        # Protruding striped London café awnings & outdoor dining parasols!
        for ax_off in (-36, -12, 12, 36):
            mb.add_box(bx + ax_off, -327.6, 3.85, 16.0, 2.8, 0.22, mats["cafe_awning"], rot_z=0.0)
        mb.add_pitched_roof(bx, -350.0, 17.5, 109.0, 41.0, 2.8, mats["slate_roof"], hip=True)
        add_rooftop_chimneys(mb, mats, bx, -350.0, 19.6, 109.0, 41.0)
        add_collider(manifest, bx, -350.0, 0.0, 111.0, 43.0, 20.0, tag="south_ken_shops")
    build_cafe_terrace(mb, mats, 25.0, -324.5, z=0.20, count=5, along_x=True)
    build_cafe_terrace(mb, mats, 225.0, -324.5, z=0.20, count=4, along_x=True)

    # Iconic South Kensington Underground Roundel + OPEN-CUT LONDON TUBE PLATFORM & TRACKS!
    skx, sky = 148.0, -358.0
    mb.add_elliptical_cylinder(skx, sky, 0.0, 0.14, 0.14, 0.14, 0.14, 4.6, 8, mats["cast_iron"])
    mb.add_elliptical_cylinder(skx, sky, 4.6, 1.25, 1.25, 1.25, 1.25, 0.24, 18, mats["tfl_red"])
    mb.add_box(skx, sky, 4.55, 2.9, 0.36, 0.56, mats["tfl_blue"])
    mb.add_box(skx, sky, 4.62, 2.6, 0.40, 0.18, mats["pub_glow"])

    # Open-Cut Historic Victorian South Kensington Underground Station Platform (Y = -392..-412)!
    # Walk right off Thurloe St onto the tiled Piccadilly / District Line platform with Mind-The-Gap line!
    py_t = -396.0
    mb.add_box(165.0, py_t + 3.5, 0.18, 92.0, 6.2, 0.45, mats["yorkstone"], uv_scale=(0.14, 0.14))
    # Yellow "MIND THE GAP" safety stripe along platform edge!
    mb.add_box(165.0, py_t + 0.6, 0.64, 92.0, 0.32, 0.04, mats["yellow_line"])
    # Victorian wrought-iron glazed station canopy roof supported by cast-iron columns!
    mb.add_box(165.0, py_t + 1.0, 5.4, 88.0, 12.0, 0.38, mats["imperial_glass"])
    for cx_t in range(126, 208, 16):
        mb.add_elliptical_cylinder(cx_t, py_t + 4.8, 0.62, 0.16, 0.16, 0.14, 0.14, 4.8, 8, mats["cast_iron"])
        # Classic TfL Roundel mounted on station wall!
        mb.add_elliptical_cylinder(cx_t + 8.0, py_t + 6.4, 2.8, 0.62, 0.12, 0.62, 0.12, 0.16, 14, mats["tfl_red"])
        mb.add_box(cx_t + 8.0, py_t + 6.3, 2.74, 1.55, 0.14, 0.26, mats["tfl_blue"])
    # Twin steel Underground track rails & wooden sleepers running East-West along Y = -402!
    mb.add_box(165.0, py_t - 4.8, 0.10, 320.0, 5.2, 0.12, mats["asphalt"])
    for ry_rail in (py_t - 3.9, py_t - 5.5):
        mb.add_box(165.0, ry_rail, 0.22, 320.0, 0.14, 0.14, mats["chrome_steel"])
    # Tunnel portal arches flanking East & West ends of South Kensington open-cut station!
    for tx_port in (92.0, 238.0):
        mb.add_box(tx_port, py_t - 4.8, 0.0, 8.0, 14.0, 6.8, mats["garage_brick"], uv_scale=(0.15, 0.15))
        mb.add_box(tx_port, py_t - 4.8, 0.2, 8.4, 5.2, 4.2, mats["cast_iron"])
    manifest["tubeStation"] = {
        "platformPos": b2t(165.0, py_t + 3.0, 0.65),
        "trackZ": round(-(py_t - 4.7), 2),
        "trackY": 0.25,
        "stopX": 165.0,
        "minX": 20.0,
        "maxX": 310.0,
    }
    manifest["streetLights"].append({"pos": b2t(165.0, py_t + 3.0, 5.0), "color": "#fff2cc"})


def build_roads_and_streetscape(mb, mats, manifest):
    """
    Exhibition Road (diagonal diamond granite!), Cromwell Road (4-lane A4 speedway!),
    Kensington Gore (Hyde Park boulevard!), Queen's Gate, Prince Consort Road,
    Imperial College Road, 6 Stunt Ramps, & 44 Destructible Street Props!
    """
    # Continuous Extended Greater London Ground Horizon (eliminates empty void edge!)
    mb.add_box(0.0, 60.0, -1.05, 3400.0, 3400.0, 1.0, mats["yorkstone"], uv_scale=(0.04, 0.04))
    # Extended Hyde Park green continuing far north!
    mb.add_box(0.0, 1020.0, -0.02, 3400.0, 1000.0, 0.14, mats["lawn"], uv_scale=(0.015, 0.015))
    # Playable urban ground slab
    mb.add_box(0.0, 60.0, -0.84, 1060.0, 1040.0, 1.0, mats["yorkstone"], uv_scale=(0.12, 0.12))
    ROAD_Z = 0.185
    LINE_Z = 0.198

    def add_road(x0, y0, x1, y1, width, name, lanes=2, exhibition_granite=False):
        cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
        dx, dy = x1 - x0, y1 - y0
        length = math.hypot(dx, dy)
        ang = math.atan2(dy, dx)
        rmat = mats["exhibition_granite"] if exhibition_granite else mats["asphalt"]
        uv_s = (1.0 / 16.0, 1.0 / 16.0) if exhibition_granite else (1.0 / 14.0, 1.0 / width)
        mb.add_box(cx, cy, ROAD_Z - 0.08, length + width * 0.5, width, 0.08, rmat, uv_scale=uv_s, rot_z=ang)
        if not exhibition_granite:
            c, s = math.cos(ang), math.sin(ang)
            for i in range(1, int(length / 8.5)):
                d = -length * 0.5 + i * 8.5
                mx, my = cx + c * d, cy + s * d
                mb.add_box(mx, my, LINE_Z, 3.6, 0.16, 0.015, mats["white_paint"], rot_z=ang)
                if lanes >= 4:
                    for loff in (-width * 0.25, width * 0.25):
                        mb.add_box(mx - s * loff, my + c * loff, LINE_Z, 2.8, 0.13, 0.015, mats["white_paint"], rot_z=ang)
            # Double yellow parking lines + Raised 14cm London Granite Kerb stones!
            for side in (-1, 1):
                for oi in (0.45, 0.72):
                    off = side * (width * 0.5 - oi)
                    mb.add_box(cx - s * off, cy + c * off, LINE_Z, length - 4.0, 0.11, 0.015, mats["yellow_line"], rot_z=ang)
                koff = side * (width * 0.5 + 0.24)
                mb.add_box(cx - s * koff, cy + c * koff, ROAD_Z - 0.02, length - 8.0, 0.44, 0.16, mats["granite_kerb"], rot_z=ang)
            # Authentic red London Bus Lane surface strip on major 4-lane arteries!
            if lanes >= 4 and length > 300:
                boff = -(width * 0.5 - 2.3)
                mb.add_box(cx - s * boff, cy + c * boff, LINE_Z - 0.005, length * 0.55, 3.2, 0.012, mats["bus_lane_red"], rot_z=ang)
        manifest["roads"].append({
            "name": name, "x0": round(x0, 1), "z0": round(-y0, 1),
            "x1": round(x1, 1), "z1": round(-y1, 1), "width": width, "lanes": lanes,
            "exhibition": exhibition_granite,
        })

    # ---- NORTH-SOUTH ARTERIES ----
    add_road(-380, -305, -380, 380, 14.0, "Gloucester Road", lanes=2)
    add_road(-185, -380, -185, 380, 18.0, "Queen's Gate", lanes=4)
    add_road(165, -400, 165, 380, 22.0, "Exhibition Road", lanes=4, exhibition_granite=True)
    add_road(360, -380, 360, 380, 14.0, "Prince's Gate East", lanes=2)

    # ---- EAST-WEST ARTERIES ----
    add_road(-420, 380, 420, 380, 20.0, "Kensington Gore (Hyde Park)", lanes=4)
    add_road(-380, 135, 360, 135, 15.0, "Prince Consort Road", lanes=2)
    add_road(-185, -58, 165, -58, 16.0, "Imperial College Road", lanes=2, exhibition_granite=True)
    add_road(-420, -305, 420, -305, 20.0, "Cromwell Road (A4)", lanes=4)
    add_road(-185, -380, 360, -380, 14.0, "Thurloe Street (South Ken)", lanes=2)

    # Street Lamps (Sleek modern steel masts + hanging flags down Exhibition Rd, Victorian cast-iron everywhere else!)
    for idx, ly in enumerate(range(-360, 360, 48)):
        build_lamp(mb, mats, manifest, 152.5, ly, modern_exhibition=True, banner_idx=idx)
        # Keep South Ken Customs Garage driveway mouth (Y = +8) 100% clear of lampposts!
        if abs((ly + 24) - 8.0) > 16.0:
            build_lamp(mb, mats, manifest, 177.5, ly + 24, modern_exhibition=True, banner_idx=idx + 1)
        build_lamp(mb, mats, manifest, -174.0, ly, modern_exhibition=False)
    for lx in range(-360, 360, 56):
        build_lamp(mb, mats, manifest, lx, 368.0, modern_exhibition=False)
        build_lamp(mb, mats, manifest, lx, -293.0, modern_exhibition=False)
        build_lamp(mb, mats, manifest, lx, 126.0, modern_exhibition=False)

    # ---- AUTHENTIC LONDON STREET-LEVEL CLUTTER (TfL Bus Shelters, Postboxes, Benches, Bins & Bike Docks!) ----
    build_santander_dock(mb, mats, 148.0, -76.0, rot_z=math.pi * 0.5)
    build_santander_dock(mb, mats, 149.0, -330.0, rot_z=math.pi * 0.5)
    build_santander_dock(mb, mats, -65.0, 144.0, rot_z=0.0)

    # 5 TfL Illuminated Glass Bus Shelters with Glowing Posters & Red Roundel Stop Flags!
    build_tfl_bus_shelter(mb, mats, -60.0, -292.0, z=ROAD_Z, rot_z=0.0)
    build_tfl_bus_shelter(mb, mats, 88.0, -318.0, z=ROAD_Z, rot_z=math.pi)
    build_tfl_bus_shelter(mb, mats, 151.0, -145.0, z=ROAD_Z, rot_z=math.pi * 0.5)
    build_tfl_bus_shelter(mb, mats, -95.0, 367.0, z=ROAD_Z, rot_z=math.pi)
    build_tfl_bus_shelter(mb, mats, -172.0, -12.0, z=ROAD_Z, rot_z=-math.pi * 0.5)

    # Iconic Red Royal Mail Pillar Postboxes!
    for pbx, pby in [(150.0, -50.0), (150.0, -318.0), (-172.0, 126.0), (-55.0, -292.0), (150.0, 145.0)]:
        build_postbox(mb, mats, pbx, pby, z=ROAD_Z)

    # Wooden & Cast-Iron London Benches + Westminster Litter Bins on Queen's Lawn, Exhibition Rd & NHM!
    for bx_b, by_b, brot in [
        (-16.0, -8.0, 0.0), (16.0, -8.0, 0.0), (-16.0, 32.0, math.pi), (16.0, 32.0, math.pi),
        (149.0, -24.0, math.pi * 0.5), (149.0, -185.0, math.pi * 0.5), (179.0, -108.0, -math.pi * 0.5),
        (-28.0, -264.0, 0.0), (48.0, -264.0, 0.0), (-62.0, 412.0, 0.0), (4.0, 412.0, 0.0),
    ]:
        build_bench_and_bin(mb, mats, bx_b, by_b, z=ROAD_Z, rot_z=brot)

    # British Zebra Crossings with Glowing Amber Belisha Beacons!
    def add_zebra(x, y, width, horiz=True):
        rot = 0.0 if horiz else math.pi * 0.5
        n_s = int(width / 1.1)
        for i in range(n_s):
            if i % 2 == 0:
                off = -width * 0.5 + (i + 0.5) * (width / n_s)
                mb.add_box(x if horiz else x + off, y + off if horiz else y, LINE_Z + 0.005, 3.2, 0.55, 0.015, mats["white_paint"], rot_z=rot)
        for side in (-1, 1):
            bx = x if horiz else x + side * (width * 0.5 + 1.0)
            by = y + side * (width * 0.5 + 1.0) if horiz else y
            mb.add_elliptical_cylinder(bx, by, 0.18, 0.08, 0.08, 0.08, 0.08, 2.7, 6, mats["cast_iron"])
            mb.add_elliptical_cylinder(bx, by, 1.0, 0.09, 0.09, 0.09, 0.09, 0.45, 6, mats["white_paint"])
            mb.add_elliptical_cylinder(bx, by, 1.8, 0.09, 0.09, 0.09, 0.09, 0.45, 6, mats["white_paint"])
            mb.add_icosphere(bx, by, 3.05, 0.28, 0.28, 0.28, 2, mats["belisha_amber"])

    add_zebra(0.0, -58.0, 14.0, horiz=True)
    add_zebra(-32.0, 135.0, 13.5, horiz=True)
    add_zebra(12.0, -305.0, 18.0, horiz=True)
    add_zebra(165.0, -90.0, 19.0, horiz=False)

    # Register live UK 3-Aspect Traffic Lights at major South Kensington junctions!
    manifest["trafficLights"] = [
        {"pos": b2t(152, -293, 0.18), "rotY": 0.0, "phaseOffset": 0.0},
        {"pos": b2t(178, -317, 0.18), "rotY": math.pi, "phaseOffset": 0.0},
        {"pos": b2t(-173, -293, 0.18), "rotY": 0.0, "phaseOffset": 6.0},
        {"pos": b2t(152, 146, 0.18), "rotY": 0.0, "phaseOffset": 4.0},
        {"pos": b2t(152, 368, 0.18), "rotY": math.pi, "phaseOffset": 2.0},
        {"pos": b2t(-173, 368, 0.18), "rotY": math.pi, "phaseOffset": 8.0},
    ]

    # 360-DEGREE DENSE MULTI-TIERED LONDON SKYLINE RING (Knightsbridge, Harrods, Chelsea, Kensington, Shard & BT Tower!)
    rng_sky = random.Random(2026)
    sky_mats = [mats["south_ken_stucco"], mats["beit_brick"], mats["skyline_distant"], mats["imperial_modern"], mats["imperial_glass"]]
    for i in range(96):
        ang = (i / 96.0) * (2 * math.pi)
        is_hyde = math.sin(ang) > 0.62
        tier = i % 2
        rad = rng_sky.uniform(490, 680) if tier == 0 else rng_sky.uniform(700, 980)
        if is_hyde:
            rad += 340.0
        sx = math.cos(ang) * rad
        sy = math.sin(ang) * rad + 40.0
        w = rng_sky.uniform(34, 78)
        d = rng_sky.uniform(28, 66)
        h = rng_sky.uniform(20, 44) if not is_hyde else rng_sky.uniform(34, 88)
        m_sky = sky_mats[i % len(sky_mats)] if h < 52 else mats["imperial_glass"]
        mb.add_box(sx, sy, -0.5, w, d, h, m_sky, uv_scale=(1.0 / 24.0, 1.0 / 22.0), top_mat=mats["slate_roof"])
        if h < 46:
            mb.add_pitched_roof(sx, sy, h - 0.5, w * 0.98, d * 0.98, 3.2, mats["slate_roof"], hip=True)
        else:
            mb.add_box(sx, sy, h - 0.5, w * 0.62, d * 0.62, 5.5, mats["portland_stone"])
    # Iconic Distant London Landmarks on the Horizon!
    # The Shard (Far East-Southeast skyline silhouette!)
    mb.add_elliptical_cylinder(1320.0, -140.0, 0.0, 32.0, 32.0, 2.2, 2.2, 265.0, 4, mats["imperial_glass"], uv_scale=(0.03, 0.03))
    # BT Tower (Far North-Northeast skyline silhouette!)
    mb.add_elliptical_cylinder(720.0, 1150.0, 0.0, 11.0, 11.0, 10.0, 10.0, 175.0, 12, mats["imperial_glass"])
    mb.add_elliptical_cylinder(720.0, 1150.0, 175.0, 2.0, 2.0, 0.4, 0.4, 34.0, 8, mats["chrome_steel"])
    # One Hyde Park & Knightsbridge Glass Towers (East-Northeast!)
    for (kx, ky, kh) in [(620, 380, 68), (710, 360, 74), (660, 240, 54)]:
        mb.add_box(kx, ky, 0.0, 44, 34, kh, mats["imperial_glass"], uv_scale=(1.0 / 20.0, 1.0 / 18.0))

    # Iconic K6 Red Telephone Boxes near Royal Albert Hall, Natural History Museum & South Ken Tube!
    for px, py in [(150, -342), (-170, 290), (150, -42), (-170, -58)]:
        mb.add_box(px, py, 0.18, 0.96, 0.96, 2.4, mats["tfl_red"])
        mb.add_box(px, py, 0.50, 0.70, 0.99, 1.6, mats["imperial_glass"])
        mb.add_box(px, py, 0.50, 0.99, 0.70, 1.6, mats["imperial_glass"])
        mb.add_elliptical_cylinder(px, py, 2.58, 0.52, 0.52, 0.34, 0.34, 0.28, 8, mats["tfl_red"])

    # ---- 6 GTA STUNT JUMP RAMPS ACROSS SOUTH KENSINGTON! ----
    stunt_ramps = [
        {"id": 1, "name": "Exhibition Road Museum Leap",  "x": 165.0, "y": -155.0, "w": 6.8, "l": 12.5, "h": 2.5, "rot": 0.0},
        {"id": 2, "name": "Queen's Tower Lawn Flyover",   "x": 38.0,  "y": -58.0,  "w": 6.4, "l": 11.5, "h": 2.3, "rot": math.pi * 0.5},
        {"id": 3, "name": "Royal Albert Hall Grand Vault","x": -32.0, "y": 380.0,  "w": 7.0, "l": 13.0, "h": 2.6, "rot": -math.pi * 0.5},
        {"id": 4, "name": "Natural History A4 Boost",     "x": 12.0,  "y": -305.0, "w": 6.8, "l": 12.5, "h": 2.5, "rot": -math.pi * 0.5},
        {"id": 5, "name": "Queen's Gate Boulevard Jump",  "x": -185.0,"y": 42.0,   "w": 6.4, "l": 11.5, "h": 2.3, "rot": 0.0},
        {"id": 6, "name": "Prince Consort Speed Launch",  "x": -8.0,  "y": 135.0,  "w": 6.4, "l": 11.5, "h": 2.4, "rot": math.pi * 0.5},
    ]
    for r in stunt_ramps:
        mb.add_wedge_ramp(r["x"], r["y"], ROAD_Z, r["w"], r["l"], r["h"], r["rot"], mats["ramp_wood"], mats["ramp_chevron"])
        manifest["stuntRamps"].append({
            "id": r["id"], "name": r["name"], "pos": b2t(r["x"], r["y"], ROAD_Z),
            "width": r["w"], "length": r["l"], "height": r["h"], "rotY": round(r["rot"], 4),
        })

    # ---- DESTRUCTIBLE STREET PROPS (Registered dynamically so smashing them sends them flying!) ----
    # Bollards along Exhibition Rd & Imperial College Rd, red/white roadworks barriers, & traffic cones!
    destructibles = []
    for by in range(-280, 340, 26):
        destructibles.append({"kind": "bollard", "pos": b2t(154.5, by, ROAD_Z)})
        destructibles.append({"kind": "bollard", "pos": b2t(175.5, by + 13, ROAD_Z)})
    for bx in range(-150, 140, 24):
        destructibles.append({"kind": "bollard", "pos": b2t(bx, -50.2, ROAD_Z)})
        destructibles.append({"kind": "bollard", "pos": b2t(bx + 12, -65.8, ROAD_Z)})
    # Roadworks crash barrels & barriers near corners for ultra-satisfying smash testing!
    for (cx, cy) in [(130, -58), (165, -20), (165, 95), (-40, 135), (80, -305), (-185, -180), (-85, 380)]:
        destructibles.append({"kind": "barrier", "pos": b2t(cx, cy, ROAD_Z)})
        destructibles.append({"kind": "barrel",  "pos": b2t(cx + 2.2, cy + 1.0, ROAD_Z)})
        destructibles.append({"kind": "barrel",  "pos": b2t(cx - 2.2, cy - 1.0, ROAD_Z)})
    manifest["destructibles"] = destructibles


def populate_manifest(manifest):
    # ---- ROAD INTERSECTION GRAPH ----
    nodes = [
        # Row 0: Kensington Gore (Y = +380)
        {"id": 0,  "bx": -380, "by": 380}, {"id": 1,  "bx": -185, "by": 380},
        {"id": 2,  "bx": -32,  "by": 380}, {"id": 3,  "bx": 165,  "by": 380}, {"id": 4,  "bx": 360,  "by": 380},
        # Row 1: Prince Consort Road (Y = +135)
        {"id": 5,  "bx": -380, "by": 135}, {"id": 6,  "bx": -185, "by": 135},
        {"id": 7,  "bx": -32,  "by": 135}, {"id": 8,  "bx": 165,  "by": 135}, {"id": 9,  "bx": 360,  "by": 135},
        # Row 2: Imperial College Road (Y = -58)
        {"id": 10, "bx": -185, "by": -58}, {"id": 11, "bx": 0,    "by": -58}, {"id": 12, "bx": 165,  "by": -58},
        # Row 3: Cromwell Road A4 (Y = -305)
        {"id": 13, "bx": -380, "by": -305}, {"id": 14, "bx": -185, "by": -305},
        {"id": 15, "bx": 12,   "by": -305}, {"id": 16, "bx": 165,  "by": -305}, {"id": 17, "bx": 360,  "by": -305},
        # Row 4: Thurloe St / South Ken Tube (Y = -380)
        {"id": 18, "bx": -185, "by": -380}, {"id": 19, "bx": 165,  "by": -380}, {"id": 20, "bx": 360,  "by": -380},
    ]
    edges = [
        (0, 1), (1, 2), (2, 3), (3, 4),
        (5, 6), (6, 7), (7, 8), (8, 9),
        (10, 11), (11, 12),
        (13, 14), (14, 15), (15, 16), (16, 17),
        (18, 19), (19, 20),
        # Verticals
        (0, 5), (5, 13),
        (1, 6), (6, 10), (10, 14), (14, 18),
        (3, 8), (8, 12), (12, 16), (16, 19),
        (4, 9), (9, 17), (17, 20),
    ]
    adj = {n["id"]: [] for n in nodes}
    for a, b in edges:
        adj[a].append(b)
        adj[b].append(a)
    manifest["roadGraph"] = {
        "nodes": [{"id": n["id"], "x": n["bx"], "z": -n["by"], "neighbors": adj[n["id"]]} for n in nodes]
    }

    manifest["landmarks"] = [
        {"id": "queens_tower",   "name": "Queen's Tower & Lawn",      "pos": b2t(0, -54, 0.2),    "desc": "87m campanile at the heart of Imperial College"},
        {"id": "exhibition_rd",  "name": "Exhibition Road Main Gate", "pos": b2t(162, -58, 0.2),  "desc": "Imperial Business School & Exhibition Rd granite"},
        {"id": "beit_quad",      "name": "Beit Quad & Union",         "pos": b2t(-102, 140, 0.2), "desc": "Imperial College Union & Edwardian Quad"},
        {"id": "royal_albert",   "name": "Royal Albert Hall (Enterable)", "pos": b2t(-32, 246, 0.2),  "desc": "Drive inside the circular concert arena under the dome!"},
        {"id": "albert_memorial","name": "Hyde Park & Helipad",       "pos": b2t(-70, 405, 0.2),  "desc": "Flyable Helicopter Helipad & Golden Albert Memorial"},
        {"id": "nhm",            "name": "NHM Hintze Hall (Whale)",   "pos": b2t(12, -252, 0.2),  "desc": "Enterable Romanesque hall & suspended Blue Whale!"},
        {"id": "customs_garage", "name": "South Ken Customs Garage",  "pos": b2t(176, 8, 0.2),    "desc": "Drive in to respray, upgrade turbo/armour & lose cops!"},
        {"id": "science_museum", "name": "Science Museum",            "pos": b2t(170, -90, 0.2),  "desc": "Exhibition Road museum colonnade"},
        {"id": "va_museum",      "name": "V&A Museum",                "pos": b2t(172, -230, 0.2), "desc": "Victoria & Albert Museum & Crown Tower"},
        {"id": "south_ken_tube", "name": "South Ken Tube Platform",   "pos": b2t(165, -391, 0.6), "desc": "Working Piccadilly & District Line Tube Station!"},
    ]

    manifest["properties"] = [
        {"id": "exhibition_cafe", "name": "Exhibition Road Espresso Bar", "price": 4500, "income": 350, "pos": b2t(152, -328, 0.2), "desc": "Generates +£350 passive income every 30 seconds!"},
        {"id": "beit_penthouse",  "name": "Beit Hall Penthouse Safe House", "price": 8000, "income": 250, "pos": b2t(-102, 198, 0.2), "desc": "Free Armour/Health, Wardrobe & Clears Wanted Level!"},
        {"id": "qg_showroom",     "name": "Queen's Gate Supercar Vault", "price": 12000, "income": 600, "pos": b2t(-182, 55, 0.2), "desc": "Stores up to 6 tuned Customs cars permanently + £600/30s!"},
    ]

    # Hero vehicles parked right around Imperial College Road, Exhibition Road & Hyde Park Helipad!
    manifest["parkedVehicles"] = [
        {"type": "supercar",       "pos": b2t(4.2, -56.0, 0.22),    "rotY": math.pi * 0.5,  "color": "#003e74", "label": "Imperial V12 GT"},
        {"type": "motorbike",      "pos": b2t(-3.5, -52.5, 0.22),   "rotY": 0.25,           "color": "#dc2626", "label": "SW7 Ducati Superbike"},
        {"type": "santander_bike", "pos": b2t(146.5, -62.0, 0.22),  "rotY": 0.0,            "color": "#dc2626", "label": "Santander Cycle (Boris Bike)"},
        {"type": "fly_heli",       "pos": b2t(-78.0, 418.0, 0.40),  "rotY": math.pi,        "color": "#1d4ed8", "label": "Imperial EC135 Helicopter"},
        {"type": "coupe",          "pos": b2t(-10.5, -56.0, 0.22),  "rotY": -math.pi * 0.5, "color": "#c81d25", "label": "Pfister Comet SW7"},
        {"type": "taxi",           "pos": b2t(158.0, -45.0, 0.22),  "rotY": 0.0,            "color": "#111216", "label": "LEVC London Black Cab"},
        {"type": "suv",            "pos": b2t(-178.0, -30.0, 0.22), "rotY": 0.0,            "color": "#161a24", "label": "Kensington Range SUV"},
        {"type": "bus",            "pos": b2t(161.0, -140.0, 0.22), "rotY": 0.0,            "color": "#c81018", "label": "TfL Route 70 Double-Decker"},
        {"type": "police",         "pos": b2t(-32.0, 138.0, 0.22),  "rotY": -math.pi * 0.5, "color": "#f2f4f8", "label": "Met Police ARV Interceptor"},
        {"type": "supercar",       "pos": b2t(-18.0, 374.0, 0.22),  "rotY": -math.pi * 0.5, "color": "#d97706", "label": "Dewbauchee Albert GT"},
        {"type": "van",            "pos": b2t(-102.0, 175.0, 0.22), "rotY": math.pi,        "color": "#e8eaee", "label": "Imperial Lab Logistics Van"},
        {"type": "taxi",           "pos": b2t(20.0, -298.0, 0.22),  "rotY": -math.pi * 0.5, "color": "#111216", "label": "LEVC London Black Cab"},
    ]

    crest_spots = [
        (0, -12, 1.3, "Queen's Tower South Plinth"),
        (0, 44, 1.3, "Queen's Lawn North Walk"),
        (-66, 32, 1.3, "Sherfield Colonnade Undercroft"),
        (138, -36, 1.3, "Imperial Business School Plaza"),
        (-102, 188, 1.3, "Beit Quad Union Courtyard"),
        (46, 128, 1.3, "Royal School of Mines Portico"),
        (-32, 248, 1.3, "Royal Albert Hall South Steps"),
        (-32, 422, 1.3, "Albert Memorial Hyde Park Plaza"),
        (12, -270, 1.3, "Natural History Museum Gardens"),
        (182, -88, 1.3, "Science Museum Main Entrance"),
        (184, -225, 1.3, "V&A Exhibition Road Gate"),
        (158, -362, 1.3, "South Kensington Tube Roundel"),
        (258, 64, 1.3, "Prince's Gardens Lawn"),
        (-154, -142, 1.3, "Huxley & Blackett Steps"),
        (28, 160, 1.3, "Royal College of Music Arch"),
    ]
    manifest["collectibles"] = [
        {"id": i + 1, "pos": b2t(x, y, z), "name": label} for i, (x, y, z, label) in enumerate(crest_spots)
    ]

    manifest["speedCameras"] = [
        {"id": 1, "name": "Cromwell Rd A4 Camera", "pos": b2t(-90, -305, 0.2), "limitMph": 40},
        {"id": 2, "name": "Kensington Gore Trap",  "pos": b2t(70, 380, 0.2),   "limitMph": 30},
        {"id": 3, "name": "Exhibition Rd Sensor",  "pos": b2t(165, 35, 0.2),   "limitMph": 20},
    ]

    # Spawn right on Imperial College Road looking straight North at Queen's Tower & Queen's Lawn!
    manifest["playerSpawn"] = {"pos": b2t(0.0, -56.0, 0.25), "rotY": 0.0}


def main():
    print("=== Building Imperial College London (South Kensington) 3D World in Blender ===")
    bpy.ops.wm.read_factory_settings(use_empty=True)

    tex_dir = os.path.join(SCRIPT_DIR, "textures_cache")
    public_tex_dir = os.path.join(PROJECT_DIR, "public", "textures")
    mats = generate_imperial_materials(tex_dir, public_tex_dir)

    scene = bpy.context.scene
    col = scene.collection
    manifest = {
        "name": "Imperial College London — South Kensington (SW7)",
        "roadY": 0.185,
        "colliders": [],
        "roads": [],
        "streetLights": [],
        "stuntRamps": [],
        "destructibles": [],
        "landmarks": [],
        "parkedVehicles": [],
        "collectibles": [],
        "speedCameras": [],
    }

    builders = {
        "ImperialCampus": MeshBuilder("ImperialCampus"),
        "RoyalAlbertHydePark": MeshBuilder("RoyalAlbertHydePark"),
        "MuseumQuarter": MeshBuilder("MuseumQuarter"),
        "RoadsAndStreetscape": MeshBuilder("RoadsAndStreetscape"),
    }

    build_queens_tower_and_campus(builders["ImperialCampus"], mats, manifest)
    build_royal_albert_hall_and_hyde_park(builders["RoyalAlbertHydePark"], mats, manifest)
    build_museum_quarter(builders["MuseumQuarter"], mats, manifest)
    build_roads_and_streetscape(builders["RoadsAndStreetscape"], mats, manifest)
    populate_manifest(manifest)

    total_tris = 0
    for k, b in builders.items():
        obj = b.finalize(col)
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        total_tris += tris
        print(f"  Created {k}: {len(obj.data.vertices):,} verts, {tris:,} tris")

    # AgX Golden Hour Sky & Sun for Blender showcase renders
    world = bpy.data.worlds.new("SouthKenGoldenHour")
    scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    wout = wnt.nodes.new("ShaderNodeOutputWorld")
    bg = wnt.nodes.new("ShaderNodeBackground")
    sky = wnt.nodes.new("ShaderNodeTexSky")
    try:
        sky.sky_type = 'MULTIPLE_SCATTERING'
    except Exception:
        sky.sky_type = 'PREETHAM'
    if hasattr(sky, 'sun_elevation'):
        sky.sun_elevation = math.radians(15.0)
        sky.sun_rotation = math.radians(225.0)
    bg.inputs["Strength"].default_value = 0.16
    wnt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    wnt.links.new(bg.outputs["Background"], wout.inputs["Surface"])

    sun_data = bpy.data.lights.new("SouthKenSun", type='SUN')
    sun_data.energy = 2.4
    sun_data.color = (1.0, 0.85, 0.66)
    sun_obj = bpy.data.objects.new("SouthKenSun", sun_data)
    sun_obj.rotation_euler = (math.radians(66), math.radians(14), math.radians(-135))
    col.objects.link(sun_obj)
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -1.05

    cam_data = bpy.data.cameras.new("ImperialHeroCam")
    cam_data.lens = 30.0
    cam_data.clip_end = 3000.0
    cam_obj = bpy.data.objects.new("ImperialHeroCam", cam_data)
    cam_obj.location = (225.0, -165.0, 125.0)
    cam_obj.rotation_euler = (Vector((-10.0, 40.0, 20.0)) - cam_obj.location).to_track_quat('-Z', 'Y').to_euler()
    col.objects.link(cam_obj)
    scene.camera = cam_obj

    blend_path = os.path.join(SCRIPT_DIR, "imperial_south_kensington.blend")
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender project: {blend_path} ({total_tris:,} total tris)")

    bpy.ops.object.select_all(action='DESELECT')
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.select_set(True)
    glb_path = os.path.join(PROJECT_DIR, "public", "models", "world_imperial.glb")
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path, export_format='GLB', use_selection=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_yup=True, export_image_format='WEBP', export_image_quality=85, export_apply=True,
    )
    print(f"Exported GLB: {glb_path} ({os.path.getsize(glb_path) / (1024 * 1024):.2f} MB)")

    mpath = os.path.join(PROJECT_DIR, "public", "data", "world_manifest.json")
    os.makedirs(os.path.dirname(mpath), exist_ok=True)
    with open(mpath, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"Exported manifest: {mpath} ({len(manifest['colliders'])} colliders, "
          f"{len(manifest['destructibles'])} destructibles, {len(manifest['roadGraph']['nodes'])} road nodes)")


if __name__ == "__main__":
    main()

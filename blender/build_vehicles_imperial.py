"""
Next-Gen Deformable & Breakaway London Vehicle Fleet Builder for Blender 5.x.
Every vehicle features:
  - Subdivided high-density deformable chassis (chassis_deformable) for real-time 3D crash crumpling
  - Modeled exposed engine block under the hood (visible when the bonnet flies off!)
  - Separately parented breakaway sub-meshes:
      part_bumper_F, part_bumper_R, part_hood, part_door_L, part_door_R,
      part_spoiler, part_windshield (UV-mapped for cracked glass!),
      part_headlight_L, part_headlight_R, wheel_FL/FR/RL/RR, lightbar_blue/red

Outputs:
  - blender/vehicles_imperial.blend
  - public/models/vehicles/{supercar,coupe,taxi,police,bus,suv,van}.glb
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models", "vehicles")


def make_mat(name, color, roughness=0.16, metallic=0.78, clearcoat=0.95, emissive=None, em_str=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        bpy.data.materials.remove(mat)
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = 'BLEND'
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.04
    if emissive is not None:
        bsdf.inputs["Emission Color"].default_value = (*emissive, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_str
    return mat


def create_mats():
    return {
        "trim": make_mat("Car_Trim", (0.04, 0.04, 0.05), roughness=0.45, metallic=0.25, clearcoat=0.1),
        "carbon": make_mat("Car_Carbon", (0.07, 0.08, 0.09), roughness=0.26, metallic=0.52, clearcoat=0.65),
        "engine": make_mat("Car_EngineBlock", (0.18, 0.19, 0.21), roughness=0.40, metallic=0.84, clearcoat=0.0),
        "chrome": make_mat("Car_Chrome", (0.88, 0.90, 0.94), roughness=0.06, metallic=0.98, clearcoat=0.2),
        "alloy": make_mat("Car_Alloy", (0.80, 0.82, 0.86), roughness=0.15, metallic=0.95, clearcoat=0.35),
        "rotor": make_mat("Car_BrakeRotor", (0.58, 0.60, 0.63), roughness=0.28, metallic=0.92, clearcoat=0.0),
        "interior": make_mat("Car_Interior", (0.11, 0.09, 0.08), roughness=0.78, metallic=0.05, clearcoat=0.0),
        "glass": make_mat("Car_Glass", (0.06, 0.11, 0.16), roughness=0.04, metallic=0.12, clearcoat=1.0, alpha=0.40),
        "windshield": make_mat("Car_Windshield", (0.07, 0.12, 0.18), roughness=0.04, metallic=0.12, clearcoat=1.0, alpha=0.38),
        "rubber": make_mat("Car_Rubber", (0.042, 0.042, 0.048), roughness=0.86, metallic=0.0, clearcoat=0.0),
        "caliper": make_mat("Car_Caliper", (0.88, 0.06, 0.06), roughness=0.22, metallic=0.48),
        "headlight": make_mat("Car_Headlight", (0.98, 0.97, 0.92), roughness=0.08, metallic=0.1,
                              emissive=(1.0, 0.96, 0.86), em_str=4.2),
        "taillight": make_mat("Car_Taillight", (0.85, 0.04, 0.04), roughness=0.10, metallic=0.1,
                              emissive=(1.0, 0.06, 0.04), em_str=2.5),
        "indicator": make_mat("Car_Indicator", (0.95, 0.52, 0.04), roughness=0.14, metallic=0.1,
                              emissive=(1.0, 0.56, 0.04), em_str=0.2),
        "plate_f": make_mat("Car_PlateF", (0.94, 0.94, 0.92), roughness=0.35, metallic=0.0, clearcoat=0.0),
        "plate_r": make_mat("Car_PlateR", (0.95, 0.78, 0.12), roughness=0.35, metallic=0.0, clearcoat=0.0),
        "taxi_amber": make_mat("Car_TaxiAmber", (1.0, 0.72, 0.12), roughness=0.14, metallic=0.0,
                               emissive=(1.0, 0.68, 0.08), em_str=4.5),
        "police_b": make_mat("Car_PoliceBlue", (0.03, 0.24, 0.95), roughness=0.10, metallic=0.2,
                             emissive=(0.06, 0.35, 1.0), em_str=5.5),
        "police_r": make_mat("Car_PoliceRed", (0.95, 0.05, 0.05), roughness=0.10, metallic=0.2,
                             emissive=(1.0, 0.08, 0.06), em_str=5.5),
        "batt_y": make_mat("Car_BattY", (0.88, 0.94, 0.08), roughness=0.26, metallic=0.1,
                           emissive=(0.65, 0.72, 0.04), em_str=0.35),
        "batt_b": make_mat("Car_BattB", (0.04, 0.18, 0.62), roughness=0.24, metallic=0.25),
        "bus_cream": make_mat("Car_BusCream", (0.86, 0.84, 0.78), roughness=0.34, metallic=0.1),
        "bus_led": make_mat("Car_BusLED", (1.0, 0.68, 0.12), roughness=0.15, metallic=0.0,
                            emissive=(1.0, 0.65, 0.08), em_str=3.5),
    }


def add_loft(bm, slices, mi, bevel=0.06, subdivide_cuts=2):
    """Build a sculpted 8-point curved automotive lofted body with crowned hood/roof, flared beltline & smooth shading!"""
    rings = []
    for (y, zb, zt, hwb, hwt) in slices:
        zm = zb + (zt - zb) * 0.48
        zc = zt + min(0.055, (zt - zb) * 0.085)  # Subtle realistic crowned top surface!
        hwm = max(hwb, hwt) * 1.035              # Muscular curved beltline flare!
        rings.append((
            bm.verts.new((-hwb * 0.92, y, zb)),
            bm.verts.new((hwb * 0.92, y, zb)),
            bm.verts.new((hwm, y, zm)),
            bm.verts.new((hwt, y, zt)),
            bm.verts.new((0.0, y, zc)),
            bm.verts.new((-hwt, y, zt)),
            bm.verts.new((-hwm, y, zm)),
        ))
    n_p = len(rings[0])
    faces = []
    r0 = rings[0]
    faces.append(bm.faces.new(tuple(reversed(r0))))
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(n_p):
            nk = (k + 1) % n_p
            faces.append(bm.faces.new((a[k], a[nk], b[nk], b[k])))
    rl = rings[-1]
    faces.append(bm.faces.new(rl))

    for f in faces:
        f.material_index = mi
        f.smooth = True

    edges = list({e for f in faces for e in f.edges})
    if bevel > 0:
        ret = bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
        for f in ret.get("faces", []):
            f.material_index = mi
            f.smooth = True
    if subdivide_cuts > 0:
        all_edges = list(bm.edges)
        bmesh.ops.subdivide_edges(bm, edges=all_edges, cuts=subdivide_cuts, use_grid_fill=True)
        for f in bm.faces:
            f.smooth = True
    return faces


def add_strut(bm, p0, p1, thickness, depth, mi):
    """Build a flush structural pillar connecting exact 3D points p0 -> p1 with zero angle errors!"""
    v0, v1 = Vector(p0), Vector(p1)
    dv = v1 - v0
    length = dv.length
    if length < 1e-4:
        return
    mid = (v0 + v1) * 0.5
    rot_m = dv.normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
    xf = Matrix.Translation(mid) @ rot_m @ Matrix.Diagonal((thickness, depth, length, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    vset = set(ret["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mi


def add_box(bm, cx, cy, cz, sx, sy, sz, mi, rx=0.0, ry=0.0, rz=0.0, bevel=0.0):
    xf = (
        Matrix.Translation((cx, cy, cz))
        @ Matrix.Rotation(rz, 4, 'Z')
        @ Matrix.Rotation(ry, 4, 'Y')
        @ Matrix.Rotation(rx, 4, 'X')
        @ Matrix.Diagonal((sx, sy, sz, 1.0))
    )
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
    vset = set(ret["verts"])
    faces = [f for f in bm.faces if all(v in vset for v in f.verts)]
    for f in faces:
        f.material_index = mi
    if bevel > 0:
        edges = list({e for f in faces for e in f.edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return faces


def make_part_obj(col, parent, name, loc, mat_list, build_fn, uv_quad=False):
    """Create a separately-parented breakaway vehicle part centered cleanly around `loc`!"""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    build_fn(bm)
    if uv_quad:
        # Map windshield bounds cleanly to [0..1] UVs so cracked_glass.png aligns perfectly!
        xs = [v.co.x for v in bm.verts]
        zs = [v.co.z for v in bm.verts]
        minx, maxx = min(xs), max(xs)
        minz, maxz = min(zs), max(zs)
        dx = max(maxx - minx, 1e-4)
        dz = max(maxz - minz, 1e-4)
        for f in bm.faces:
            for l in f.loops:
                l[uv].uv = ((l.vert.co.x - minx) / dx, (l.vert.co.z - minz) / dz)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mat_list:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.parent = parent
    col.objects.link(obj)
    return obj


def create_wheel(col, parent, name, loc, radius, width, mats):
    """Photorealistic bevelled rubber tyre + concave 5-twin-spoke alloy rim + steel brake disc + red Brembo caliper!"""
    bm = bmesh.new()
    mlist = [mats["rubber"], mats["alloy"], mats["trim"], mats["caliper"], mats["rotor"]]
    rot_x = Matrix.Rotation(math.pi * 0.5, 4, 'Y')
    # Rounded rubber tyre tread + slightly tapered sidewall shoulders
    t_ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=24, radius1=radius, radius2=radius, depth=width, matrix=rot_x)
    t_edges = list({e for v in t_ret["verts"] for e in v.link_edges})
    bmesh.ops.bevel(bm, geom=t_edges, offset=min(0.035, width * 0.14), segments=2, affect='EDGES', clamp_overlap=True)
    for f in bm.faces:
        f.material_index = 0
        f.smooth = True
    # Metallic outer alloy lip & recessed rim barrel
    r_rim = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=20, radius1=radius * 0.72, radius2=radius * 0.72, depth=width * 1.03, matrix=rot_x)
    rset = set(r_rim["verts"])
    for f in bm.faces:
        if all(v in rset for v in f.verts):
            f.material_index = 1
            f.smooth = True
    # Recessed dark inner wheel dish + gleaming steel brake rotor disc + crimson Brembo caliper!
    dish = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=18, radius1=radius * 0.62, radius2=radius * 0.62, depth=width * 1.05, matrix=rot_x)
    dset = set(dish["verts"])
    for f in bm.faces:
        if all(v in dset for v in f.verts):
            f.material_index = 2
    rotor = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=16, radius1=radius * 0.52, radius2=radius * 0.52, depth=width * 1.07, matrix=rot_x)
    rtset = set(rotor["verts"])
    for f in bm.faces:
        if all(v in rtset for v in f.verts):
            f.material_index = 4
            f.smooth = True
    cal = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, radius * 0.36, radius * 0.18)) @ Matrix.Diagonal((width * 1.08, radius * 0.24, radius * 0.32, 1)))
    cset = set(cal["verts"])
    for f in bm.faces:
        if all(v in cset for v in f.verts):
            f.material_index = 3
    # Crisp 5-twin-spoke alloy performance wheel spokes!
    for i in range(5):
        for off_a in (-0.11, 0.11):
            ang = i * (2 * math.pi / 5) + off_a
            xf = Matrix.Rotation(ang, 4, 'X') @ Matrix.Translation((0, radius * 0.35, 0)) @ Matrix.Diagonal((width * 1.11, radius * 0.66, radius * 0.075, 1))
            sp = bmesh.ops.create_cube(bm, size=1.0, matrix=xf)
            ss = set(sp["verts"])
            for f in bm.faces:
                if all(v in ss for v in f.verts):
                    f.material_index = 1
    hb = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12, radius1=radius * 0.16, radius2=radius * 0.16, depth=width * 1.14, matrix=rot_x)
    hs = set(hb["verts"])
    for f in bm.faces:
        if all(v in hs for v in f.verts):
            f.material_index = 3
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mlist:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.parent = parent
    col.objects.link(obj)
    return obj


def build_breakaway_vehicle(col, name, paint_rgb, mats, cfg):
    root = bpy.data.objects.new(f"Vehicle_{name}", None)
    col.objects.link(root)

    paint = make_mat(f"Paint_{name}", paint_rgb, roughness=0.14, metallic=0.82, clearcoat=1.0)
    m = dict(mats)
    m["paint"] = paint

    # ---- 1. HIGH-DENSITY SUBDIVIDED SCULPTED DEFORMABLE CHASSIS ----
    ch_bm = bmesh.new()
    ch_mats = [paint, m["glass"], m["trim"], m["taillight"], m["engine"], m["chrome"],
               m["batt_y"], m["batt_b"], m["taxi_amber"], m["bus_cream"], m["bus_led"], m["interior"], m["carbon"]]

    def ci(mat):
        return ch_mats.index(mat)

    add_loft(ch_bm, cfg["hull"], ci(paint), bevel=0.055, subdivide_cuts=1)
    if cfg.get("cabin"):
        add_loft(ch_bm, cfg["cabin"], ci(m["glass"]), bevel=0.04, subdivide_cuts=1)
        # Mathematically exact A-pillars, B-pillars & C-pillars hugging the cabin loft corners!
        cab = cfg["cabin"]
        # cab entries: (y, z_bot, z_top, hw_bot, hw_top)
        rear_s, mid_r, mid_f, front_s = cab[0], cab[1], cab[2], cab[-1]
        for sx_s in (-1.0, 1.0):
            # Flush A-pillar from windshield bottom corner up to front roof corner!
            add_strut(
                ch_bm,
                (sx_s * (front_s[3] - 0.03), front_s[0] - 0.02, front_s[1] + 0.02),
                (sx_s * (mid_f[4] - 0.03),   mid_f[0] + 0.02,   mid_f[2] - 0.01),
                0.055, 0.065, ci(m["trim"])
            )
            # Sleek B-pillar between front & rear side windows!
            bm_y = (mid_r[0] + mid_f[0]) * 0.5
            add_strut(
                ch_bm,
                (sx_s * (mid_f[3] - 0.02), bm_y, mid_f[1] + 0.02),
                (sx_s * (mid_f[4] - 0.02), bm_y, mid_f[2] - 0.01),
                0.050, 0.085, ci(m["trim"])
            )
            # Swept painted C-pillar from rear deck corner up to rear roof corner!
            add_strut(
                ch_bm,
                (sx_s * (rear_s[3] - 0.03), rear_s[0] + 0.02, rear_s[1] + 0.02),
                (sx_s * (mid_r[4] - 0.03),  mid_r[0] - 0.02,  mid_r[2] - 0.01),
                0.075, 0.095, ci(paint)
            )
    if cfg.get("roof_cap"):
        rc = cfg["roof_cap"]
        add_box(ch_bm, 0, rc[0], rc[1], rc[2], rc[3], rc[4], ci(m[rc[5]]), bevel=0.025)

    # Sculpted lower carbon side skirts & metallic grille (keeps body lines ultra-clean & flush!)
    ws_cfg = cfg["wheels"]
    fy = cfg["front_y"]
    ry = cfg["rear_y"]
    hw = cfg["half_w"]
    hl_z = cfg["light_z"]
    if name != "bus":
        for sx in (-hw * 0.96, hw * 0.96):
            add_box(ch_bm, sx, (ws_cfg["fy"] + ws_cfg["ry"]) * 0.5, 0.23, 0.06, abs(ws_cfg["fy"] - ws_cfg["ry"]) - ws_cfg["r"] * 2.15, 0.08, ci(m["carbon"]), bevel=0.015)
        # Sculpted front radiator grille mesh & chrome surround
        add_box(ch_bm, 0.0, fy - 0.03, hl_z - 0.08, hw * 0.96, 0.08, 0.20, ci(m["trim"]), bevel=0.02)
        add_box(ch_bm, 0.0, fy + 0.01, hl_z - 0.08, hw * 0.98, 0.03, 0.035, ci(m["chrome"]))
        # Exposed metallic V12 / V8 engine block inside front bay (revealed when hood rips off!!)
        eng_y = cfg.get("hood_y", fy - 0.72)
        eng_z = cfg.get("hood_z", 0.78) - 0.19
        add_box(ch_bm, 0.0, eng_y, eng_z, 0.68, 0.74, 0.30, ci(m["engine"]))
        add_box(ch_bm, -0.22, eng_y, eng_z + 0.16, 0.16, 0.60, 0.07, ci(m["chrome"]))
        add_box(ch_bm, 0.22, eng_y, eng_z + 0.16, 0.16, 0.60, 0.07, ci(m["chrome"]))
        # Sculpted interior front seats, UK right-hand steering wheel, console & dashboard visible through glass!
        for seat_x in (-0.34, 0.34):
            add_box(ch_bm, seat_x, -0.22, 0.86, 0.34, 0.16, 0.46, ci(m["interior"]), rx=-0.16, bevel=0.03)
        add_box(ch_bm, 0.0, 0.42, 0.86, hw * 1.24, 0.28, 0.20, ci(m["interior"]), bevel=0.03)
        add_box(ch_bm, 0.0, -0.04, 0.62, 0.24, 0.92, 0.22, ci(m["interior"]), bevel=0.02)
        add_box(ch_bm, 0.34, 0.22, 0.94, 0.26, 0.05, 0.26, ci(m["trim"]), rx=-0.38, bevel=0.04)

    # Taillight bar on chassis rear
    add_box(ch_bm, 0.0, ry - 0.02, hl_z + 0.10, hw * 1.56, 0.08, 0.11, ci(m["taillight"]))

    # Special trim per London class
    if name == "police":
        for i, cy in enumerate([-1.72, -1.12, -0.52, 0.08, 0.68, 1.28, 1.82]):
            tm = ci(m["batt_b"]) if i % 2 == 0 else ci(m["batt_y"])
            bm_c = ci(m["batt_y"]) if i % 2 == 0 else ci(m["batt_b"])
            for sx in (-hw - 0.01, hw + 0.01):
                add_box(ch_bm, sx, cy, 0.78, 0.03, 0.56, 0.18, tm)
                add_box(ch_bm, sx, cy, 0.59, 0.03, 0.56, 0.18, bm_c)
        add_box(ch_bm, 0.0, ry - 0.04, 0.62, hw * 1.65, 0.05, 0.34, ci(m["batt_y"]))
    elif name == "taxi":
        add_box(ch_bm, 0.0, 0.74, 1.96, 0.52, 0.24, 0.17, ci(m["taxi_amber"]), bevel=0.03)
        add_box(ch_bm, 0.0, fy + 0.01, 0.68, 0.60, 0.08, 0.48, ci(m["chrome"]))
    elif name == "bus":
        for sx in (-hw - 0.01, hw + 0.01):
            add_box(ch_bm, sx, -0.1, 1.62, 0.06, 8.8, 1.05, ci(m["glass"]))
            add_box(ch_bm, sx, -0.1, 3.35, 0.06, 9.1, 1.05, ci(m["glass"]))
        add_box(ch_bm, 0.0, fy + 0.01, 3.35, 2.20, 0.06, 1.10, ci(m["glass"]))
        add_box(ch_bm, 0.0, fy + 0.03, 2.48, 1.60, 0.08, 0.34, ci(m["bus_led"]))

    bmesh.ops.recalc_face_normals(ch_bm, faces=ch_bm.faces)
    ch_mesh = bpy.data.meshes.new(f"{name}_chassis_deformable")
    ch_bm.to_mesh(ch_mesh)
    ch_bm.free()
    for mt in ch_mats:
        ch_mesh.materials.append(mt)
    ch_obj = bpy.data.objects.new("chassis_deformable", ch_mesh)
    ch_obj.parent = root
    col.objects.link(ch_obj)

    # ---- 2. SLEEK PAINT-MATCHED BREAKAWAY FRONT BUMPER & CARBON SPLITTER (part_bumper_F) ----
    make_part_obj(col, root, "part_bumper_F", (0.0, fy + 0.01, 0.33), [paint, m["carbon"], m["plate_f"], m["trim"]], lambda bm: (
        add_box(bm, 0, 0, 0.02, hw * 1.68, 0.18, 0.20, 0, bevel=0.04),
        add_box(bm, 0, 0.03, -0.09, hw * 1.72, 0.22, 0.045, 1, bevel=0.015),
        add_box(bm, 0, 0.10, 0.01, 0.48, 0.025, 0.10, 2),
        add_box(bm, 0, 0.07, 0.04, hw * 0.92, 0.06, 0.11, 3),
    ))

    # ---- 3. SLEEK BREAKAWAY REAR BUMPER, CARBON DIFFUSER & TWIN EXHAUSTS (part_bumper_R) ----
    make_part_obj(col, root, "part_bumper_R", (0.0, ry - 0.01, 0.36), [paint, m["carbon"], m["plate_r"], m["chrome"]], lambda bm: (
        add_box(bm, 0, 0, 0.03, hw * 1.68, 0.18, 0.22, 0, bevel=0.04),
        add_box(bm, 0, -0.02, -0.08, hw * 1.56, 0.18, 0.09, 1, bevel=0.02),
        add_box(bm, 0, -0.10, 0.05, 0.48, 0.025, 0.10, 2),
        add_box(bm, -0.48, -0.10, -0.07, 0.10, 0.12, 0.08, 3),
        add_box(bm, 0.48, -0.10, -0.07, 0.10, 0.12, 0.08, 3),
    ))

    # ---- 4. FLUSH BREAKAWAY DETACHABLE HOOD / BONNET (part_hood) ----
    if name != "bus":
        hy = cfg.get("hood_y", fy - 0.72)
        hz = cfg.get("hood_z", 0.84)
        hlen = cfg.get("hood_len", 1.25)
        make_part_obj(col, root, "part_hood", (0.0, hy, hz), [paint, m["carbon"]], lambda bm: (
            add_box(bm, 0, 0, 0, hw * 1.38, hlen, 0.05, 0, rx=-0.12, bevel=0.02),
            add_box(bm, 0, -0.08, 0.028, hw * 0.42, hlen * 0.36, 0.02, 1, rx=-0.12),
        ))

        # ---- 5. FLUSH BREAKAWAY LEFT & RIGHT DOORS WITH AERODYNAMIC MIRRORS (part_door_L, part_door_R) ----
        dy = cfg.get("door_y", 0.05)
        dz = cfg.get("door_z", 0.64)
        for side_name, sx in [("part_door_L", -hw * 1.015), ("part_door_R", hw * 1.015)]:
            msx = -0.11 if sx < 0 else 0.11
            make_part_obj(col, root, side_name, (sx, dy, dz), [paint, m["trim"]], lambda bm, msx=msx: (
                add_box(bm, 0, 0, 0, 0.05, 1.26, 0.50, 0, bevel=0.015),
                add_box(bm, msx, 0.44, 0.30, 0.18, 0.11, 0.075, 0, bevel=0.02),
                add_box(bm, msx * 0.25, -0.26, 0.10, 0.035, 0.16, 0.03, 1),
            ))

    # ---- 6. BREAKAWAY REAR SPOILER (Supercar & Coupe) ----
    if name in ("supercar", "coupe"):
        sp_z = 1.22 if name == "coupe" else 0.99
        make_part_obj(col, root, "part_spoiler", (0.0, ry + 0.12, sp_z), [m["carbon"]], lambda bm: (
            add_box(bm, 0, 0, 0.08, hw * 1.84, 0.28, 0.05, 0, rx=-0.08),
            add_box(bm, -0.46, 0.04, -0.06, 0.06, 0.20, 0.24, 0),
            add_box(bm, 0.46, 0.04, -0.06, 0.06, 0.20, 0.24, 0),
        ))

    # ---- 7. FLUSH UV-MAPPED SHATTERABLE FRONT WINDSHIELD (part_windshield) ----
    ws_y = cfg.get("ws_y", 0.72)
    ws_z = cfg.get("ws_z", 1.12)
    ws_rx = cfg.get("ws_rx", 0.82)
    ws_h = cfg.get("ws_h", 0.68)
    make_part_obj(col, root, "part_windshield", (0.0, ws_y, ws_z), [m["windshield"]], lambda bm: (
        add_box(bm, 0, 0, 0, hw * 1.28, 0.04, ws_h, 0, rx=ws_rx),
    ), uv_quad=True)

    # ---- 8. SLEEK RECESSED BEZEL LED HEADLIGHTS & AMBER TURN INDICATORS ----
    for hname, sx in [("part_headlight_L", -hw * 0.66), ("part_headlight_R", hw * 0.66)]:
        make_part_obj(col, root, hname, (sx, fy - 0.03, hl_z), [m["headlight"], m["trim"], m["chrome"]], lambda bm: (
            add_box(bm, 0, -0.02, 0, 0.38, 0.14, 0.15, 1, bevel=0.022),        # Dark smoked housing bezel
            add_box(bm, 0, 0.02, -0.02, 0.32, 0.08, 0.055, 0, bevel=0.010),    # Crisp LED DRL strip
            add_box(bm, -0.07, 0.025, 0.025, 0.09, 0.07, 0.065, 0, bevel=0.012), # Inner projector lens
            add_box(bm, 0.07, 0.025, 0.025, 0.09, 0.07, 0.065, 2, bevel=0.012),  # Outer chrome projector ring
        ))
    for iname, sx in [("indicator_L", -hw * 0.86), ("indicator_R", hw * 0.86)]:
        make_part_obj(col, root, iname, (sx, fy - 0.06, hl_z - 0.06), [m["indicator"]], lambda bm: (
            add_box(bm, 0, 0, 0, 0.14, 0.12, 0.08, 0),
            add_box(bm, 0, ry - fy + 0.08, 0.12, 0.16, 0.10, 0.08, 0),
        ))

    # ---- 9. BREAKAWAY POLICE LIGHTBARS ----
    if name == "police":
        make_part_obj(col, root, "lightbar_blue", (-0.34, -0.05, 1.62), [m["police_b"]], lambda bm: (
            add_box(bm, 0, 0, 0, 0.52, 0.22, 0.14, 0, bevel=0.02),
        ))
        make_part_obj(col, root, "lightbar_red", (0.34, -0.05, 1.62), [m["police_r"]], lambda bm: (
            add_box(bm, 0, 0, 0, 0.52, 0.22, 0.14, 0, bevel=0.02),
        ))

    # ---- 10. SEPARATE STEERING & SPINNING WHEELS ----
    ws = cfg["wheels"]
    r, w, tr, wfy, wry = ws["r"], ws["w"], ws["track"], ws["fy"], ws["ry"]
    create_wheel(col, root, "wheel_FL", (-tr, wfy, r), r, w, m)
    create_wheel(col, root, "wheel_FR", (tr, wfy, r), r, w, m)
    create_wheel(col, root, "wheel_RL", (-tr, wry, r), r, w, m)
    create_wheel(col, root, "wheel_RR", (tr, wry, r), r, w, m)

    # Export individual GLB
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    root.select_set(True)
    for c in root.children_recursive:
        c.select_set(True)
    glb = os.path.join(OUT_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format='GLB', use_selection=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_yup=True, export_apply=True,
    )
    print(f"  Exported breakaway vehicle {name}.glb ({os.path.getsize(glb) / 1024:.1f} KB)")
    return root


def main():
    print("=== Modeling Breakaway Deformable London Fleet in Blender ===")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    col = bpy.context.scene.collection
    mats = create_mats()

    specs = [
        ("supercar", (0.00, 0.20, 0.44), {
            "hull": [(-2.22, 0.30, 0.88, 0.92, 0.88), (-1.40, 0.22, 0.94, 0.99, 0.96), (0.60, 0.20, 0.90, 0.99, 0.94),
                     (1.65, 0.21, 0.78, 0.95, 0.90), (2.30, 0.24, 0.56, 0.82, 0.74)],
            "cabin": [(-1.52, 0.88, 0.98, 0.78, 0.62), (-0.82, 0.88, 1.28, 0.80, 0.62),
                      (0.28, 0.88, 1.28, 0.78, 0.62), (0.98, 0.84, 0.90, 0.76, 0.68)],
            "roof_cap": (-0.28, 1.285, 1.12, 1.05, 0.05, "paint"),
            "front_y": 2.30, "rear_y": -2.22, "half_w": 0.98, "light_z": 0.62,
            "hood_y": 1.54, "hood_z": 0.79, "hood_len": 1.24, "door_y": 0.02, "door_z": 0.56,
            "ws_y": 0.66, "ws_z": 1.10, "ws_rx": 0.96, "ws_h": 0.70,
            "wheels": {"r": 0.36, "w": 0.29, "track": 0.93, "fy": 1.38, "ry": -1.36},
        }),
        ("coupe", (0.72, 0.07, 0.09), {
            "hull": [(-2.10, 0.28, 0.88, 0.94, 0.90), (-1.15, 0.22, 0.90, 0.96, 0.92),
                     (0.75, 0.22, 0.84, 0.93, 0.88), (1.72, 0.22, 0.72, 0.88, 0.82), (2.15, 0.24, 0.52, 0.78, 0.68)],
            "cabin": [(-1.50, 0.86, 1.00, 0.76, 0.58), (-0.65, 0.86, 1.30, 0.78, 0.60),
                      (0.28, 0.84, 1.29, 0.76, 0.60), (0.98, 0.80, 0.88, 0.74, 0.66)],
            "roof_cap": (-0.20, 1.325, 1.04, 0.90, 0.045, "paint"),
            "front_y": 2.15, "rear_y": -2.10, "half_w": 0.95, "light_z": 0.60,
            "hood_y": 1.48, "hood_z": 0.74, "hood_len": 1.12, "door_y": 0.0, "door_z": 0.56,
            "ws_y": 0.65, "ws_z": 1.10, "ws_rx": 0.92, "ws_h": 0.68,
            "wheels": {"r": 0.35, "w": 0.28, "track": 0.90, "fy": 1.28, "ry": -1.26},
        }),
        ("taxi", (0.04, 0.04, 0.05), {
            "hull": [(-2.20, 0.30, 1.02, 0.92, 0.90), (0.95, 0.28, 1.04, 0.94, 0.92),
                     (1.90, 0.28, 0.98, 0.90, 0.84), (2.24, 0.30, 0.80, 0.84, 0.76)],
            "cabin": [(-2.02, 1.00, 1.84, 0.86, 0.76), (-1.40, 1.00, 1.88, 0.88, 0.78),
                      (0.62, 1.00, 1.88, 0.88, 0.78), (1.14, 1.00, 1.08, 0.84, 0.78)],
            "roof_cap": (-0.40, 1.91, 1.44, 2.10, 0.07, "paint"),
            "front_y": 2.24, "rear_y": -2.20, "half_w": 0.93, "light_z": 0.72,
            "hood_y": 1.66, "hood_z": 1.01, "hood_len": 1.02, "door_y": -0.10, "door_z": 0.66,
            "ws_y": 0.90, "ws_z": 1.46, "ws_rx": 0.45, "ws_h": 0.72,
            "wheels": {"r": 0.36, "w": 0.24, "track": 0.88, "fy": 1.40, "ry": -1.35},
        }),
        ("police", (0.92, 0.94, 0.96), {
            "hull": [(-2.30, 0.28, 0.96, 0.93, 0.90), (0.95, 0.26, 0.96, 0.95, 0.92),
                     (1.95, 0.26, 0.88, 0.90, 0.84), (2.36, 0.28, 0.68, 0.84, 0.76)],
            "cabin": [(-2.08, 0.94, 1.46, 0.84, 0.70), (-1.42, 0.94, 1.50, 0.86, 0.72),
                      (0.42, 0.94, 1.50, 0.86, 0.72), (1.14, 0.90, 1.00, 0.82, 0.76)],
            "roof_cap": (-0.52, 1.525, 1.34, 1.94, 0.06, "paint"),
            "front_y": 2.36, "rear_y": -2.30, "half_w": 0.94, "light_z": 0.68,
            "hood_y": 1.70, "hood_z": 0.93, "hood_len": 1.12, "door_y": -0.05, "door_z": 0.62,
            "ws_y": 0.79, "ws_z": 1.26, "ws_rx": 0.78, "ws_h": 0.68,
            "wheels": {"r": 0.36, "w": 0.25, "track": 0.89, "fy": 1.46, "ry": -1.42},
        }),
        ("suv", (0.06, 0.08, 0.12), {
            "hull": [(-2.38, 0.36, 1.18, 1.02, 0.99), (1.05, 0.34, 1.20, 1.04, 1.00),
                     (2.14, 0.34, 1.14, 1.00, 0.94), (2.44, 0.38, 0.96, 0.95, 0.88)],
            "cabin": [(-2.20, 1.16, 1.84, 0.94, 0.82), (-1.40, 1.16, 1.88, 0.96, 0.84),
                      (0.62, 1.16, 1.88, 0.96, 0.84), (1.26, 1.14, 1.24, 0.92, 0.86)],
            "roof_cap": (-0.45, 1.91, 1.58, 2.30, 0.06, "trim"),
            "front_y": 2.44, "rear_y": -2.38, "half_w": 1.02, "light_z": 0.92,
            "hood_y": 1.80, "hood_z": 1.17, "hood_len": 1.12, "door_y": -0.05, "door_z": 0.78,
            "ws_y": 0.95, "ws_z": 1.56, "ws_rx": 0.58, "ws_h": 0.72,
            "wheels": {"r": 0.42, "w": 0.29, "track": 0.96, "fy": 1.52, "ry": -1.48},
        }),
        ("van", (0.91, 0.92, 0.94), {
            "hull": [(-2.62, 0.34, 2.25, 0.98, 0.92), (1.15, 0.32, 2.25, 0.98, 0.92),
                     (1.85, 0.32, 1.32, 0.96, 0.90), (2.50, 0.34, 1.08, 0.92, 0.84)],
            "cabin": None, "roof_cap": None,
            "front_y": 2.50, "rear_y": -2.62, "half_w": 0.97, "light_z": 0.88,
            "hood_y": 2.12, "hood_z": 1.22, "hood_len": 0.68, "door_y": 1.10, "door_z": 0.82,
            "ws_y": 1.54, "ws_z": 1.78, "ws_rx": 0.55, "ws_h": 0.72,
            "wheels": {"r": 0.39, "w": 0.26, "track": 0.92, "fy": 1.62, "ry": -1.62},
        }),
        ("bus", (0.78, 0.05, 0.06), {
            "hull": [(-5.05, 0.34, 4.30, 1.26, 1.22), (4.72, 0.34, 4.30, 1.26, 1.22), (5.08, 0.38, 4.18, 1.22, 1.14)],
            "cabin": None,
            "roof_cap": (0.0, 4.35, 2.24, 9.55, 0.07, "bus_cream"),
            "front_y": 5.08, "rear_y": -5.05, "half_w": 1.26, "light_z": 0.74,
            "ws_y": 5.10, "ws_z": 1.55, "ws_rx": 0.06, "ws_h": 1.22,
            "wheels": {"r": 0.52, "w": 0.34, "track": 1.18, "fy": 3.15, "ry": -2.95},
        }),
    ]

    roots = []
    for name, paint_rgb, cfg in specs:
        roots.append(build_breakaway_vehicle(col, name, paint_rgb, mats, cfg))

    for idx, r in enumerate(roots):
        r.location = ((idx - 3) * 6.5, 0.0, 0.0)

    # ---- METROPOLITAN POLICE NPAS HELICOPTER (EC135 / Airbus H135!) ----
    heli_root = bpy.data.objects.new("Vehicle_helicopter", None)
    col.objects.link(heli_root)
    h_bm = bmesh.new()
    h_mats = [mats["batt_b"], mats["batt_y"], mats["glass"], mats["trim"], mats["chrome"], mats["police_r"], mats["headlight"]]
    # Sculpted aerodynamic fuselage (dark Met navy blue top, bright hi-vis yellow belly!)
    add_loft(h_bm, [
        (-2.2, 0.85, 2.05, 0.65, 0.58),
        (-0.8, 0.72, 2.28, 1.05, 0.92),
        (1.2,  0.72, 2.22, 1.05, 0.88),
        (2.4,  0.80, 1.85, 0.88, 0.72),
        (3.1,  0.92, 1.35, 0.52, 0.36),
    ], 0, bevel=0.08, subdivide_cuts=1)
    # Hi-vis yellow belly stripe & tail boom
    add_box(h_bm, 0.0, 0.4, 0.82, 1.85, 3.6, 0.34, 1, bevel=0.05)
    add_box(h_bm, 0.0, -4.4, 1.72, 0.38, 4.8, 0.44, 0, bevel=0.04)
    add_box(h_bm, 0.0, -4.4, 1.54, 0.40, 4.4, 0.16, 1)
    # Tail vertical fin & Fenestron ducted tail ring
    add_box(h_bm, 0.0, -6.6, 2.15, 0.18, 1.05, 1.45, 0, bevel=0.03)
    add_box(h_bm, 0.0, -6.2, 1.68, 1.85, 0.46, 0.10, 1)
    # Bubble cockpit glass nose
    add_box(h_bm, 0.0, 2.05, 1.62, 1.72, 1.65, 0.85, 2, rx=-0.38, bevel=0.08)
    # Twin landing skids & struts
    for sx in (-1.05, 1.05):
        add_box(h_bm, sx, 0.3, 0.12, 0.12, 4.2, 0.12, 3)
        add_box(h_bm, sx * 0.85, 1.2, 0.48, 0.10, 0.12, 0.72, 3, ry=0.28 * (-1 if sx < 0 else 1))
        add_box(h_bm, sx * 0.85, -0.8, 0.48, 0.10, 0.12, 0.72, 3, ry=0.28 * (-1 if sx < 0 else 1))
    # Nose-mounted FLIR thermal camera ball + high-intensity searchlight pod!
    add_box(h_bm, 0.0, 2.95, 0.76, 0.44, 0.44, 0.44, 3, bevel=0.08)
    add_box(h_bm, 0.55, 2.40, 0.82, 0.32, 0.42, 0.32, 6)
    # Red anti-collision strobe on tail top
    add_box(h_bm, 0.0, -6.65, 2.92, 0.20, 0.20, 0.20, 5)
    # Rotor mast hub
    add_box(h_bm, 0.0, 0.2, 2.52, 0.28, 0.28, 0.65, 4)

    bmesh.ops.recalc_face_normals(h_bm, faces=h_bm.faces)
    h_mesh = bpy.data.meshes.new("helicopter_Body")
    h_bm.to_mesh(h_mesh)
    h_bm.free()
    for mt in h_mats:
        h_mesh.materials.append(mt)
    h_obj = bpy.data.objects.new("helicopter_Body", h_mesh)
    h_obj.parent = heli_root
    col.objects.link(h_obj)

    # Separate spinning Main Rotor (4 blades!) & Tail Rotor!
    make_part_obj(col, heli_root, "rotor_main", (0.0, 0.2, 2.86), [mats["trim"], mats["batt_y"]], lambda bm: (
        add_box(bm, 0, 0, 0, 9.6, 0.26, 0.05, 0),
        add_box(bm, 0, 0, 0, 0.26, 9.6, 0.05, 0),
        add_box(bm, 4.6, 0, 0, 0.42, 0.27, 0.06, 1),
        add_box(bm, -4.6, 0, 0, 0.42, 0.27, 0.06, 1),
        add_box(bm, 0, 4.6, 0, 0.27, 0.42, 0.06, 1),
        add_box(bm, 0, -4.6, 0, 0.27, 0.42, 0.06, 1),
    ))
    make_part_obj(col, heli_root, "rotor_tail", (0.24, -6.55, 2.05), [mats["trim"]], lambda bm: (
        add_box(bm, 0, 0, 0, 0.05, 1.35, 0.14, 0),
        add_box(bm, 0, 0, 0, 0.05, 0.14, 1.35, 0),
    ))

    bpy.ops.object.select_all(action='DESELECT')
    heli_root.select_set(True)
    for c in heli_root.children_recursive:
        c.select_set(True)
    h_glb = os.path.join(OUT_DIR, "helicopter.glb")
    bpy.ops.export_scene.gltf(
        filepath=h_glb, export_format='GLB', use_selection=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_yup=True, export_apply=True,
    )
    print(f"  Exported Met Police helicopter.glb ({os.path.getsize(h_glb) / 1024:.1f} KB)")
    heli_root.location = (28.0, 0.0, 0.0)

    # ---- SPORTS SUPERBIKE (Ducati / Triumph SW7!) ----
    moto_root = bpy.data.objects.new("Vehicle_motorbike", None)
    col.objects.link(moto_root)
    moto_paint = make_mat("Paint_motorbike", (0.82, 0.08, 0.10), roughness=0.14, metallic=0.80, clearcoat=1.0)
    mb_bm = bmesh.new()
    mb_mats = [moto_paint, mats["carbon"], mats["chrome"], mats["trim"], mats["glass"], mats["headlight"], mats["taillight"], mats["engine"]]
    # Sculpted aerodynamic fuel tank, nose fairing & tail cowl
    add_loft(mb_bm, [
        (-1.05, 0.72, 0.96, 0.14, 0.10),
        (-0.35, 0.56, 0.86, 0.24, 0.20),
        (0.28,  0.46, 1.04, 0.26, 0.22),
        (0.86,  0.52, 0.98, 0.24, 0.18),
        (1.16,  0.58, 0.82, 0.14, 0.09),
    ], 0, bevel=0.03, subdivide_cuts=1)
    # Exposed engine block, twin exhaust pipes, tinted bubble windscreen, handlebars & seat!
    add_box(mb_bm, 0.0, 0.08, 0.50, 0.34, 0.56, 0.36, 7, bevel=0.02)
    for sx in (-0.21, 0.21):
        add_box(mb_bm, sx, -0.58, 0.44, 0.09, 0.88, 0.10, 2, rx=0.14)
    add_box(mb_bm, 0.0, 0.78, 1.06, 0.32, 0.045, 0.34, 4, rx=0.86, bevel=0.01)
    add_box(mb_bm, 0.0, 0.62, 0.98, 0.68, 0.06, 0.05, 3)
    add_box(mb_bm, 0.0, -0.26, 0.84, 0.28, 0.62, 0.09, 1, bevel=0.02)
    add_box(mb_bm, 0.0, 1.14, 0.74, 0.24, 0.10, 0.12, 5)
    add_box(mb_bm, 0.0, -1.06, 0.88, 0.18, 0.08, 0.08, 6)
    # Front forks
    for sx in (-0.12, 0.12):
        add_box(mb_bm, sx, 0.76, 0.64, 0.05, 0.06, 0.66, 2, rx=-0.34)
    bmesh.ops.recalc_face_normals(mb_bm, faces=mb_bm.faces)
    mb_mesh = bpy.data.meshes.new("motorbike_chassis_deformable")
    mb_bm.to_mesh(mb_mesh)
    mb_bm.free()
    for mt in mb_mats:
        mb_mesh.materials.append(mt)
    mb_obj = bpy.data.objects.new("chassis_deformable", mb_mesh)
    mb_obj.parent = moto_root
    col.objects.link(mb_obj)
    create_wheel(col, moto_root, "wheel_FL", (0.0, 0.82, 0.33), 0.33, 0.16, mats)
    create_wheel(col, moto_root, "wheel_RL", (0.0, -0.78, 0.33), 0.33, 0.21, mats)

    bpy.ops.object.select_all(action='DESELECT')
    moto_root.select_set(True)
    for c in moto_root.children_recursive:
        c.select_set(True)
    m_glb = os.path.join(OUT_DIR, "motorbike.glb")
    bpy.ops.export_scene.gltf(
        filepath=m_glb, export_format='GLB', use_selection=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_yup=True, export_apply=True,
    )
    print(f"  Exported Imperial Superbike motorbike.glb ({os.path.getsize(m_glb) / 1024:.1f} KB)")
    moto_root.location = (-26.0, 0.0, 0.0)

    # ---- ICONIC LONDON SANTANDER CYCLE (BORIS BIKE!) ----
    sb_root = bpy.data.objects.new("Vehicle_santander_bike", None)
    col.objects.link(sb_root)
    sb_paint = make_mat("Paint_santander_bike", (0.82, 0.07, 0.08), roughness=0.22, metallic=0.45, clearcoat=0.8)
    sb_bm = bmesh.new()
    sb_mats = [sb_paint, mats["trim"], mats["chrome"], mats["headlight"], mats["taillight"]]
    add_box(sb_bm, 0.0, 0.05, 0.62, 0.07, 1.10, 0.07, 0, rx=0.28)
    add_box(sb_bm, 0.0, -0.22, 0.72, 0.06, 0.06, 0.66, 0)
    add_box(sb_bm, 0.0, 0.56, 0.76, 0.06, 0.06, 0.68, 2, rx=-0.22)
    add_box(sb_bm, 0.0, 0.48, 1.06, 0.58, 0.05, 0.05, 2)
    # Iconic front Santander luggage basket!
    add_box(sb_bm, 0.0, 0.72, 0.90, 0.34, 0.28, 0.20, 1)
    add_box(sb_bm, 0.0, -0.22, 1.04, 0.20, 0.28, 0.08, 1)
    add_box(sb_bm, 0.0, 0.88, 0.90, 0.08, 0.06, 0.08, 3)
    add_box(sb_bm, 0.0, -0.84, 0.68, 0.08, 0.06, 0.08, 4)
    bmesh.ops.recalc_face_normals(sb_bm, faces=sb_bm.faces)
    sb_mesh = bpy.data.meshes.new("santander_chassis_deformable")
    sb_bm.to_mesh(sb_mesh)
    sb_bm.free()
    for mt in sb_mats:
        sb_mesh.materials.append(mt)
    sb_obj = bpy.data.objects.new("chassis_deformable", sb_mesh)
    sb_obj.parent = sb_root
    col.objects.link(sb_obj)
    create_wheel(col, sb_root, "wheel_FL", (0.0, 0.68, 0.33), 0.33, 0.07, mats)
    create_wheel(col, sb_root, "wheel_RL", (0.0, -0.68, 0.33), 0.33, 0.07, mats)

    bpy.ops.object.select_all(action='DESELECT')
    sb_root.select_set(True)
    for c in sb_root.children_recursive:
        c.select_set(True)
    sb_glb = os.path.join(OUT_DIR, "santander_bike.glb")
    bpy.ops.export_scene.gltf(
        filepath=sb_glb, export_format='GLB', use_selection=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_yup=True, export_apply=True,
    )
    print(f"  Exported Santander Cycle santander_bike.glb ({os.path.getsize(sb_glb) / 1024:.1f} KB)")
    sb_root.location = (-31.0, 0.0, 0.0)

    # ---- LONDON UNDERGROUND PICCADILLY / DISTRICT LINE TUBE TRAIN (3-CAR CONSIST!) ----
    tube_root = bpy.data.objects.new("Vehicle_tube_train", None)
    col.objects.link(tube_root)
    t_white = make_mat("Tube_White", (0.88, 0.90, 0.92), roughness=0.22, metallic=0.25, clearcoat=0.7)
    t_blue = make_mat("Tube_Blue", (0.04, 0.14, 0.46), roughness=0.24, metallic=0.30, clearcoat=0.7)
    t_red = make_mat("Tube_Red", (0.80, 0.06, 0.08), roughness=0.20, metallic=0.25, clearcoat=0.8)
    t_glow = make_mat("Tube_GlowWin", (1.0, 0.94, 0.78), roughness=0.08, metallic=0.1, emissive=(1.0, 0.88, 0.62), em_str=2.2)
    tb_bm = bmesh.new()
    tb_mats = [t_white, t_blue, t_red, t_glow, mats["trim"], mats["headlight"], mats["taillight"], mats["bus_led"]]
    # 3 linked iconic curved-roof London Tube carriages along X axis!
    for car_i in (-1, 0, 1):
        cx = car_i * 15.8
        # Main white upper body & TfL deep blue lower skirt
        add_box(tb_bm, cx, 0.0, 1.85, 15.2, 2.75, 2.35, 0, bevel=0.18)
        add_box(tb_bm, cx, 0.0, 0.86, 15.24, 2.80, 0.72, 1)
        # Iconic red sliding passenger doors & glowing warm interior cabin windows!
        for dx_d in (-5.2, -1.6, 2.0, 5.4):
            add_box(tb_bm, cx + dx_d, 0.0, 1.72, 1.45, 2.82, 1.95, 2)
        for dx_w in (-3.4, 0.2, 3.7):
            add_box(tb_bm, cx + dx_w, 0.0, 2.02, 1.85, 2.81, 0.92, 3)
        # Bogie underframe
        add_box(tb_bm, cx, 0.0, 0.35, 14.0, 2.30, 0.48, 4)
    # Red curved cab fronts at both ends + glowing destination board & headlights!
    for end_s in (-1, 1):
        ex = end_s * 23.45
        add_box(tb_bm, ex, 0.0, 1.75, 0.35, 2.68, 2.45, 2, bevel=0.10)
        add_box(tb_bm, ex + end_s * 0.16, 0.0, 2.15, 0.08, 2.10, 0.85, 3)
        add_box(tb_bm, ex + end_s * 0.18, 0.0, 2.72, 0.08, 1.45, 0.26, 7)
        for hy in (-0.82, 0.82):
            add_box(tb_bm, ex + end_s * 0.18, hy, 1.08, 0.10, 0.26, 0.22, 5 if end_s > 0 else 6)
    bmesh.ops.recalc_face_normals(tb_bm, faces=tb_bm.faces)
    tb_mesh = bpy.data.meshes.new("tube_train_Body")
    tb_bm.to_mesh(tb_mesh)
    tb_bm.free()
    for mt in tb_mats:
        tb_mesh.materials.append(mt)
    tb_obj = bpy.data.objects.new("tube_train_Body", tb_mesh)
    tb_obj.parent = tube_root
    col.objects.link(tb_obj)

    bpy.ops.object.select_all(action='DESELECT')
    tube_root.select_set(True)
    for c in tube_root.children_recursive:
        c.select_set(True)
    t_glb = os.path.join(OUT_DIR, "tube_train.glb")
    bpy.ops.export_scene.gltf(
        filepath=t_glb, export_format='GLB', use_selection=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_yup=True, export_apply=True,
    )
    print(f"  Exported London Underground tube_train.glb ({os.path.getsize(t_glb) / 1024:.1f} KB)")
    tube_root.location = (0.0, -18.0, 0.0)

    blend_path = os.path.join(SCRIPT_DIR, "vehicles_imperial.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender deformable vehicle showcase: {blend_path}")


if __name__ == "__main__":
    main()

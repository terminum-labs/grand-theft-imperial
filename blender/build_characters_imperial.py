"""
Photorealistic Sculpted Blender 5.3 Character, Crowd, Seated Driver & 3D Handheld Prop Builder!
Creates Subdivision-smoothed anatomical 2-joint human rigs with procedural PBR fabric weave & skin textures:
  1. public/models/characters/player_hero.glb
       - Full articulated hierarchy: hips -> spine/chest -> neck/head,
         shoulder_L/R -> elbow_L/R -> hand_L/R, hip_L/R -> knee_L/R -> foot_L/R
       - Sculpted head (jaw, nose, brow, ears, eyes, styled hair, sunglasses, toggleable helmet)
       - Tailored collared jacket with lapels, layered shirt, belt, trouser cuffs & sculpted sneakers
       - Visible 3D handheld props parented to hand_R: prop_smartphone, prop_carbine (+ muzzle_flash),
         prop_c4 (blinking LED), prop_emp (glowing cyan pulse launcher!)
  2. public/models/characters/pedestrian_base.glb
       - Clean 2-joint articulated Londoner rig with toggleable archetype accessories:
         prop_backpack, prop_scarf, prop_camera, prop_hivis, prop_police_cap, prop_phone, prop_umbrella
  3. public/models/characters/driver_seated.glb
       - Sculpted seated driver (upper torso, head, hair, steering-wheel arms + optional police hi-vis/cap)
         for placing inside every car, cab, police ARV, SUV, van & double-decker bus!
  4. blender/characters_imperial.blend (showcase scene for close-up Blender AgX verification!)
"""

import os
import sys
import math
import numpy as np
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models", "characters")
TEX_DIR = os.path.join(SCRIPT_DIR, "textures_cache")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)

if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
from textures_imperial import _fbm, _value_noise, build_pbr_mat, simple_pbr


def _make_tintable_pbr_mat(name, tex_dir, lum_arr, default_rgb, rough_arr, height_arr, bump_strength=0.18):
    """Build a tintable PBR fabric/skin material: neutral grayscale micro-texture * baseColorFactor!
    In Blender AND Three.js, changing mat.color cleanly recolors jackets/coats/skin while keeping weave & pores!"""
    rgb_neutral = np.repeat(np.clip(lum_arr, 0.72, 1.0)[..., None], 3, axis=2)
    mat = build_pbr_mat(name, tex_dir, rgb_neutral, rough_arr, height_arr, bump_strength=bump_strength)
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bc_inp = bsdf.inputs["Base Color"]
    if bc_inp.is_linked:
        src_sock = bc_inp.links[0].from_socket
        nt.links.remove(bc_inp.links[0])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[7].default_value = (*default_rgb, 1.0)  # B color -> exported cleanly as glTF baseColorFactor!
        nt.links.new(src_sock, mix.inputs[6])              # A color = grayscale fabric weave texture!
        nt.links.new(mix.outputs[2], bc_inp)
    return mat


def create_character_materials():
    """Generate tactile PBR fabric weave (wool/denim/cotton), warm skin, leather & prop materials!"""
    mats = {}
    S = 256
    yy, xx = np.mgrid[0:S, 0:S]

    # 1. Woven Tailored Wool / Jacket Fabric PBR (neutral weave texture * tintable color factor!)
    twill = 0.5 + 0.5 * np.sin((xx + yy) * 0.65) * np.sin((xx - yy) * 0.35)
    fn = _fbm(S, S, scales=(32, 8, 4), weights=(0.45, 0.35, 0.20), seed=301)
    jk_lum = 0.84 + 0.10 * fn + 0.06 * twill
    mats["jacket"] = _make_tintable_pbr_mat(
        "Char_Jacket", TEX_DIR, jk_lum, (0.08, 0.17, 0.32),
        0.72 + 0.12 * (1 - twill), 0.4 + 0.4 * twill + 0.2 * fn, bump_strength=0.18
    )

    # 2. Denim / Tailored Trouser Fabric PBR (neutral twill * tintable color factor!)
    den = 0.5 + 0.5 * np.sin((xx * 2 + yy) * 0.55)
    dn = _fbm(S, S, scales=(32, 8, 4), weights=(0.5, 0.3, 0.2), seed=302)
    pt_lum = 0.84 + 0.10 * dn + 0.06 * den
    mats["pants"] = _make_tintable_pbr_mat(
        "Char_Pants", TEX_DIR, pt_lum, (0.12, 0.13, 0.18),
        0.80 + 0.10 * (1 - den), 0.45 + 0.35 * den + 0.2 * dn, bump_strength=0.18
    )

    # 3. Warm Natural Human Skin PBR (soft porous micro-texture * diverse tintable skin tones!)
    sn = _fbm(S, S, scales=(64, 16, 4), weights=(0.5, 0.3, 0.2), seed=303)
    pore = _value_noise(S, S, 2, seed=304)
    sk_lum = 0.90 + 0.08 * sn + 0.02 * pore
    mats["skin"] = _make_tintable_pbr_mat(
        "Char_Skin", TEX_DIR, sk_lum, (0.82, 0.62, 0.49),
        0.46 + 0.12 * pore, 0.45 + 0.2 * pore, bump_strength=0.08
    )

    # 4. Crisp Shirt, Hair, Leather, Sneakers & Accessories
    mats["shirt"] = simple_pbr("Char_Shirt", (0.90, 0.91, 0.94), roughness=0.72)
    mats["hair"] = simple_pbr("Char_Hair", (0.11, 0.08, 0.06), roughness=0.68)
    mats["eye_white"] = simple_pbr("Char_EyeWhite", (0.92, 0.92, 0.90), roughness=0.15)
    mats["eye_dark"] = simple_pbr("Char_EyeDark", (0.04, 0.04, 0.05), roughness=0.08, metallic=0.1)
    mats["leather"] = simple_pbr("Char_Leather", (0.14, 0.10, 0.08), roughness=0.36, metallic=0.05)
    mats["sole"] = simple_pbr("Char_Sole", (0.90, 0.90, 0.88), roughness=0.65)
    mats["shades"] = simple_pbr("Char_Shades", (0.03, 0.04, 0.06), roughness=0.06, metallic=0.88)
    mats["helmet"] = simple_pbr("Char_Helmet", (0.95, 0.96, 0.98), roughness=0.12, metallic=0.22)
    mats["metal"] = simple_pbr("Char_Metal", (0.76, 0.79, 0.84), roughness=0.22, metallic=0.94)
    mats["gun_body"] = simple_pbr("Char_GunBody", (0.09, 0.10, 0.12), roughness=0.35, metallic=0.82)
    mats["gun_accent"] = simple_pbr("Char_GunAccent", (0.20, 0.22, 0.25), roughness=0.42, metallic=0.72)
    mats["muzzle"] = simple_pbr("Char_MuzzleFlash", (1.0, 0.86, 0.35), roughness=0.1, emissive=(1.0, 0.78, 0.22), emission_strength=8.0)
    mats["emp_glow"] = simple_pbr("Char_EMPGlow", (0.18, 0.82, 1.0), roughness=0.1, emissive=(0.15, 0.78, 1.0), emission_strength=6.0)
    mats["c4_led"] = simple_pbr("Char_C4LED", (1.0, 0.12, 0.10), roughness=0.1, emissive=(1.0, 0.10, 0.08), emission_strength=6.0)
    mats["phone_screen"] = simple_pbr("Char_PhoneScreen", (0.15, 0.65, 0.95), roughness=0.08, emissive=(0.24, 0.78, 1.0), emission_strength=2.8)
    mats["backpack"] = simple_pbr("Char_Backpack", (0.14, 0.18, 0.24), roughness=0.74)
    mats["scarf"] = simple_pbr("Char_Scarf", (0.58, 0.12, 0.16), roughness=0.86)
    mats["hivis"] = simple_pbr("Char_HiVis", (0.85, 0.94, 0.08), roughness=0.36, emissive=(0.55, 0.64, 0.05), emission_strength=0.35)
    mats["police_navy"] = simple_pbr("Char_PoliceNavy", (0.05, 0.08, 0.18), roughness=0.58)
    mats["umbrella"] = simple_pbr("Char_Umbrella", (0.08, 0.14, 0.24), roughness=0.42)
    return mats


def _make_mesh_obj(col, parent, name, loc, mat_list, build_fn, subsurf=0):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    build_fn(bm)
    for f in bm.faces:
        f.smooth = True
        for l in f.loops:
            co = l.vert.co
            l[uv].uv = (co.x * 2.2 + co.y * 1.4, co.z * 2.2)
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
    if subsurf > 0:
        mod = obj.modifiers.new("Subsurf", type='SUBSURF')
        mod.levels = subsurf
        mod.render_levels = subsurf
    return obj


def _add_tapered_limb(bm, z0, z1, rx0, ry0, rx1, ry1, mi, segs=12, rings=4):
    """Build a smooth anatomical sculpted segment along Z from z0 to z1 with mid-muscle contour."""
    ring_vs = []
    for r in range(rings + 1):
        t = r / rings
        z = z0 + (z1 - z0) * t
        # Natural anatomical mid-belly fullness
        bulge = 1.0 + 0.10 * math.sin(t * math.pi)
        rx = (rx0 * (1 - t) + rx1 * t) * bulge
        ry = (ry0 * (1 - t) + ry1 * t) * bulge
        row = []
        for s in range(segs):
            a = (s / segs) * (2 * math.pi)
            row.append(bm.verts.new((math.cos(a) * rx, math.sin(a) * ry, z)))
        ring_vs.append(row)
    for r in range(rings):
        a, b = ring_vs[r], ring_vs[r + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((a[s], a[ns], b[ns], b[s]))
            f.material_index = mi
    f_bot = bm.faces.new(tuple(reversed(ring_vs[0])))
    f_top = bm.faces.new(tuple(ring_vs[-1]))
    f_bot.material_index = mi
    f_top.material_index = mi


def _add_box(bm, cx, cy, cz, sx, sy, sz, mi, rx=0.0, ry=0.0, rz=0.0, bevel=0.0):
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


def _add_sphere(bm, cx, cy, cz, rx, ry, rz, mi, subs=2):
    xf = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((rx, ry, rz, 1.0))
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subs, radius=1.0, matrix=xf)
    vset = set(ret["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mi


def _build_sculpted_head(col, head_pivot, mats, with_shades=True, with_helmet=True, prefix="hero"):
    """Build a natural sculpted anatomical human head (seamless jaw, brow, subtle nose, ears, eyes & full layered hair!)."""
    # Note: In Blender character faces +Y (forward in glTF becomes -Z, matching vehicle & player facing!)
    def build_face(bm):
        # Smooth anatomical cranium + tapered jaw/chin (index 0 = skin, 1 = hair, 2 = eye_white, 3 = eye_dark)
        _add_sphere(bm, 0.0, -0.004, 0.102, 0.088, 0.095, 0.102, 0, subs=2)
        _add_sphere(bm, 0.0, 0.014, 0.052, 0.068, 0.074, 0.068, 0, subs=2)  # Natural jaw & chin
        # Subtle sculpted nose bridge & tip
        _add_box(bm, 0.0, 0.088, 0.082, 0.018, 0.024, 0.034, 0, rx=-0.20, bevel=0.007)
        # Ears tucked cleanly to sides
        for sx in (-0.086, 0.086):
            _add_sphere(bm, sx, -0.008, 0.086, 0.015, 0.022, 0.030, 0, subs=1)
        # Eyes (natural inset sclera + dark iris) & sleek brows
        for sx in (-0.031, 0.031):
            _add_sphere(bm, sx, 0.078, 0.100, 0.012, 0.010, 0.009, 2, subs=1)
            _add_sphere(bm, sx, 0.086, 0.100, 0.006, 0.005, 0.006, 3, subs=1)
            _add_box(bm, sx, 0.084, 0.118, 0.030, 0.009, 0.007, 1, rz=sx * -1.2)
        # Full lush sculpted hair wrapping the entire crown & back cleanly (ZERO scalp poke-through!)
        _add_sphere(bm, 0.0, -0.018, 0.132, 0.102, 0.112, 0.102, 1, subs=2)
        _add_sphere(bm, 0.0, 0.012, 0.178, 0.095, 0.086, 0.052, 1, subs=2)   # Swept top hair volume
        _add_box(bm, 0.0, 0.044, 0.178, 0.146, 0.078, 0.044, 1, rx=-0.14, bevel=0.020)  # Clean brow-revealing front fringe
        for sx in (-0.084, 0.084):
            _add_box(bm, sx, -0.020, 0.124, 0.028, 0.092, 0.084, 1, bevel=0.012)  # Seamless temple & side hair

    _make_mesh_obj(col, head_pivot, f"{prefix}_head_mesh", (0, 0, 0),
                   [mats["skin"], mats["hair"], mats["eye_white"], mats["eye_dark"]], build_face, subsurf=1)

    if with_shades:
        def build_shades(bm):
            # Sleek Wayfarer/Aviator dark sunglasses resting neatly over the eyes
            for sx in (-0.034, 0.034):
                _add_box(bm, sx, 0.094, 0.101, 0.054, 0.010, 0.030, 0, bevel=0.004)
            _add_box(bm, 0.0, 0.094, 0.107, 0.028, 0.010, 0.007, 0)
            for sx in (-0.066, 0.066):
                _add_box(bm, sx, 0.042, 0.105, 0.007, 0.108, 0.007, 0)
        _make_mesh_obj(col, head_pivot, "sunglasses_mesh", (0, 0, 0), [mats["shades"]], build_shades)

    if with_helmet:
        def build_helmet(bm):
            _add_sphere(bm, 0.0, -0.005, 0.105, 0.128, 0.144, 0.134, 0, subs=2)
            _add_box(bm, 0.0, 0.114, 0.102, 0.165, 0.055, 0.068, 1, bevel=0.015)
        _make_mesh_obj(col, head_pivot, "helmet_mesh", (0, 0, 0), [mats["helmet"], mats["shades"]], build_helmet, subsurf=1)


def _build_articulated_human(col, name, mats, is_hero=True):
    """
    Build a complete 2-joint anatomical human character standing on Z=0, facing +Y (Three.js -Z)!
    Total height: ~1.78m.
    """
    root = bpy.data.objects.new(name, None)
    col.objects.link(root)

    # ---- HIPS & PELVIS (Z = 0.90) ----
    hips = bpy.data.objects.new("hips", None)
    hips.location = (0, 0, 0.90)
    hips.parent = root
    col.objects.link(hips)

    def build_pelvis(bm):
        _add_tapered_limb(bm, -0.10, 0.09, 0.148, 0.106, 0.156, 0.110, 0, segs=14, rings=3)
        # Tailored Leather Belt & Brushed Steel Buckle sitting cleanly at waist!
        _add_tapered_limb(bm, 0.040, 0.088, 0.162, 0.116, 0.162, 0.116, 1, segs=14, rings=1)
        _add_box(bm, 0.0, 0.118, 0.064, 0.048, 0.016, 0.042, 2, bevel=0.004)
    _make_mesh_obj(col, hips, f"{name}_pelvis", (0, 0, 0), [mats["pants"], mats["leather"], mats["metal"]], build_pelvis)

    # ---- CHEST / TAILORED JACKET TORSO (relative to hips: Z = +0.06) ----
    chest = bpy.data.objects.new("chest", None)
    chest.location = (0, 0, 0.06)
    chest.parent = hips
    col.objects.link(chest)

    def build_torso(bm):
        # Clean tailored modern jacket silhouette tapering smoothly into natural shoulders!
        _add_tapered_limb(bm, 0.01, 0.47, 0.156, 0.108, 0.198, 0.124, 0, segs=16, rings=5)
        # Crisp layered shirt front inset smoothly at V-neck
        _add_box(bm, 0.0, 0.106, 0.34, 0.096, 0.036, 0.25, 1, bevel=0.010)
        # Slim tailored jacket lapels lying flush along the V-opening
        for sx in (-0.056, 0.056):
            _add_box(bm, sx, 0.114, 0.35, 0.036, 0.022, 0.24, 0, ry=sx * 2.4, bevel=0.007)
        # Clean low-profile jacket collar & tapered natural shoulders (zero bulbous balls!)
        _add_tapered_limb(bm, 0.44, 0.50, 0.104, 0.092, 0.092, 0.082, 0, segs=14, rings=2)
        for sx in (-0.168, 0.168):
            _add_sphere(bm, sx, 0.0, 0.422, 0.055, 0.060, 0.052, 0, subs=2)
        _add_tapered_limb(bm, 0.46, 0.56, 0.062, 0.062, 0.058, 0.058, 2, segs=12, rings=2)

    _make_mesh_obj(col, chest, f"{name}_torso", (0, 0, 0), [mats["jacket"], mats["shirt"], mats["skin"]], build_torso, subsurf=1)

    # ---- HEAD PIVOT (relative to chest: Z = +0.52 for crisp natural human proportions!) ----
    head = bpy.data.objects.new("head", None)
    head.location = (0, 0, 0.52)
    head.parent = chest
    col.objects.link(head)
    _build_sculpted_head(col, head, mats, with_shades=is_hero, with_helmet=is_hero, prefix=name)

    # ---- 2-JOINT ARTICULATED ARMS (Seamless overlapping Shoulder -> Elbow -> Hand!) ----
    hand_pivots = {}
    for side, sx in [("L", -0.190), ("R", 0.190)]:
        sh = bpy.data.objects.new(f"shoulder_{side}", None)
        sh.location = (sx, 0.0, 0.422)
        sh.parent = chest
        col.objects.link(sh)

        def build_uarm(bm):
            _add_sphere(bm, 0, 0, 0.0, 0.052, 0.054, 0.050, 0, subs=2)
            _add_tapered_limb(bm, -0.295, 0.005, 0.046, 0.046, 0.054, 0.054, 0, segs=12, rings=3)
            _add_sphere(bm, 0, 0, -0.29, 0.046, 0.046, 0.046, 0, subs=2)
        _make_mesh_obj(col, sh, f"{name}_uarm_{side}", (0, 0, 0), [mats["jacket"]], build_uarm, subsurf=1)

        el = bpy.data.objects.new(f"elbow_{side}", None)
        el.location = (0, 0, -0.29)
        el.parent = sh
        col.objects.link(el)

        def build_farm(bm):
            # Seamless sleeve overlap at elbow + crisp shirt cuff + sculpted wrist & palm!
            _add_tapered_limb(bm, -0.25, 0.025, 0.040, 0.040, 0.048, 0.048, 0, segs=12, rings=3)
            _add_tapered_limb(bm, -0.27, -0.235, 0.038, 0.038, 0.041, 0.041, 1, segs=10, rings=1)
            _add_sphere(bm, 0.0, 0.005, -0.312, 0.034, 0.024, 0.046, 2, subs=1)
            _add_box(bm, 0.0, 0.009, -0.368, 0.050, 0.020, 0.058, 2, rx=0.18, bevel=0.007)
            _add_box(bm, -0.028 if side == "R" else 0.028, 0.022, -0.332, 0.018, 0.020, 0.038, 2, rx=0.4, bevel=0.005)
        _make_mesh_obj(col, el, f"{name}_farm_{side}", (0, 0, 0), [mats["jacket"], mats["shirt"], mats["skin"]], build_farm)

        hp = bpy.data.objects.new(f"hand_{side}", None)
        hp.location = (0, 0.015, -0.34)
        hp.parent = el
        col.objects.link(hp)
        hand_pivots[side] = hp

    # ---- 2-JOINT ARTICULATED LEGS (Seamless overlapping Hip -> Knee -> Sculpted Sneaker!) ----
    for side, sx in [("L", -0.094), ("R", 0.094)]:
        hip_j = bpy.data.objects.new(f"hip_{side}", None)
        hip_j.location = (sx, 0.0, -0.03)
        hip_j.parent = hips
        col.objects.link(hip_j)

        def build_thigh(bm):
            _add_sphere(bm, 0, 0, 0.0, 0.082, 0.086, 0.080, 0, subs=2)
            _add_tapered_limb(bm, -0.425, 0.02, 0.066, 0.070, 0.084, 0.088, 0, segs=12, rings=4)
            _add_sphere(bm, 0, 0.004, -0.42, 0.064, 0.067, 0.064, 0, subs=2)
        _make_mesh_obj(col, hip_j, f"{name}_thigh_{side}", (0, 0, 0), [mats["pants"]], build_thigh, subsurf=1)

        knee = bpy.data.objects.new(f"knee_{side}", None)
        knee.location = (0, 0, -0.42)
        knee.parent = hip_j
        col.objects.link(knee)

        def build_shin_and_shoe(bm):
            # Seamless overlapping trouser calf + sculpted leather sneaker & sole!
            _add_tapered_limb(bm, -0.37, 0.03, 0.049, 0.053, 0.064, 0.067, 0, segs=12, rings=4)
            _add_box(bm, 0.0, 0.042, -0.412, 0.096, 0.242, 0.070, 1, bevel=0.020)
            _add_box(bm, 0.0, 0.044, -0.448, 0.102, 0.252, 0.026, 2, bevel=0.008)
        _make_mesh_obj(col, knee, f"{name}_shin_{side}", (0, 0, 0), [mats["pants"], mats["leather"], mats["sole"]], build_shin_and_shoe)

    # ---- HERO HANDHELD 3D PROPS & WEAPONS (Parented cleanly to hand_R!) ----
    if is_hero:
        hr = hand_pivots["R"]
        # 1. Lit 3D Imperial Smartphone
        _make_mesh_obj(col, hr, "prop_smartphone", (0.0, 0.04, -0.02), [mats["gun_body"], mats["phone_screen"]], lambda bm: (
            _add_box(bm, 0, 0, 0, 0.075, 0.014, 0.148, 0, bevel=0.004),
            _add_box(bm, 0, -0.008, 0, 0.066, 0.004, 0.132, 1),
        ))
        # 2. Tactical SW7 Carbine Rifle (pointing forward along +Y when elbow is raised!)
        carb = _make_mesh_obj(col, hr, "prop_carbine", (0.0, 0.16, 0.02), [mats["gun_body"], mats["gun_accent"], mats["metal"]], lambda bm: (
            _add_box(bm, 0, 0.06, 0.03, 0.055, 0.44, 0.095, 0, bevel=0.008),      # Upper/lower receiver
            _add_box(bm, 0, 0.40, 0.045, 0.032, 0.34, 0.032, 2),                   # Barrel & shroud
            _add_box(bm, 0, -0.22, 0.02, 0.048, 0.24, 0.105, 1, bevel=0.010),      # Buttstock
            _add_box(bm, 0, 0.12, -0.09, 0.034, 0.075, 0.18, 1, rx=0.22, bevel=0.006),  # Curved magazine
            _add_box(bm, 0, 0.04, 0.105, 0.038, 0.11, 0.048, 1, bevel=0.005),      # Holo sight
            _add_box(bm, 0, -0.06, -0.05, 0.036, 0.045, 0.11, 0, rx=-0.3),         # Pistol grip
        ))
        _make_mesh_obj(col, carb, "muzzle_flash", (0.0, 0.62, 0.045), [mats["muzzle"]], lambda bm: (
            _add_box(bm, 0, 0, 0, 0.16, 0.24, 0.05, 0),
            _add_box(bm, 0, 0, 0, 0.05, 0.24, 0.16, 0),
        ))
        # 3. Blinking Sticky C4 Brick
        _make_mesh_obj(col, hr, "prop_c4", (0.0, 0.05, -0.02), [mats["gun_body"], mats["c4_led"], mats["metal"]], lambda bm: (
            _add_box(bm, 0, 0, 0, 0.13, 0.18, 0.075, 0, bevel=0.008),
            _add_box(bm, 0, 0.02, 0.045, 0.035, 0.035, 0.022, 1),
            _add_box(bm, 0, -0.04, 0.042, 0.08, 0.04, 0.014, 2),
        ))
        # 4. EMP Disabler Pulse Launcher
        _make_mesh_obj(col, hr, "prop_emp", (0.0, 0.14, 0.04), [mats["gun_body"], mats["metal"], mats["emp_glow"]], lambda bm: (
            _add_box(bm, 0, 0.05, 0.02, 0.14, 0.72, 0.15, 0, bevel=0.018),
            _add_box(bm, 0, 0.24, 0.02, 0.16, 0.10, 0.17, 2, bevel=0.012),
            _add_box(bm, 0, 0.42, 0.02, 0.11, 0.12, 0.11, 2, bevel=0.010),
            _add_box(bm, 0, -0.26, 0.02, 0.11, 0.24, 0.13, 1, bevel=0.012),
        ))
    else:
        # ---- PEDESTRIAN ARCHETYPE ACCESSORIES (Toggled cleanly per NPC!) ----
        hr = hand_pivots["R"]
        _make_mesh_obj(col, chest, "prop_backpack", (0.0, -0.175, 0.24), [mats["backpack"], mats["metal"]], lambda bm: (
            _add_box(bm, 0, 0, 0, 0.30, 0.15, 0.38, 0, bevel=0.032),
            _add_box(bm, 0, -0.08, -0.06, 0.22, 0.05, 0.16, 0, bevel=0.015),
        ))
        _make_mesh_obj(col, chest, "prop_scarf", (0.0, 0.02, 0.48), [mats["scarf"]], lambda bm: (
            _add_tapered_limb(bm, -0.02, 0.07, 0.115, 0.110, 0.110, 0.105, 0, segs=12, rings=2),
            _add_box(bm, 0.045, 0.118, -0.10, 0.068, 0.030, 0.24, 0, bevel=0.008),
        ))
        _make_mesh_obj(col, chest, "prop_camera", (0.0, 0.14, 0.22), [mats["gun_body"], mats["metal"]], lambda bm: (
            _add_box(bm, 0, 0, 0, 0.12, 0.065, 0.08, 0, bevel=0.01),
            _add_box(bm, 0, 0.045, 0, 0.055, 0.055, 0.055, 1, bevel=0.012),
        ))
        _make_mesh_obj(col, chest, "prop_hivis", (0.0, 0.0, 0.22), [mats["hivis"], mats["metal"]], lambda bm: (
            _add_tapered_limb(bm, -0.18, 0.25, 0.174, 0.124, 0.224, 0.138, 0, segs=14, rings=3),
            _add_tapered_limb(bm, -0.06, -0.01, 0.186, 0.132, 0.186, 0.132, 1, segs=14, rings=1),
        ))
        _make_mesh_obj(col, head, "prop_police_cap", (0.0, 0.0, 0.175), [mats["police_navy"], mats["metal"]], lambda bm: (
            _add_tapered_limb(bm, 0.0, 0.072, 0.098, 0.108, 0.112, 0.118, 0, segs=14, rings=2),
            _add_box(bm, 0.0, 0.105, 0.005, 0.125, 0.075, 0.016, 0, rx=0.18, bevel=0.004),
            _add_box(bm, 0.0, 0.102, 0.036, 0.032, 0.014, 0.032, 1),
        ))
        _make_mesh_obj(col, hr, "prop_phone", (0.0, 0.035, -0.02), [mats["gun_body"], mats["phone_screen"]], lambda bm: (
            _add_box(bm, 0, 0, 0, 0.07, 0.014, 0.14, 0, bevel=0.004),
            _add_box(bm, 0, -0.008, 0, 0.062, 0.004, 0.125, 1),
        ))
        _make_mesh_obj(col, chest, "prop_umbrella", (-0.18, 0.08, 0.56), [mats["gun_body"], mats["umbrella"]], lambda bm: (
            _add_tapered_limb(bm, -0.10, 0.54, 0.012, 0.012, 0.012, 0.012, 0, segs=6, rings=1),
            _add_tapered_limb(bm, 0.44, 0.64, 0.54, 0.54, 0.03, 0.03, 1, segs=12, rings=2),
        ))
        # Toggleable long styled hair silhouette for diverse female/male London crowds!
        _make_mesh_obj(col, head, "hair_long", (0.0, -0.042, 0.02), [mats["hair"]], lambda bm: (
            _add_box(bm, 0.0, -0.045, 0.00, 0.195, 0.095, 0.23, 0, rx=0.08, bevel=0.036),
            _add_box(bm, -0.094, 0.015, 0.02, 0.044, 0.090, 0.21, 0, bevel=0.018),
            _add_box(bm, 0.094, 0.015, 0.02, 0.044, 0.090, 0.21, 0, bevel=0.018),
        ), subsurf=1)
        # Visible 3D SCO19 Armed Met Police Carbine + Muzzle Flash!
        p_carb = _make_mesh_obj(col, hr, "prop_police_carbine", (0.0, 0.16, 0.02), [mats["gun_body"], mats["gun_accent"], mats["metal"]], lambda bm: (
            _add_box(bm, 0, 0.06, 0.03, 0.052, 0.42, 0.090, 0, bevel=0.008),
            _add_box(bm, 0, 0.38, 0.042, 0.030, 0.32, 0.030, 2),
            _add_box(bm, 0, -0.20, 0.02, 0.045, 0.22, 0.098, 1, bevel=0.010),
            _add_box(bm, 0, 0.12, -0.085, 0.032, 0.070, 0.16, 1, rx=0.20, bevel=0.006),
        ))
        _make_mesh_obj(col, p_carb, "ped_muzzle_flash", (0.0, 0.58, 0.042), [mats["muzzle"]], lambda bm: (
            _add_box(bm, 0, 0, 0, 0.15, 0.22, 0.05, 0),
            _add_box(bm, 0, 0, 0, 0.05, 0.22, 0.15, 0),
        ))

    return root


def _build_seated_driver(col, mats):
    """Build a sculpted seated vehicle driver (head, chest, steering-wheel arms + optional police vest/cap!)."""
    root = bpy.data.objects.new("Driver_Seated", None)
    col.objects.link(root)

    def build_body(bm):
        _add_tapered_limb(bm, 0.0, 0.44, 0.152, 0.110, 0.195, 0.122, 0, segs=14, rings=3)
        _add_tapered_limb(bm, 0.42, 0.48, 0.105, 0.092, 0.092, 0.082, 0, segs=12, rings=2)
        _add_tapered_limb(bm, 0.44, 0.54, 0.062, 0.062, 0.058, 0.058, 1, segs=10, rings=2)
        # Forward-reaching arms gripping the UK steering wheel!
        for sx in (-0.175, 0.175):
            _add_sphere(bm, sx * 0.94, 0.02, 0.37, 0.056, 0.058, 0.056, 0, subs=1)
            _add_box(bm, sx, 0.18, 0.33, 0.092, 0.36, 0.092, 0, rx=-0.22, rz=sx * -0.45, bevel=0.024)
            _add_sphere(bm, sx * 0.78, 0.36, 0.30, 0.042, 0.042, 0.042, 1, subs=1)

    _make_mesh_obj(col, root, "driver_torso", (0, 0, 0), [mats["jacket"], mats["skin"]], build_body, subsurf=1)
    head = bpy.data.objects.new("driver_head", None)
    head.location = (0, 0, 0.495)
    head.parent = root
    col.objects.link(head)
    _build_sculpted_head(col, head, mats, with_shades=True, with_helmet=False, prefix="driver")

    _make_mesh_obj(col, root, "driver_hivis", (0, 0, 0.22), [mats["hivis"]], lambda bm: (
        _add_tapered_limb(bm, -0.18, 0.22, 0.165, 0.12, 0.212, 0.132, 0, segs=12, rings=2),
    ))
    _make_mesh_obj(col, head, "driver_police_cap", (0, 0, 0.175), [mats["police_navy"], mats["metal"]], lambda bm: (
        _add_tapered_limb(bm, 0.0, 0.072, 0.098, 0.108, 0.112, 0.118, 0, segs=12, rings=2),
        _add_box(bm, 0.0, 0.105, 0.005, 0.125, 0.075, 0.016, 0, rx=0.18, bevel=0.004),
        _add_box(bm, 0.0, 0.102, 0.036, 0.032, 0.014, 0.032, 1),
    ))
    return root


def _export_glb(root, filename):
    bpy.ops.object.select_all(action='DESELECT')
    root.select_set(True)
    for c in root.children_recursive:
        c.select_set(True)
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_yup=True, export_image_format='WEBP', export_image_quality=85, export_apply=True,
    )
    print(f"  Exported {filename} ({os.path.getsize(path) / 1024:.1f} KB)")


def main():
    print("=== Sculpting Photorealistic Imperial Characters, Crowds & Props in Blender ===")
    # Export each rig from a clean scene so EVERY GLB has exact canonical bone names (hips, chest, elbow_R, knee_L, etc.)!
    bpy.ops.wm.read_factory_settings(use_empty=True)
    col = bpy.context.scene.collection
    mats = create_character_materials()
    hero = _build_articulated_human(col, "Player_Hero", mats, is_hero=True)
    _export_glb(hero, "player_hero.glb")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    col = bpy.context.scene.collection
    mats = create_character_materials()
    ped = _build_articulated_human(col, "Pedestrian_Base", mats, is_hero=False)
    _export_glb(ped, "pedestrian_base.glb")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    col = bpy.context.scene.collection
    mats = create_character_materials()
    driver = _build_seated_driver(col, mats)
    _export_glb(driver, "driver_seated.glb")

    # Build side-by-side showcase scene in characters_imperial.blend for close-up AgX studio verification!
    bpy.ops.wm.read_factory_settings(use_empty=True)
    col = bpy.context.scene.collection
    mats = create_character_materials()
    hero = _build_articulated_human(col, "Player_Hero", mats, is_hero=True)
    ped = _build_articulated_human(col, "Pedestrian_Base", mats, is_hero=False)
    driver = _build_seated_driver(col, mats)

    hero.location = (-1.05, 0.0, 0.0)
    ped.location = (0.15, 0.0, 0.0)
    driver.location = (1.35, 0.0, 0.45)

    # Pose hero aiming carbine naturally & pose pedestrian mid-stride in studio render!
    for obj in hero.children_recursive:
        if obj.name == "shoulder_R":
            obj.rotation_euler = (0.85, 0.0, 0.06)
        elif obj.name == "elbow_R":
            obj.rotation_euler = (0.65, 0.0, 0.0)
        elif obj.name == "hand_R":
            obj.rotation_euler = (-1.50, 0.0, 0.0)
        elif obj.name == "shoulder_L":
            obj.rotation_euler = (0.76, 0.0, -0.32)
        elif obj.name == "elbow_L":
            obj.rotation_euler = (0.86, 0.0, 0.0)
        elif obj.name in ("helmet_mesh", "prop_smartphone", "prop_c4", "prop_emp", "muzzle_flash"):
            obj.hide_render = True
            obj.hide_viewport = True

    for obj in ped.children_recursive:
        if obj.name.startswith("hip_L"):
            obj.rotation_euler = (0.28, 0.0, 0.0)
        elif obj.name.startswith("knee_L"):
            obj.rotation_euler = (-0.22, 0.0, 0.0)
        elif obj.name.startswith("hip_R"):
            obj.rotation_euler = (-0.24, 0.0, 0.0)
        elif obj.name.startswith("knee_R"):
            obj.rotation_euler = (-0.34, 0.0, 0.0)
        elif obj.name.startswith("shoulder_R"):
            obj.rotation_euler = (0.22, 0.0, 0.0)
        elif obj.name.startswith("elbow_R"):
            obj.rotation_euler = (0.38, 0.0, 0.0)
        elif obj.name in ("prop_hivis", "prop_police_cap", "prop_umbrella", "prop_camera", "prop_phone", "prop_police_carbine", "ped_muzzle_flash"):
            obj.hide_render = True
            obj.hide_viewport = True

    for obj in driver.children_recursive:
        if obj.name in ("driver_hivis", "driver_police_cap"):
            obj.hide_render = True
            obj.hide_viewport = True

    bpy.ops.file.pack_all()
    blend_path = os.path.join(SCRIPT_DIR, "characters_imperial.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender character showcase: {blend_path}")


if __name__ == "__main__":
    main()

"""Render AgX architectural & sculpted-vehicle showcase stills of Imperial College London in Blender 5.3."""
import os
import math
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
BLEND_PATH = os.path.join(SCRIPT_DIR, "imperial_south_kensington.blend")
VEH_BLEND_PATH = os.path.join(SCRIPT_DIR, "vehicles_imperial.blend")
CHAR_BLEND_PATH = os.path.join(SCRIPT_DIR, "characters_imperial.blend")
RENDER_DIR = os.path.join(PROJECT_DIR, "renders")
os.makedirs(RENDER_DIR, exist_ok=True)

# ---- 1. World Architectural Showcase Views ----
bpy.ops.wm.open_mainfile(filepath=BLEND_PATH)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = -1.05
if hasattr(scene, 'eevee') and hasattr(scene.eevee, 'taa_render_samples'):
    scene.eevee.taa_render_samples = 24

views = [
    ("aerial_imperial_campus.png",     (210.0, -130.0, 120.0), (-15.0, 75.0, 26.0),  28.0),
    ("royal_albert_hall_hydepark.png", (125.0, 220.0, 56.0),   (-32.0, 320.0, 22.0), 28.0),
    ("natural_history_exhibition.png", (185.0, -345.0, 44.0),  (25.0, -210.0, 22.0), 28.0),
    ("hintze_hall_whale.png",          (12.0, -242.0, 3.2),    (12.0, -214.0, 8.2),  24.0),
    ("south_ken_customs_garage.png",   (156.0, -14.0, 6.2),    (194.0, 8.0, 3.8),    26.0),
    ("royal_albert_hall_interior.png", (-32.0, 268.0, 4.0),    (-32.0, 318.0, 14.0), 22.0),
    ("south_ken_tube_station.png",     (128.0, -390.0, 4.2),   (174.0, -398.0, 2.2), 26.0),
]

cam = scene.camera
for fname, loc, target, lens in views:
    cam.location = Vector(loc)
    cam.data.lens = lens
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    out = os.path.join(RENDER_DIR, fname)
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print(f"Rendered: {out}")

# ---- 2. Sculpted Clearcoat Vehicle Fleet Studio Showcase ----
bpy.ops.wm.open_mainfile(filepath=VEH_BLEND_PATH)
vscene = bpy.context.scene
vcol = vscene.collection
vscene.render.engine = 'BLENDER_EEVEE'
vscene.render.resolution_x = 1280
vscene.render.resolution_y = 720
vscene.render.image_settings.file_format = 'PNG'
vscene.view_settings.view_transform = 'AgX'
vscene.view_settings.exposure = -0.35

# Studio tarmac floor & soft golden sky lighting
bpy.ops.mesh.primitive_plane_add(size=120.0, location=(0, 0, 0))
floor = bpy.context.active_object
fmat = bpy.data.materials.new("StudioTarmac")
fmat.use_nodes = True
fbsdf = fmat.node_tree.nodes.get("Principled BSDF")
fbsdf.inputs["Base Color"].default_value = (0.06, 0.065, 0.075, 1.0)
fbsdf.inputs["Roughness"].default_value = 0.24
floor.data.materials.append(fmat)

vw = bpy.data.worlds.new("ShowroomSky")
vscene.world = vw
vw.use_nodes = True
wnt = vw.node_tree
wnt.nodes.clear()
wout = wnt.nodes.new("ShaderNodeOutputWorld")
bg = wnt.nodes.new("ShaderNodeBackground")
sky = wnt.nodes.new("ShaderNodeTexSky")
try:
    sky.sky_type = 'MULTIPLE_SCATTERING'
except Exception:
    sky.sky_type = 'PREETHAM'
if hasattr(sky, 'sun_elevation'):
    sky.sun_elevation = math.radians(18.0)
bg.inputs["Strength"].default_value = 0.45
wnt.links.new(sky.outputs["Color"], bg.inputs["Color"])
wnt.links.new(bg.outputs["Background"], wout.inputs["Surface"])

s_data = bpy.data.lights.new("ShowroomSun", type='SUN')
s_data.energy = 3.2
s_obj = bpy.data.objects.new("ShowroomSun", s_data)
s_obj.rotation_euler = (math.radians(52), math.radians(15), math.radians(-38))
vcol.objects.link(s_obj)

vc_data = bpy.data.cameras.new("FleetCam")
vc_data.lens = 38.0
vc_obj = bpy.data.objects.new("FleetCam", vc_data)
# Hero close 3/4 shot featuring Imperial V12 GT, Pfister Coupe, London Black Cab & Met Police Interceptor!
vc_obj.location = Vector((-14.5, 8.2, 2.35))
vc_obj.rotation_euler = (Vector((-11.0, 0.0, 0.85)) - vc_obj.location).to_track_quat('-Z', 'Y').to_euler()
vcol.objects.link(vc_obj)
vscene.camera = vc_obj
out_v = os.path.join(RENDER_DIR, "vehicle_fleet_showcase.png")
vscene.render.filepath = out_v
bpy.ops.render.render(write_still=True)
# Also render a dedicated close-up of our Ducati Superbike, Santander Cycle & Underground Tube Train!
vc_obj.location = Vector((-22.0, 6.5, 2.2))
vc_obj.rotation_euler = (Vector((-27.5, 0.0, 0.85)) - vc_obj.location).to_track_quat('-Z', 'Y').to_euler()
out_b = os.path.join(RENDER_DIR, "bikes_showcase.png")
vscene.render.filepath = out_b
bpy.ops.render.render(write_still=True)
print(f"Rendered: {out_b}")

# ---- 3. Sculpted Character, Crowd, Driver & Handheld Carbine Close-Up Studio Showcase ----
if os.path.exists(CHAR_BLEND_PATH):
    bpy.ops.wm.open_mainfile(filepath=CHAR_BLEND_PATH)
    cscene = bpy.context.scene
    ccol = cscene.collection
    cscene.render.engine = 'BLENDER_EEVEE'
    cscene.render.resolution_x = 1280
    cscene.render.resolution_y = 720
    cscene.render.image_settings.file_format = 'PNG'
    cscene.view_settings.view_transform = 'AgX'
    cscene.view_settings.exposure = -0.15
    if hasattr(cscene, 'eevee') and hasattr(cscene.eevee, 'taa_render_samples'):
        cscene.eevee.taa_render_samples = 32

    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0, 0, 0))
    cfloor = bpy.context.active_object
    cfmat = bpy.data.materials.new("CharStudioFloor")
    cfmat.use_nodes = True
    cfbsdf = cfmat.node_tree.nodes.get("Principled BSDF")
    cfbsdf.inputs["Base Color"].default_value = (0.14, 0.15, 0.18, 1.0)
    cfbsdf.inputs["Roughness"].default_value = 0.35
    cfloor.data.materials.append(cfmat)

    cw = bpy.data.worlds.new("CharStudioWorld")
    cscene.world = cw
    cw.use_nodes = True
    cw.node_tree.nodes["Background"].inputs["Color"].default_value = (0.10, 0.12, 0.16, 1.0)
    cw.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.85

    # Warm 3-point studio key, cool fill & crisp rim light to showcase fabric weave, skin pores & sculpting!
    for lname, ltype, loc, rot, energy, col_rgb in [
        ("KeyLight",  'AREA', (2.6, 3.8, 3.4),  (math.radians(54), 0, math.radians(148)), 220.0, (1.0, 0.94, 0.86)),
        ("FillLight", 'AREA', (-3.2, 2.8, 2.2), (math.radians(66), 0, math.radians(-135)), 95.0, (0.76, 0.88, 1.0)),
        ("RimLight",  'AREA', (0.2, -3.2, 2.8), (math.radians(-58), 0, 0),               150.0, (0.85, 0.92, 1.0)),
    ]:
        ld = bpy.data.lights.new(lname, type=ltype)
        ld.energy = energy
        ld.color = col_rgb
        if hasattr(ld, 'size'):
            ld.size = 2.4
        lo = bpy.data.objects.new(lname, ld)
        lo.location = Vector(loc)
        lo.rotation_euler = rot
        ccol.objects.link(lo)

    cc_data = bpy.data.cameras.new("CharCam")
    cc_data.lens = 45.0
    cc_obj = bpy.data.objects.new("CharCam", cc_data)
    cc_obj.location = Vector((0.12, 4.95, 1.38))
    cc_obj.rotation_euler = (Vector((0.12, 0.0, 0.96)) - cc_obj.location).to_track_quat('-Z', 'Y').to_euler()
    ccol.objects.link(cc_obj)
    cscene.camera = cc_obj
    out_c = os.path.join(RENDER_DIR, "characters_showcase.png")
    cscene.render.filepath = out_c
    bpy.ops.render.render(write_still=True)
    print(f"Rendered: {out_c}")

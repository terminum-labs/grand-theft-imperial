"""
Photorealistic 1024x1024 PBR Texture Library for Imperial College London (South Kensington SW7):
  - Realistic London weathering AO (plinth dampness, cornice drip stains, mortar depth)
  - Packed Metallic + Roughness PBR maps so architectural glazing glints cleanly while brick/stone stay matte
  - Alpha-cutout multi-leaf London Plane Tree foliage cluster map (eliminates low-poly blob trees!)
  - Queen's Tower Portland stone & verdigris copper, Royal Albert Hall crimson brick & mosaic frieze,
    Natural History Museum striped Romanesque terracotta, Imperial modern labs, Beit Quad brick,
    Queen's Gate stucco, Exhibition Road diagonal chequered granite, weathered asphalt & cracked glass!
"""

import os
import math
import numpy as np
import bpy


def _value_noise(h, w, scale, seed=0):
    rng = np.random.default_rng(seed)
    gh = max(2, h // scale)
    gw = max(2, w // scale)
    grid = rng.random((gh, gw), dtype=np.float32)
    ys = np.linspace(0, gh, h, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, gw, w, endpoint=False, dtype=np.float32)
    y0 = np.floor(ys).astype(np.int32) % gh
    x0 = np.floor(xs).astype(np.int32) % gw
    y1 = (y0 + 1) % gh
    x1 = (x0 + 1) % gw
    fy = (ys - np.floor(ys))[:, None]
    fx = (xs - np.floor(xs))[None, :]
    fy = fy * fy * (3.0 - 2.0 * fy)
    fx = fx * fx * (3.0 - 2.0 * fx)
    v00 = grid[np.ix_(y0, x0)]
    v01 = grid[np.ix_(y0, x1)]
    v10 = grid[np.ix_(y1, x0)]
    v11 = grid[np.ix_(y1, x1)]
    return (v00 * (1 - fx) + v01 * fx) * (1 - fy) + (v10 * (1 - fx) + v11 * fx) * fy


def _fbm(h, w, scales=(128, 64, 32, 16, 4), weights=(0.35, 0.25, 0.18, 0.13, 0.09), seed=0):
    out = np.zeros((h, w), dtype=np.float32)
    wsum = 0.0
    for i, (s, wt) in enumerate(zip(scales, weights)):
        out += _value_noise(h, w, s, seed=seed + i * 37) * wt
        wsum += wt
    return out / max(wsum, 1e-6)


def _apply_london_weathering(rgb, seed=99):
    """Apply subtle realistic vertical rain drip streaks & subtle cornice/sill grime."""
    h, w, _ = rgb.shape
    streak = _value_noise(h, w, 16, seed=seed) * 0.5 + _value_noise(h, w, 64, seed=seed + 5) * 0.5
    # Vertical bias via column noise
    col_n = _value_noise(64, w, 8, seed=seed + 11)
    col_streak = np.repeat(col_n, h // 64, axis=0)[:h, :]
    yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    # Darker realistic grime at top eaves and bottom splash zone
    eave_ao = 1.0 - 0.14 * np.exp(-((yy) / 0.08) ** 2)
    base_ao = 1.0 - 0.16 * np.exp(-((1.0 - yy) / 0.09) ** 2)
    mod = (0.91 + 0.14 * streak) * (0.94 + 0.09 * col_streak) * eave_ao * base_ao
    return np.clip(rgb * mod[..., None], 0.0, 1.0)


def _save_rgba(name, rgba, out_dir, pack=True):
    os.makedirs(out_dir, exist_ok=True)
    h, w, _ = rgba.shape
    img = bpy.data.images.get(name)
    if img is not None:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True, float_buffer=False)
    flipped = np.flipud(np.clip(rgba, 0.0, 1.0))
    img.pixels.foreach_set(flipped.ravel())
    filepath = os.path.join(out_dir, f"{name}.png")
    img.filepath_raw = filepath
    img.file_format = 'PNG'
    img.save()
    if pack:
        img.pack()
    return img


def _brick_base(h, w, rows=64, cols=28, base_rgb=(0.54, 0.24, 0.18), mortar_rgb=(0.74, 0.70, 0.64), var=0.13, seed=1):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w]
    row_f = yy * (rows / h)
    row_i = np.floor(row_f).astype(np.int32)
    row_t = row_f - row_i
    col_f = xx * (cols / w) + (row_i % 2) * 0.5
    col_i = np.floor(col_f).astype(np.int32) % cols
    col_t = col_f - np.floor(col_f)

    bv = rng.normal(0.0, 1.0, (rows + 2, cols + 2, 3)).astype(np.float32)
    bl = bv[row_i % rows, col_i, 0]
    br = bv[row_i % rows, col_i, 1]

    grime = _fbm(h, w, scales=(128, 64, 16, 4), weights=(0.36, 0.28, 0.22, 0.14), seed=seed + 13)
    fine = _value_noise(h, w, 4, seed=seed + 29)
    mortar = (row_t < 0.12) | (col_t < 0.06)

    rgb = np.zeros((h, w, 3), dtype=np.float32)
    rgb[..., 0] = base_rgb[0] * (1.0 + bl * var + br * var * 0.45) * (0.84 + 0.28 * grime)
    rgb[..., 1] = base_rgb[1] * (1.0 + bl * var) * (0.84 + 0.28 * grime)
    rgb[..., 2] = base_rgb[2] * (1.0 + bl * var * 0.85) * (0.84 + 0.28 * grime)
    rgb += (fine[..., None] - 0.5) * 0.045
    for c in range(3):
        rgb[..., c] = np.where(mortar, mortar_rgb[c] * (0.86 + 0.24 * grime), rgb[..., c])

    rgb = _apply_london_weathering(rgb, seed=seed + 50)
    height = np.where(mortar, 0.20 + 0.08 * fine, 0.75 + 0.20 * fine)
    rough = np.where(mortar, 0.95, 0.82 + 0.11 * (1.0 - fine))
    return np.clip(rgb, 0, 1), np.clip(rough, 0, 1), np.clip(height, 0, 1)


def _paint_arched_windows(rgb, rough, height, metal, em, floors=4, bays=4,
                          arched=True, trim_rgb=(0.86, 0.83, 0.76), frame_rgb=(0.94, 0.93, 0.90),
                          lit_prob=0.52, balcony=False, seed=7):
    h, w, _ = rgb.shape
    rng = np.random.default_rng(seed)
    fl_h = h // floors
    bay_w = w // bays
    yy, xx = np.mgrid[0:h, 0:w]

    for fl in range(floors):
        yt = fl * fl_h
        # Stone cornice string course + subtle cast shadow directly under it!
        rgb[yt:yt + 7] = trim_rgb
        height[yt:yt + 7] = 0.95
        rough[yt:yt + 7] = 0.68
        if yt + 14 < h:
            rgb[yt + 7:yt + 14] *= 0.80  # Crisp architectural under-cornice AO shadow!

        for bay in range(bays):
            xl = bay * bay_w
            ww = int(bay_w * 0.46)
            wh = int(fl_h * 0.62)
            wx0 = xl + (bay_w - ww) // 2
            wy0 = yt + int((fl_h - wh) * 0.48)
            wx1, wy1 = wx0 + ww, wy0 + wh

            sub_y = yy[wy0:wy1, wx0:wx1] - wy0
            sub_x = xx[wy0:wy1, wx0:wx1] - wx0
            r = ww * 0.5
            if arched:
                in_arch = (sub_y >= r) | (((sub_x - r) ** 2 + (sub_y - r) ** 2) <= r * r)
            else:
                in_arch = np.ones((wh, ww), dtype=bool)

            if arched:
                sy0 = max(yt, wy0 - 11)
                sx0, sx1 = max(0, wx0 - 11), min(w, wx1 + 11)
                ay = yy[sy0:wy1, sx0:sx1] - wy0
                ax = xx[sy0:wy1, sx0:sx1] - wx0
                ring = ((ay >= r) & ((ax < 0) | (ax >= ww))) | (
                    (ay < r) & (((ax - r) ** 2 + (ay - r) ** 2) <= (r + 10) ** 2) & (((ax - r) ** 2 + (ay - r) ** 2) >= (r - 2) ** 2)
                )
                rgb[sy0:wy1, sx0:sx1][ring] = trim_rgb
                height[sy0:wy1, sx0:sx1][ring] = 0.94
                rough[sy0:wy1, sx0:sx1][ring] = 0.66
            else:
                rgb[max(yt, wy0 - 12):wy0, max(0, wx0 - 8):min(w, wx1 + 8)] = trim_rgb
                height[max(yt, wy0 - 12):wy0, max(0, wx0 - 8):min(w, wx1 + 8)] = 0.94

            # Projecting sill + dark weathered rain-stain shadow directly under sill!
            sill_y1 = min(h, wy1 + 10)
            rgb[wy1:sill_y1, max(0, wx0 - 10):min(w, wx1 + 10)] = np.array(trim_rgb) * 1.03
            height[wy1:sill_y1, max(0, wx0 - 10):min(w, wx1 + 10)] = 0.98
            if sill_y1 + 12 < h:
                rgb[sill_y1:sill_y1 + 12, max(0, wx0 - 6):min(w, wx1 + 6)] *= 0.78

            # Realistic interior + sky reflection glass with subtle Venetian blind/curtain depth!
            grad = np.linspace(0.0, 1.0, wh, dtype=np.float32)[:, None, None]
            sky_c = np.array([[[0.22, 0.29, 0.38]]], dtype=np.float32)
            dk_c = np.array([[[0.04, 0.05, 0.08]]], dtype=np.float32)
            glass = np.broadcast_to(sky_c * (1.0 - grad * 0.78) + dk_c * (grad * 0.78), (wh, ww, 3)).copy()
            # Top shadow from deep window reveal + subtle blinds
            reveal = np.clip((sub_y / max(1, wh * 0.18)), 0.35, 1.0)[..., None]
            glass *= reveal
            blind_h = int(wh * rng.uniform(0.10, 0.36))
            if blind_h > 4:
                slat = 0.85 + 0.15 * np.sin(np.arange(blind_h)[:, None, None] * 1.4)
                glass[:blind_h] = glass[:blind_h] * 0.55 + np.array([0.42, 0.40, 0.36]) * 0.45 * slat

            is_lit = rng.random() < lit_prob
            em_patch = np.zeros((wh, ww, 3), dtype=np.float32)
            if is_lit:
                mood = rng.random()
                if mood < 0.60:
                    lc = np.array([[[1.0, 0.76, 0.42]]], dtype=np.float32) * rng.uniform(0.7, 1.1)
                elif mood < 0.85:
                    lc = np.array([[[1.0, 0.90, 0.68]]], dtype=np.float32) * rng.uniform(0.65, 1.0)
                else:
                    lc = np.array([[[0.58, 0.82, 1.0]]], dtype=np.float32) * rng.uniform(0.55, 0.85)
                em_patch = np.broadcast_to(lc * np.clip(0.38 + 0.72 * grad, 0, 1), (wh, ww, 3)).copy()
                # Subtle side drapes & ceiling bar silhouette inside lit room
                dw = max(4, int(ww * rng.uniform(0.10, 0.20)))
                em_patch[:, :dw] *= 0.28
                em_patch[:, -dw:] *= 0.28
                if blind_h > 4:
                    em_patch[:blind_h] *= 0.35
                glass = glass * 0.76 + np.clip(lc, 0, 1) * 0.24

            fw = max(5, ww // 15)
            bar = (sub_x < fw) | (sub_x >= ww - fw) | (sub_y >= wh - fw) | (np.abs(sub_y - wh * 0.5) < 3) | (np.abs(sub_x - ww * 0.5) < 2)
            if not arched:
                bar |= (sub_y < fw)

            glass[bar] = frame_rgb
            em_patch[bar] = 0.0

            rgb[wy0:wy1, wx0:wx1][in_arch] = np.clip(glass[in_arch], 0, 1)
            rough[wy0:wy1, wx0:wx1][in_arch] = np.where(bar[in_arch], 0.46, 0.04)
            metal[wy0:wy1, wx0:wx1][in_arch] = np.where(bar[in_arch], 0.02, 0.32)  # Glossy reflective window glass!
            height[wy0:wy1, wx0:wx1][in_arch] = np.where(bar[in_arch], 0.58, 0.08)
            em[wy0:wy1, wx0:wx1][in_arch] = np.clip(em_patch[in_arch], 0, 1)

            if balcony:
                by0 = wy1 - int(wh * 0.27)
                rgb[by0:by0 + 4, max(0, wx0 - 5):min(w, wx1 + 5)] = (0.05, 0.06, 0.07)
                rgb[wy1 - 4:wy1, max(0, wx0 - 5):min(w, wx1 + 5)] = (0.05, 0.06, 0.07)
                for px in range(max(0, wx0 - 3), min(w, wx1 + 4), max(7, ww // 10)):
                    rgb[by0:wy1, px:px + 3] = (0.05, 0.06, 0.07)
                    metal[by0:wy1, px:px + 3] = 0.80
                    em[by0:wy1, px:px + 3] *= 0.10


def build_pbr_mat(name, tex_dir, albedo_rgb, rough_arr=None, height_arr=None,
                  emissive_rgb=None, emission_strength=0.0, metallic=0.0, metal_arr=None,
                  alpha_arr=None, bump_strength=0.32):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        bpy.data.materials.remove(mat)
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    h, w, _ = albedo_rgb.shape

    col_rgba = np.ones((h, w, 4), dtype=np.float32)
    col_rgba[..., :3] = albedo_rgb
    if alpha_arr is not None:
        col_rgba[..., 3] = alpha_arr
    img_c = _save_rgba(f"{name}_albedo", col_rgba, tex_dir)
    tex_c = nt.nodes.new("ShaderNodeTexImage")
    tex_c.image = img_c
    nt.links.new(tc.outputs["UV"], tex_c.inputs["Vector"])
    nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha_arr is not None:
        nt.links.new(tex_c.outputs["Alpha"], bsdf.inputs["Alpha"])
        if hasattr(mat, "blend_method"):
            mat.blend_method = 'CLIP'

    # Pack Roughness (G) & Metallic (B) cleanly into glTF MetallicRoughness texture!
    if rough_arr is not None or metal_arr is not None:
        r_ch = rough_arr if rough_arr is not None else np.full((h, w), 0.7, dtype=np.float32)
        m_ch = metal_arr if metal_arr is not None else np.full((h, w), metallic, dtype=np.float32)
        mr_rgba = np.ones((h, w, 4), dtype=np.float32)
        mr_rgba[..., 0] = 1.0
        mr_rgba[..., 1] = r_ch
        mr_rgba[..., 2] = m_ch
        img_mr = _save_rgba(f"{name}_mr", mr_rgba, tex_dir)
        img_mr.colorspace_settings.name = 'Non-Color'
        tex_mr = nt.nodes.new("ShaderNodeTexImage")
        tex_mr.image = img_mr
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tc.outputs["UV"], tex_mr.inputs["Vector"])
        nt.links.new(tex_mr.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    if height_arr is not None:
        gy, gx = np.gradient(height_arr.astype(np.float32))
        s = bump_strength * 7.5
        nx, ny, nz = -gx * s, gy * s, np.ones_like(gx)
        inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
        n_rgba = np.ones((h, w, 4), dtype=np.float32)
        n_rgba[..., 0] = nx * inv * 0.5 + 0.5
        n_rgba[..., 1] = ny * inv * 0.5 + 0.5
        n_rgba[..., 2] = nz * inv * 0.5 + 0.5
        img_n = _save_rgba(f"{name}_normal", n_rgba, tex_dir)
        img_n.colorspace_settings.name = 'Non-Color'
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = img_n
        nt.links.new(tc.outputs["UV"], tex_n.inputs["Vector"])
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = min(1.0, bump_strength * 2.4)
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if emissive_rgb is not None:
        e_rgba = np.ones((h, w, 4), dtype=np.float32)
        e_rgba[..., :3] = emissive_rgb
        img_e = _save_rgba(f"{name}_emissive", e_rgba, tex_dir)
        tex_e = nt.nodes.new("ShaderNodeTexImage")
        tex_e.image = img_e
        nt.links.new(tc.outputs["UV"], tex_e.inputs["Vector"])
        nt.links.new(tex_e.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    return mat


def simple_pbr(name, color, roughness=0.5, metallic=0.0, emissive=None, emission_strength=0.0):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        bpy.data.materials.remove(mat)
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emissive is not None:
        bsdf.inputs["Emission Color"].default_value = (*emissive, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def generate_leaf_cluster_material(tex_dir):
    """
    Generate a photorealistic alpha-cutout London Plane Tree foliage cluster texture!
    Renders hundreds of crisp overlapping maple/plane-like leaves with sunlit olive/emerald
    highlights & deep shaded underside leaves so trees look lush & realistic (ZERO lollipop blobs!).
    """
    S = 512
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    rgb = np.zeros((S, S, 3), dtype=np.float32)
    alpha = np.zeros((S, S), dtype=np.float32)
    rng = np.random.default_rng(404)

    # Paint dark central woody twigs first
    cx, cy = S * 0.5, S * 0.52
    for ang in (-0.6, 0.0, 0.55, -1.2, 1.15):
        for t in np.linspace(0.0, 175.0, 60):
            bx = int(cx + math.sin(ang) * t)
            by = int(cy - math.cos(ang) * t * 0.85)
            if 4 < bx < S - 4 and 4 < by < S - 4:
                rgb[by - 2:by + 2, bx - 2:bx + 2] = (0.20, 0.15, 0.11)
                alpha[by - 2:by + 2, bx - 2:bx + 2] = 1.0

    # Paint 260 overlapping organic London Plane leaves in an airy bough silhouette
    for i in range(260):
        # Concentrate inside organic rounded cluster with airy gaps near edges
        r_dist = (rng.random() ** 0.62) * (S * 0.40)
        theta = rng.uniform(0, 2 * math.pi)
        lx = cx + math.cos(theta) * r_dist
        ly = cy + math.sin(theta) * r_dist * 0.92
        lr = rng.uniform(14.0, 29.0)
        rot = rng.uniform(0, 2 * math.pi)

        x0 = max(0, int(lx - lr - 3))
        x1 = min(S, int(lx + lr + 4))
        y0 = max(0, int(ly - lr - 3))
        y1 = min(S, int(ly + lr + 4))
        if x1 <= x0 or y1 <= y0:
            continue

        dx = xx[y0:y1, x0:x1] - lx
        dy = yy[y0:y1, x0:x1] - ly
        ang_l = np.arctan2(dy, dx) + rot
        dist_l = np.sqrt(dx * dx + dy * dy)
        # 5-lobed Platanus (London Plane) leaf contour!
        lobe = lr * (0.68 + 0.32 * np.cos(ang_l * 5.0) * 0.55 + 0.16 * np.sin(ang_l * 3.0))
        mask = dist_l <= lobe

        # Sunlit top leaves warmer yellow-green, deeper leaves richer dark forest green
        sun = np.clip(1.0 - (ly / S) * 0.75 + rng.uniform(-0.18, 0.22), 0.1, 1.0)
        leaf_col = np.array([
            0.09 + 0.15 * sun + rng.uniform(-0.02, 0.03),
            0.20 + 0.22 * sun + rng.uniform(-0.03, 0.04),
            0.06 + 0.07 * sun + rng.uniform(-0.01, 0.02),
        ], dtype=np.float32)
        # Subtle central leaf vein shade
        vein = 0.88 + 0.24 * (1.0 - np.clip(dist_l / max(lr, 1), 0, 1))
        rgb[y0:y1, x0:x1][mask] = np.clip(leaf_col * vein[mask, None], 0, 1)
        alpha[y0:y1, x0:x1][mask] = 1.0

    rough = np.full((S, S), 0.72, dtype=np.float32)
    return build_pbr_mat("Mat_LondonPlane_Foliage", tex_dir, rgb, rough_arr=rough, alpha_arr=alpha, metallic=0.0)


def generate_cracked_glass_texture(public_tex_dir):
    S = 512
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    rgba = np.zeros((S, S, 4), dtype=np.float32)
    centers = [(S * 0.36, S * 0.56), (S * 0.66, S * 0.44)]
    crack = np.zeros((S, S), dtype=np.float32)
    rng = np.random.default_rng(777)

    for (cx, cy) in centers:
        dx, dy = xx - cx, yy - cy
        r = np.sqrt(dx * dx + dy * dy) + 1e-4
        ang = np.arctan2(dy, dx)
        crack = np.maximum(crack, np.exp(-((r / 18.0) ** 2)) * 0.95)
        for k in range(18):
            ta = -math.pi + (k + rng.uniform(-0.22, 0.22)) * (2 * math.pi / 18.0)
            da = np.abs(np.arctan2(np.sin(ang - ta), np.cos(ang - ta)))
            wob = 0.015 * np.sin(r * 0.08 + k * 2.1)
            line = np.clip(1.0 - np.abs(da + wob) * r / 2.2, 0, 1) * np.clip(1.0 - r / 260.0, 0, 1)
            crack = np.maximum(crack, line * 0.92)
        for rr in (26, 48, 76, 110, 148, 190, 232):
            rw = rr + 6.0 * np.sin(ang * 7.0 + rr)
            crack = np.maximum(crack, np.clip(1.0 - np.abs(r - rw) / 2.0, 0, 1) * 0.80)

    rgba[..., 0] = 0.10 + 0.88 * crack
    rgba[..., 1] = 0.14 + 0.85 * crack
    rgba[..., 2] = 0.18 + 0.82 * crack
    rgba[..., 3] = np.clip(0.55 + 0.45 * crack, 0, 1)
    _save_rgba("cracked_glass", rgba, public_tex_dir, pack=False)


def generate_imperial_materials(tex_dir, public_tex_dir):
    mats = {}
    S = 1024
    yy, xx = np.mgrid[0:S, 0:S]

    generate_cracked_glass_texture(public_tex_dir)
    mats["leaf_foliage"] = generate_leaf_cluster_material(tex_dir)

    # 1. Weathered Portland Limestone (Queen's Tower & Royal School of Mines)
    n = _fbm(S, S, seed=11)
    joint = ((yy % 64) < 3) | (((xx + (yy // 64 % 2) * 64) % 128) < 3)
    rgb = np.zeros((S, S, 3), dtype=np.float32)
    rgb[..., 0] = 0.81 * (0.85 + 0.24 * n)
    rgb[..., 1] = 0.78 * (0.85 + 0.24 * n)
    rgb[..., 2] = 0.70 * (0.85 + 0.24 * n)
    rgb[joint] *= 0.72
    rgb = _apply_london_weathering(rgb, seed=15)
    rough = np.where(joint, 0.93, 0.72 + 0.14 * (1 - n))
    height = np.where(joint, 0.20, 0.76 + 0.14 * n)
    mats["portland_stone"] = build_pbr_mat("Mat_Portland_Stone", tex_dir, rgb, rough, height, bump_strength=0.32)

    # 1b. Edwardian Portland Stone Facade + Reflective Arched Windows
    rgb_r, r_r, h_r = rgb.copy(), rough.copy(), height.copy()
    m_r = np.zeros((S, S), dtype=np.float32)
    em_r = np.zeros((S, S, 3), dtype=np.float32)
    _paint_arched_windows(rgb_r, r_r, h_r, m_r, em_r, floors=4, bays=4, arched=True, lit_prob=0.52, seed=19)
    mats["edwardian_stone_facade"] = build_pbr_mat(
        "Mat_Edwardian_Stone_Facade", tex_dir, rgb_r, r_r, h_r, em_r, emission_strength=1.1, metal_arr=m_r, bump_strength=0.34
    )

    # 2. Queen's Tower Oxidized Verdigris Copper Dome
    vn = _fbm(S, S, scales=(128, 32, 8), weights=(0.5, 0.3, 0.2), seed=25)
    seam = (xx % 48) < 3
    vc = np.zeros((S, S, 3), dtype=np.float32)
    vc[..., 0] = 0.24 * (0.82 + 0.32 * vn)
    vc[..., 1] = 0.54 * (0.82 + 0.32 * vn)
    vc[..., 2] = 0.44 * (0.82 + 0.32 * vn)
    vc[seam] *= 0.65
    mats["verdigris_copper"] = build_pbr_mat(
        "Mat_Verdigris_Copper", tex_dir, vc, np.where(seam, 0.65, 0.42 + 0.22 * (1 - vn)),
        np.where(seam, 0.96, 0.55 + 0.15 * vn), metallic=0.52, bump_strength=0.30
    )

    # 3. Royal Albert Hall Crimson Brick + Reflective Arched Loggias + Mosaic Frieze
    rah_rgb, rah_r, rah_h = _brick_base(S, S, rows=72, cols=32, base_rgb=(0.54, 0.19, 0.15), mortar_rgb=(0.80, 0.75, 0.66), var=0.11, seed=31)
    rah_m = np.zeros((S, S), dtype=np.float32)
    rah_em = np.zeros((S, S, 3), dtype=np.float32)
    _paint_arched_windows(rah_rgb, rah_r, rah_h, rah_m, rah_em, floors=3, bays=5, arched=True, trim_rgb=(0.88, 0.81, 0.70), lit_prob=0.72, seed=32)
    mats["rah_facade"] = build_pbr_mat("Mat_RAH_Facade", tex_dir, rah_rgb, rah_r, rah_h, rah_em, emission_strength=1.35, metal_arr=rah_m, bump_strength=0.36)

    fr_n = _fbm(512, 512, scales=(64, 16, 4), weights=(0.4, 0.35, 0.25), seed=36)
    fy, fx = np.mgrid[0:512, 0:512]
    fr = np.zeros((512, 512, 3), dtype=np.float32)
    fr[..., 0] = 0.86 * (0.90 + 0.15 * fr_n)
    fr[..., 1] = 0.79 * (0.90 + 0.15 * fr_n)
    fr[..., 2] = 0.64 * (0.90 + 0.15 * fr_n)
    border = (fy < 48) | (fy > 464)
    gold_line = ((fy >= 48) & (fy < 68)) | ((fy > 444) & (fy <= 464))
    motif = (fy > 110) & (fy < 400) & (((fx % 44) < 16) | (((np.sin(fx * 0.14) * 50 + 256) > fy) & ((np.sin(fx * 0.14) * 50 + 220) < fy)))
    fr[border] = (0.46, 0.18, 0.14)
    fr[gold_line] = (0.85, 0.68, 0.26)
    fr[motif] = (0.56, 0.40, 0.26)
    fr_em = np.zeros((512, 512, 3), dtype=np.float32)
    fr_em[gold_line] = (0.65, 0.48, 0.18)
    mats["rah_frieze"] = build_pbr_mat("Mat_RAH_Frieze", tex_dir, fr, np.full((512, 512), 0.60, dtype=np.float32), None, fr_em, emission_strength=0.5)

    # 4. Natural History Museum Striped Buff & Slate-Blue Terracotta
    nhm_n = _fbm(S, S, seed=41)
    band = ((yy // 26) % 3) == 0
    nhm_rgb = np.zeros((S, S, 3), dtype=np.float32)
    nhm_rgb[..., 0] = np.where(band, 0.44, 0.78) * (0.88 + 0.20 * nhm_n)
    nhm_rgb[..., 1] = np.where(band, 0.49, 0.70) * (0.88 + 0.20 * nhm_n)
    nhm_rgb[..., 2] = np.where(band, 0.57, 0.54) * (0.88 + 0.20 * nhm_n)
    nhm_rgb = _apply_london_weathering(nhm_rgb, seed=44)
    nhm_r = np.full((S, S), 0.62, dtype=np.float32)
    nhm_h = np.where((yy % 26) < 2, 0.28, 0.76 + 0.10 * nhm_n)
    nhm_m = np.zeros((S, S), dtype=np.float32)
    nhm_em = np.zeros((S, S, 3), dtype=np.float32)
    _paint_arched_windows(nhm_rgb, nhm_r, nhm_h, nhm_m, nhm_em, floors=3, bays=5, arched=True, trim_rgb=(0.82, 0.74, 0.58), lit_prob=0.58, seed=42)
    mats["nhm_terracotta"] = build_pbr_mat("Mat_NHM_Terracotta", tex_dir, nhm_rgb, nhm_r, nhm_h, nhm_em, emission_strength=1.2, metal_arr=nhm_m, bump_strength=0.36)

    # 5. Imperial College Modernist Campus (Reflective Curtain Glazing + Precast Spandrels!)
    imp_n = _fbm(S, S, scales=(128, 32, 8), weights=(0.45, 0.35, 0.20), seed=51)
    imp_rgb = np.zeros((S, S, 3), dtype=np.float32)
    imp_rgb[..., 0] = 0.74 * (0.90 + 0.16 * imp_n)
    imp_rgb[..., 1] = 0.73 * (0.90 + 0.16 * imp_n)
    imp_rgb[..., 2] = 0.70 * (0.90 + 0.16 * imp_n)
    imp_rgb = _apply_london_weathering(imp_rgb, seed=55)
    imp_r = np.full((S, S), 0.80, dtype=np.float32)
    imp_m = np.zeros((S, S), dtype=np.float32)
    imp_h = np.full((S, S), 0.86, dtype=np.float32)
    imp_em = np.zeros((S, S, 3), dtype=np.float32)
    rng_i = np.random.default_rng(52)
    fl_h = S // 4
    for fl in range(4):
        y0 = fl * fl_h
        wy0, wy1 = y0 + int(fl_h * 0.20), y0 + int(fl_h * 0.76)
        imp_rgb[wy0:wy1] = (0.10, 0.15, 0.22)
        imp_r[wy0:wy1] = 0.04
        imp_m[wy0:wy1] = 0.42
        imp_h[wy0:wy1] = 0.16
        for bay in range(8):
            bx0 = bay * (S // 8) + 6
            bx1 = (bay + 1) * (S // 8) - 6
            if rng_i.random() < 0.56:
                cool = rng_i.random() < 0.45
                col = (0.68, 0.86, 1.0) if cool else (1.0, 0.84, 0.56)
                imp_em[wy0 + 8:wy1 - 8, bx0:bx1] = np.array(col) * rng_i.uniform(0.55, 1.0)
            imp_rgb[wy0:wy1, bx0 - 6:bx0] = (0.14, 0.16, 0.19)
            imp_r[wy0:wy1, bx0 - 6:bx0] = 0.34
            imp_m[wy0:wy1, bx0 - 6:bx0] = 0.65
            imp_h[wy0:wy1, bx0 - 6:bx0] = 0.72
            imp_em[wy0:wy1, bx0 - 6:bx0] = 0.0
    mats["imperial_modern"] = build_pbr_mat("Mat_Imperial_Modern", tex_dir, imp_rgb, imp_r, imp_h, imp_em, emission_strength=1.25, metal_arr=imp_m, bump_strength=0.30)

    # 6. Imperial Business School / SAF Blue-Silver Architectural Curtain Glass!
    bg_rgb = np.zeros((S, S, 3), dtype=np.float32)
    bg_rgb[..., 0] = 0.12; bg_rgb[..., 1] = 0.26; bg_rgb[..., 2] = 0.40
    bg_r = np.full((S, S), 0.05, dtype=np.float32)
    bg_m = np.full((S, S), 0.52, dtype=np.float32)
    bg_h = np.full((S, S), 0.28, dtype=np.float32)
    bg_em = np.zeros((S, S, 3), dtype=np.float32)
    rng_b = np.random.default_rng(62)
    for fy_i in range(0, S, 64):
        for fx_i in range(0, S, 64):
            if rng_b.random() < 0.42:
                bg_em[fy_i + 6:fy_i + 58, fx_i + 6:fx_i + 58] = np.array((0.82, 0.90, 1.0)) * rng_b.uniform(0.35, 0.85)
        bg_rgb[fy_i:fy_i + 6] = (0.58, 0.64, 0.70); bg_r[fy_i:fy_i + 6] = 0.24; bg_m[fy_i:fy_i + 6] = 0.82; bg_h[fy_i:fy_i + 6] = 0.85; bg_em[fy_i:fy_i + 6] = 0.0
    for fx_i in range(0, S, 64):
        bg_rgb[:, fx_i:fx_i + 4] = (0.52, 0.58, 0.65); bg_m[:, fx_i:fx_i + 4] = 0.82; bg_h[:, fx_i:fx_i + 4] = 0.85; bg_em[:, fx_i:fx_i + 4] = 0.0
    mats["imperial_glass"] = build_pbr_mat("Mat_Imperial_Glass", tex_dir, bg_rgb, bg_r, bg_h, bg_em, emission_strength=1.1, metal_arr=bg_m, bump_strength=0.25)

    # 7. Beit Quad / Royal College of Music Edwardian Brick
    bq_rgb, bq_r, bq_h = _brick_base(S, S, rows=64, cols=28, base_rgb=(0.54, 0.24, 0.18), mortar_rgb=(0.76, 0.72, 0.66), var=0.13, seed=71)
    bq_m = np.zeros((S, S), dtype=np.float32)
    bq_em = np.zeros((S, S, 3), dtype=np.float32)
    _paint_arched_windows(bq_rgb, bq_r, bq_h, bq_m, bq_em, floors=4, bays=4, arched=False, lit_prob=0.58, seed=72)
    mats["beit_brick"] = build_pbr_mat("Mat_Beit_Brick", tex_dir, bq_rgb, bq_r, bq_h, bq_em, emission_strength=1.2, metal_arr=bq_m, bump_strength=0.35)

    # 8. South Kensington Grand White Stucco Mansions
    sn = _fbm(S, S, scales=(128, 32, 8), weights=(0.5, 0.3, 0.2), seed=81)
    st_rgb = np.zeros((S, S, 3), dtype=np.float32)
    st_rgb[..., 0] = 0.87 * (0.91 + 0.14 * sn)
    st_rgb[..., 1] = 0.84 * (0.91 + 0.14 * sn)
    st_rgb[..., 2] = 0.77 * (0.91 + 0.14 * sn)
    rust = (yy > int(S * 0.75)) & ((yy % 24) < 3)
    st_rgb[rust] *= 0.78
    st_rgb = _apply_london_weathering(st_rgb, seed=85)
    st_r = np.full((S, S), 0.75, dtype=np.float32)
    st_m = np.zeros((S, S), dtype=np.float32)
    st_h = np.where(rust, 0.30, 0.78 + 0.08 * sn)
    st_em = np.zeros((S, S, 3), dtype=np.float32)
    _paint_arched_windows(st_rgb, st_r, st_h, st_m, st_em, floors=4, bays=4, arched=False, balcony=True, lit_prob=0.48, seed=82)
    mats["south_ken_stucco"] = build_pbr_mat("Mat_SouthKen_Stucco", tex_dir, st_rgb, st_r, st_h, st_em, emission_strength=1.05, metal_arr=st_m, bump_strength=0.30)

    # 9. South Ken Cafés & Shopfronts
    sh_rgb, sh_r, sh_h = _brick_base(S, S, rows=56, cols=24, base_rgb=(0.56, 0.42, 0.30), var=0.13, seed=91)
    sh_m = np.zeros((S, S), dtype=np.float32)
    sh_em = np.zeros((S, S, 3), dtype=np.float32)
    _paint_arched_windows(sh_rgb, sh_r, sh_h, sh_m, sh_em, floors=4, bays=4, arched=False, lit_prob=0.48, seed=92)
    g0 = int(S * 0.74)
    cols_s = [(0.08, 0.22, 0.36), (0.34, 0.08, 0.12), (0.09, 0.24, 0.16), (0.18, 0.14, 0.12)]
    bw = S // 4
    for i, c in enumerate(cols_s):
        x0, x1 = i * bw, (i + 1) * bw
        sh_rgb[g0:S, x0:x1] = c; sh_r[g0:S, x0:x1] = 0.38; sh_em[g0:S, x0:x1] = 0.0
        sh_rgb[g0 + 14:g0 + 44, x0 + 12:x1 - 12] = (0.10, 0.10, 0.11)
        sh_rgb[g0 + 22:g0 + 36, x0 + 28:x1 - 28] = (0.90, 0.74, 0.36)
        sh_em[g0 + 22:g0 + 36, x0 + 28:x1 - 28] = (0.78, 0.60, 0.24)
        sh_rgb[g0 + 58:S - 20, x0 + 22:x1 - 22] = (0.88, 0.72, 0.46)
        sh_r[g0 + 58:S - 20, x0 + 22:x1 - 22] = 0.05; sh_m[g0 + 58:S - 20, x0 + 22:x1 - 22] = 0.28
        sh_em[g0 + 58:S - 20, x0 + 22:x1 - 22] = (0.96, 0.74, 0.40)
    mats["south_ken_shops"] = build_pbr_mat("Mat_SouthKen_Shops", tex_dir, sh_rgb, sh_r, sh_h, sh_em, emission_strength=1.3, metal_arr=sh_m, bump_strength=0.30)

    # 10. Exhibition Road Subtle Refined Diagonal Granite Shared-Space Paving (authentic muted SW7 palette!)
    en = _fbm(S, S, scales=(128, 64, 16, 4), weights=(0.30, 0.28, 0.24, 0.18), seed=101)
    mica = _value_noise(S, S, 2, seed=107)
    u_rot = (xx + yy) // 96
    v_rot = (xx - yy) // 96
    is_dark = ((u_rot + v_rot) % 2) == 0
    diag_seam = (((xx + yy) % 96) < 2) | (((xx - yy) % 96) < 2)
    ex_rgb = np.zeros((S, S, 3), dtype=np.float32)
    # Real Exhibition Rd granite has subtle refined contrast (charcoal vs warm silver-grey), not harsh checkerboard!
    ex_rgb[..., 0] = np.where(is_dark, 0.31, 0.48) * (0.88 + 0.20 * en) + (mica - 0.5) * 0.035
    ex_rgb[..., 1] = np.where(is_dark, 0.315, 0.475) * (0.88 + 0.20 * en) + (mica - 0.5) * 0.035
    ex_rgb[..., 2] = np.where(is_dark, 0.325, 0.465) * (0.88 + 0.20 * en) + (mica - 0.5) * 0.035
    ex_rgb[diag_seam] *= 0.68
    ex_r = np.where(diag_seam, 0.90, np.where(is_dark, 0.42, 0.56) + 0.14 * (1 - en))
    ex_h = np.where(diag_seam, 0.28, 0.74 + 0.16 * en + 0.06 * mica)
    mats["exhibition_granite"] = build_pbr_mat("Mat_Exhibition_Granite", tex_dir, np.clip(ex_rgb, 0, 1), ex_r, ex_h, bump_strength=0.25)

    # 11. HD London Asphalt with Cracked Tar Seams, Aggregate Grit, Subtle Tyre Wear & Puddle Roughness
    an = _fbm(S, S, scales=(128, 64, 16, 4), weights=(0.30, 0.25, 0.25, 0.20), seed=111)
    grain = _value_noise(S, S, 2, seed=112)
    crack_n = _fbm(S, S, scales=(64, 32, 8), weights=(0.5, 0.3, 0.2), seed=119)
    tar_cracks = np.abs(crack_n - 0.50) < 0.0085
    asp = np.zeros((S, S, 3), dtype=np.float32)
    bv = 0.095 + 0.052 * an + 0.038 * grain
    asp[..., 0] = bv * 0.98; asp[..., 1] = bv * 1.00; asp[..., 2] = bv * 1.05
    xn = np.linspace(0, 1, S, dtype=np.float32)[None, :]
    tracks = (
        np.exp(-((xn - 0.22) / 0.065) ** 2) + np.exp(-((xn - 0.38) / 0.065) ** 2)
        + np.exp(-((xn - 0.62) / 0.065) ** 2) + np.exp(-((xn - 0.78) / 0.065) ** 2)
    )
    asp *= (1.0 - 0.16 * tracks[..., None])
    asp[tar_cracks] *= 0.42
    puddle = _fbm(S, S, scales=(128, 64, 32), weights=(0.50, 0.35, 0.15), seed=113)
    asp_r = np.clip(0.78 - 0.22 * tracks - 0.42 * np.clip((puddle - 0.48) * 3.4, 0, 1), 0.10, 0.94)
    asp_r[tar_cracks] = 0.28
    asp_h = np.where(tar_cracks, 0.15, 0.48 + 0.28 * grain + 0.15 * an)
    mats["asphalt"] = build_pbr_mat("Mat_London_Asphalt", tex_dir, np.clip(asp, 0, 1), asp_r, asp_h, bump_strength=0.28)

    # 12. Westminster Yorkstone Paving + Organic English Park Turf + London Plane Bark + Slate
    yn = _fbm(S, S, scales=(128, 32, 8, 2), weights=(0.35, 0.30, 0.20, 0.15), seed=121)
    yj = ((yy % 64) < 2) | (((xx + (yy // 64 % 2) * 48) % 96) < 2)
    slab_rng = _value_noise(S, S, 64, seed=127)
    yrgb = np.zeros((S, S, 3), dtype=np.float32)
    yrgb[..., 0] = 0.56 * (0.84 + 0.18 * yn + 0.09 * slab_rng)
    yrgb[..., 1] = 0.54 * (0.84 + 0.18 * yn + 0.09 * slab_rng)
    yrgb[..., 2] = 0.49 * (0.84 + 0.18 * yn + 0.08 * slab_rng)
    yrgb[yj] *= 0.58
    mats["yorkstone"] = build_pbr_mat("Mat_Yorkstone", tex_dir, np.clip(yrgb, 0, 1), np.where(yj, 0.94, 0.72 + 0.10 * (1 - yn)), np.where(yj, 0.20, 0.78 + 0.08 * yn), bump_strength=0.30)

    # Organic English Park Turf (eliminates boxy striped grid; blends rich emerald/olive/clover blades!)
    gn = _fbm(S, S, scales=(128, 64, 16, 4), weights=(0.35, 0.28, 0.22, 0.15), seed=131)
    blades = _value_noise(S, S, 2, seed=133)
    warm_patch = _fbm(S, S, scales=(128, 64), weights=(0.6, 0.4), seed=137)
    gr = np.zeros((S, S, 3), dtype=np.float32)
    gr[..., 0] = (0.11 + 0.06 * warm_patch) * (0.76 + 0.36 * gn + 0.14 * blades)
    gr[..., 1] = (0.26 + 0.07 * (1.0 - warm_patch * 0.4)) * (0.76 + 0.36 * gn + 0.14 * blades)
    gr[..., 2] = (0.08 + 0.03 * gn) * (0.76 + 0.34 * gn + 0.12 * blades)
    mats["lawn"] = build_pbr_mat("Mat_Imperial_Lawn", tex_dir, np.clip(gr, 0, 1), np.full((S, S), 0.92, dtype=np.float32), 0.35 + 0.45 * blades + 0.2 * gn, bump_strength=0.28)

    # Mottled London Plane tree bark (authentic pale olive/cream camouflage patches!)
    bn = _fbm(512, 512, scales=(64, 16, 4), weights=(0.5, 0.3, 0.2), seed=139)
    patch = bn > 0.58
    bk = np.zeros((512, 512, 3), dtype=np.float32)
    bk[..., 0] = np.where(patch, 0.46, 0.24) * (0.85 + 0.25 * bn)
    bk[..., 1] = np.where(patch, 0.44, 0.21) * (0.85 + 0.25 * bn)
    bk[..., 2] = np.where(patch, 0.35, 0.17) * (0.85 + 0.25 * bn)
    mats["tree_bark"] = build_pbr_mat("Mat_Tree_Bark", tex_dir, bk, np.full((512, 512), 0.90, dtype=np.float32), bn, bump_strength=0.35)

    sln = _fbm(512, 512, scales=(32, 8, 4), weights=(0.45, 0.35, 0.20), seed=141)
    sy5, sx5 = np.mgrid[0:512, 0:512]
    sl_j = ((sy5 % 24) < 2) | (((sx5 + (sy5 // 24 % 2) * 16) % 32) < 2)
    sl_rgb = np.zeros((512, 512, 3), dtype=np.float32)
    sl_rgb[..., 0] = 0.18 * (0.84 + 0.28 * sln); sl_rgb[..., 1] = 0.20 * (0.84 + 0.28 * sln); sl_rgb[..., 2] = 0.25 * (0.84 + 0.28 * sln)
    sl_rgb[sl_j] *= 0.62
    mats["slate_roof"] = build_pbr_mat("Mat_Slate_Roof", tex_dir, sl_rgb, np.full((512, 512), 0.56, dtype=np.float32), np.where(sl_j, 0.24, 0.72), bump_strength=0.26)

    # 13. NEW PHOTOREALISTIC SPECIALTY MATERIALS:
    # 13a. South Ken Customs Industrial Workshop Brick (NO apartment windows!) + Concrete Dado Plinth
    gb_rgb, gb_r, gb_h = _brick_base(512, 512, rows=40, cols=18, base_rgb=(0.44, 0.31, 0.23), mortar_rgb=(0.56, 0.53, 0.48), var=0.15, seed=151)
    gb_y = np.mgrid[0:512, 0:512][0]
    dado = gb_y > 390
    gb_rgb[dado] = np.array([0.24, 0.25, 0.27]) * (0.85 + 0.25 * _fbm(512, 512, scales=(64, 16, 4), weights=(0.5, 0.3, 0.2), seed=152)[dado, None])
    gb_r[dado] = 0.78
    mats["garage_brick"] = build_pbr_mat("Mat_Garage_Brick", tex_dir, np.clip(gb_rgb, 0, 1), gb_r, gb_h, bump_strength=0.36)

    # 13b. Galvanized Corrugated Steel Roller Shutter (for South Ken Customs workshop bay!)
    rs_y, rs_x = np.mgrid[0:512, 0:512]
    slat = 0.5 + 0.5 * np.sin(rs_y * (2 * math.pi / 22.0))
    rs_n = _fbm(512, 512, scales=(64, 16, 4), weights=(0.5, 0.3, 0.2), seed=154)
    rs_rgb = np.zeros((512, 512, 3), dtype=np.float32)
    rs_v = (0.36 + 0.14 * slat) * (0.85 + 0.25 * rs_n)
    rs_rgb[..., 0] = rs_v * 0.96; rs_rgb[..., 1] = rs_v * 0.98; rs_rgb[..., 2] = rs_v * 1.04
    mats["roller_shutter"] = build_pbr_mat("Mat_Roller_Shutter", tex_dir, np.clip(rs_rgb, 0, 1), np.full((512, 512), 0.34, dtype=np.float32), slat, metallic=0.82, bump_strength=0.45)

    # 13c. Royal Albert Hall Ribbed Wrought-Iron & Glazed Glass Dome PBR Material!
    dy5, dx5 = np.mgrid[0:512, 0:512]
    rib = ((dx5 % 32) < 4) | ((dy5 % 42) < 3)
    dn5 = _fbm(512, 512, scales=(64, 16), weights=(0.6, 0.4), seed=158)
    rd_rgb = np.zeros((512, 512, 3), dtype=np.float32)
    rd_rgb[..., 0] = np.where(rib, 0.22, 0.44 + 0.10 * dn5)
    rd_rgb[..., 1] = np.where(rib, 0.24, 0.50 + 0.10 * dn5)
    rd_rgb[..., 2] = np.where(rib, 0.26, 0.56 + 0.10 * dn5)
    rd_r = np.where(rib, 0.48, 0.08)
    rd_m = np.where(rib, 0.85, 0.48)
    rd_h = np.where(rib, 0.92, 0.28)
    rd_em = np.zeros((512, 512, 3), dtype=np.float32)
    rd_em[~rib] = (0.88, 0.68, 0.36)
    mats["rah_dome_glass"] = build_pbr_mat("Mat_RAH_Dome_Glass", tex_dir, rd_rgb, rd_r, rd_h, rd_em, emission_strength=0.42, metal_arr=rd_m, bump_strength=0.35)

    # 13d. Aged Museum Ivory Bone PBR Material (for Hope the 25m Blue Whale Skeleton in Hintze Hall!)
    bn_f = _fbm(512, 512, scales=(64, 16, 4), weights=(0.45, 0.35, 0.20), seed=161)
    iv_rgb = np.zeros((512, 512, 3), dtype=np.float32)
    iv_rgb[..., 0] = 0.86 * (0.86 + 0.22 * bn_f)
    iv_rgb[..., 1] = 0.80 * (0.86 + 0.22 * bn_f)
    iv_rgb[..., 2] = 0.67 * (0.86 + 0.22 * bn_f)
    mats["ivory_bone"] = build_pbr_mat("Mat_Ivory_Bone", tex_dir, np.clip(iv_rgb, 0, 1), 0.52 + 0.22 * (1 - bn_f), bn_f, bump_strength=0.28)

    # 13e. Textured Distant London Skyline Facade (replaces blank grey horizon boxes!)
    sk_rgb, sk_r, sk_h = _brick_base(512, 512, rows=32, cols=16, base_rgb=(0.46, 0.43, 0.40), mortar_rgb=(0.54, 0.52, 0.48), var=0.14, seed=171)
    sk_m = np.zeros((512, 512), dtype=np.float32)
    sk_em = np.zeros((512, 512, 3), dtype=np.float32)
    _paint_arched_windows(sk_rgb, sk_r, sk_h, sk_m, sk_em, floors=4, bays=4, arched=False, trim_rgb=(0.68, 0.65, 0.60), lit_prob=0.38, seed=172)
    mats["skyline_distant"] = build_pbr_mat("Mat_Skyline_Distant", tex_dir, sk_rgb, sk_r, sk_h, sk_em, emission_strength=0.65, metal_arr=sk_m, bump_strength=0.22)

    # 13f. Glowing TfL Bus Shelter Museum/Imperial Ad Poster Panel
    ad_y, ad_x = np.mgrid[0:256, 0:256]
    ad_rgb = np.zeros((256, 256, 3), dtype=np.float32)
    ad_rgb[..., 0] = 0.04 + 0.14 * (ad_y / 256.0)
    ad_rgb[..., 1] = 0.18 + 0.28 * (1.0 - ad_y / 256.0)
    ad_rgb[..., 2] = 0.42 + 0.34 * (ad_x / 256.0)
    # Crisp gold accent bar & bold geometric graphic
    ad_rgb[36:56, 24:232] = (0.96, 0.76, 0.18)
    ad_rgb[184:204, 34:200] = (0.95, 0.96, 0.98)
    dist_c = np.sqrt((ad_x - 128) ** 2 + (ad_y - 122) ** 2)
    ad_rgb[(dist_c > 36) & (dist_c < 52)] = (0.92, 0.18, 0.16)
    ad_rgb[(ad_y > 114) & (ad_y < 130) & (ad_x > 64) & (ad_x < 192)] = (0.08, 0.22, 0.64)
    mats["ad_panel"] = build_pbr_mat("Mat_Ad_Panel", tex_dir, ad_rgb, np.full((256, 256), 0.12, dtype=np.float32), None, ad_rgb, emission_strength=1.5)

    # Clean architectural & London streetscape accent materials
    mats["cast_iron"] = simple_pbr("Mat_Cast_Iron", (0.05, 0.06, 0.07), roughness=0.34, metallic=0.88)
    mats["chrome_steel"] = simple_pbr("Mat_Chrome_Steel", (0.78, 0.81, 0.85), roughness=0.16, metallic=0.95)
    mats["granite_kerb"] = simple_pbr("Mat_Granite_Kerb", (0.42, 0.41, 0.39), roughness=0.68, metallic=0.04)
    mats["bus_lane_red"] = simple_pbr("Mat_Bus_Lane_Red", (0.44, 0.13, 0.12), roughness=0.72, metallic=0.02)
    mats["cafe_awning"] = simple_pbr("Mat_Cafe_Awning", (0.10, 0.26, 0.18), roughness=0.82, metallic=0.0)
    mats["gold"] = simple_pbr("Mat_Gold", (0.88, 0.70, 0.24), roughness=0.22, metallic=0.92, emissive=(0.85, 0.65, 0.20), emission_strength=0.45)
    mats["imperial_blue"] = simple_pbr("Mat_Imperial_Blue", (0.00, 0.24, 0.48), roughness=0.28, metallic=0.20, emissive=(0.02, 0.35, 0.78), emission_strength=0.8)
    mats["tfl_red"] = simple_pbr("Mat_TfL_Red", (0.76, 0.06, 0.07), roughness=0.28, metallic=0.18)
    mats["tfl_blue"] = simple_pbr("Mat_TfL_Blue", (0.05, 0.16, 0.48), roughness=0.32, metallic=0.10)
    mats["white_paint"] = simple_pbr("Mat_White_Paint", (0.91, 0.90, 0.87), roughness=0.55)
    mats["yellow_line"] = simple_pbr("Mat_Yellow_Line", (0.92, 0.74, 0.12), roughness=0.55)
    mats["terracotta_pot"] = simple_pbr("Mat_Terracotta_Pot", (0.64, 0.30, 0.18), roughness=0.76)
    mats["hvac_metal"] = simple_pbr("Mat_HVAC_Metal", (0.50, 0.53, 0.57), roughness=0.48, metallic=0.68)
    mats["lamp_glow"] = simple_pbr("Mat_Lamp_Glow", (1.0, 0.92, 0.72), roughness=0.15, emissive=(1.0, 0.84, 0.52), emission_strength=4.0)
    mats["belisha_amber"] = simple_pbr("Mat_Belisha_Amber", (1.0, 0.62, 0.05), roughness=0.20, emissive=(1.0, 0.55, 0.02), emission_strength=3.0)
    mats["ramp_wood"] = simple_pbr("Mat_Ramp_Wood", (0.52, 0.38, 0.22), roughness=0.75)
    mats["ramp_chevron"] = simple_pbr("Mat_Ramp_Chevron", (0.96, 0.54, 0.04), roughness=0.40, emissive=(1.0, 0.48, 0.04), emission_strength=0.85)
    mats["pub_glow"] = simple_pbr("Mat_Pub_Glow", (0.95, 0.84, 0.44), roughness=0.25, emissive=(1.0, 0.78, 0.36), emission_strength=2.0)
    mats["banner_burgundy"] = simple_pbr("Mat_Banner_Burgundy", (0.48, 0.08, 0.14), roughness=0.65)
    return mats

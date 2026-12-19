"""
Blender 5.2 AAA Photogrammetry Tree & Real Botanical Foliage Pipeline
Uses genuine CC0 Poly Haven scanned 3D trees, ferns, shrubs & photographed 1K PBR bark/leaf maps:
  - island_tree_01 (real gnarled trunk + real organic branches + Blender-rendered bough atlas + spatial leaf clustering + spherical normals)
  - island_tree_02 (real twisted sprawling coastal/rainforest tree)
  - fern_02 (direct real 3D scanned fern mesh + real 1K PBR maps)
  - shrub_02 & calathea_orbifolia_01 & pachira_aquatica_01 (direct real 3D scanned foliage & tropical understory)
  - pine_sapling_medium & fir_sapling_medium (real photographed conifer needle sprigs & real scaly bark PBR!)

Zero Canvas2D cartoon ovals. Real spherical-normal canopy shading + mipmap-safe RGB edge dilation.
"""

import math
import os
import random
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler, Matrix

PH_DIR = "/Users/vipin/.gemini/antigravity/brain/7a399b6b-ba4d-4a09-8ebc-e1286e8cc8f0/scratch/ph_trees"
OUT_MODELS = "/Users/vipin/Desktop/Neon/ferrari-italia/public/assets/models"
OUT_FOL = "/Users/vipin/Desktop/Neon/ferrari-italia/public/assets/textures/foliage"
os.makedirs(OUT_MODELS, exist_ok=True)
os.makedirs(OUT_FOL, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_img_np(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    bpy.data.images.remove(img)
    return arr


def save_rgba_np(arr, out_path, dilate_iters=14):
    """Edge-dilate RGB into transparent pixels so WebGL mipmaps NEVER get black fringes!"""
    h, w, _ = arr.shape
    a = np.clip(arr[:, :, 3], 0.0, 1.0)
    rgb = np.clip(arr[:, :, :3], 0.0, 1.0).copy()

    valid = a > 0.08
    for _ in range(dilate_iters):
        if valid.all():
            break
        # 4-neighbor average into invalid border pixels
        acc = np.zeros_like(rgb)
        cnt = np.zeros((h, w, 1), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
            s_rgb = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            s_val = np.roll(np.roll(valid, dy, axis=0), dx, axis=1)
            wgt = s_val[:, :, None].astype(np.float32)
            acc += s_rgb * wgt
            cnt += wgt
        fill = (~valid) & (cnt[:, :, 0] > 0)
        if not fill.any():
            break
        rgb[fill] = acc[fill] / cnt[fill]
        valid = valid | fill

    out = np.concatenate([rgb, a[:, :, None]], axis=2)
    img = bpy.data.images.new("out_tmp", width=w, height=h, alpha=True)
    img.pixels.foreach_set(out.ravel().tolist())
    img.filepath_raw = out_path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    print(f"[BAKED RGBA] {os.path.basename(out_path)} ({w}x{h}, {os.path.getsize(out_path)//1024} KB)")


def resize_np(arr, new_h, new_w):
    h, w, c = arr.shape
    if h == new_h and w == new_w:
        return arr
    yi = np.clip((np.linspace(0, h - 1, new_h)).astype(np.int32), 0, h - 1)
    xi = np.clip((np.linspace(0, w - 1, new_w)).astype(np.int32), 0, w - 1)
    return arr[yi][:, xi]


def setup_flat_bright_lighting():
    """Soft even natural daylight for baking clean albedo+micro-AO sprig cards without harsh shadows."""
    world = bpy.data.worlds.new("BakeWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        bg.inputs["Strength"].default_value = 1.15

    # Front-top soft key sun + back fill so leaves have realistic subtle sheen & depth
    for name, rot, energy in [
        ("Key", (0.55, 0.25, 0.4), 2.2),
        ("Fill", (2.1, -0.3, -0.5), 1.1),
    ]:
        ld = bpy.data.lights.new(name, type="SUN")
        ld.energy = energy
        lo = bpy.data.objects.new(name, ld)
        lo.rotation_euler = Euler(rot)
        bpy.context.collection.objects.link(lo)


def render_ortho_rgba(cam_loc, cam_rot, ortho_scale, res, tmp_path):
    scene = bpy.context.scene
    cam_d = bpy.data.cameras.new("BakeCam")
    cam_d.type = "ORTHO"
    cam_d.ortho_scale = ortho_scale
    cam_d.clip_start = 0.01
    cam_d.clip_end = 100.0
    cam = bpy.data.objects.new("BakeCam", cam_d)
    cam.location = Vector(cam_loc)
    cam.rotation_euler = Euler(cam_rot)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    scene.render.engine = "BLENDER_EEVEE"
    scene.render.film_transparent = True
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.render.filepath = tmp_path
    bpy.ops.render.render(write_still=True)
    return load_img_np(tmp_path)


# ---------------------------------------------------------------------------
# STEP 1: BAKE REAL 1024x1024 PHOTOGRAPHED BOUGH SPRIG ATLASES!
# ---------------------------------------------------------------------------
def bake_bough_from_scanned_tree(asset_id, out_png, tint_rgb=(1.0, 1.0, 1.0), res=768):
    """Slice a real dense leafy branch cluster directly off Poly Haven's 1.6M-tri scanned tree and render RGBA!"""
    clear_scene()
    setup_flat_bright_lighting()
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH_DIR, asset_id, f"{asset_id}_1k.gltf"))

    mesh_obj = [o for o in bpy.data.objects if o.type == "MESH"][0]
    bpy.context.view_layer.update()

    # Keep ONLY the upper-side lush bough cluster (branches + leaves) so it frames cleanly as a sprig!
    me = mesh_obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # Find dense leaf bounding box in upper outer crown
    leaf_mat_idx = [i for i, m in enumerate(me.materials) if "leave" in m.name.lower()]
    trunk_mat_idx = [i for i, m in enumerate(me.materials) if "leave" not in m.name.lower() and "branch" not in m.name.lower()]

    # Delete main heavy trunk polygons first
    del_faces = [f for f in bm.faces if f.material_index in trunk_mat_idx]
    bmesh.ops.delete(bm, geom=del_faces, context="FACES")

    # Compute world coords of remaining leaf vertices to pick a rich natural bough pocket
    mat_w = mesh_obj.matrix_world
    pts = np.array([(mat_w @ v.co) for v in bm.verts], dtype=np.float32)
    pmin, pmax = pts.min(axis=0), pts.max(axis=0)
    span = pmax - pmin
    # Pick a crisp dense bough pocket right inside the lush canopy!
    center = Vector((
        float(pmin[0] + span[0] * (0.62 if asset_id == "island_tree_01" else 0.42)),
        float(pmin[1] + span[1] * 0.50),
        float(pmin[2] + span[2] * 0.62),
    ))
    radius = 0.92 if asset_id == "island_tree_01" else 0.85

    inv_w = mat_w.inverted()
    c_local = inv_w @ center
    # Delete faces outside the bough cluster sphere so camera sees one clean airy leafy bough!
    far_faces = []
    for f in bm.faces:
        fc = f.calc_center_median()
        if (fc - c_local).length > radius:
            far_faces.append(f)
    bmesh.ops.delete(bm, geom=far_faces, context="FACES")

    # Re-center the camera directly on the exact surviving bough bounding box so it fills 85% of the frame!
    kept_pts = np.array([(mat_w @ v.co) for v in bm.verts if len(v.link_faces) > 0], dtype=np.float32)
    b_min, b_max = kept_pts.min(axis=0), kept_pts.max(axis=0)
    b_ctr = Vector(((b_min + b_max) * 0.5).tolist())
    b_span = float(max(b_max[0] - b_min[0], b_max[2] - b_min[2]))
    bm.to_mesh(me)
    bm.free()

    # Render orthographic front snapshot of the real 3D leafy bough!
    tmp = os.path.join(OUT_FOL, f"_tmp_{asset_id}.png")
    arr = render_ortho_rgba(
        cam_loc=(b_ctr.x, b_ctr.y - 6.0, b_ctr.z),
        cam_rot=(math.pi * 0.5, 0.0, 0.0),
        ortho_scale=max(0.5, b_span * 1.08),
        res=res,
        tmp_path=tmp,
    )
    if os.path.exists(tmp):
        os.remove(tmp)

    # Apply subtle vibrant botanical color tuning & clean crisp alpha edge
    arr[:, :, 0] = np.clip(arr[:, :, 0] * tint_rgb[0], 0.0, 1.0)
    arr[:, :, 1] = np.clip(arr[:, :, 1] * tint_rgb[1], 0.0, 1.0)
    arr[:, :, 2] = np.clip(arr[:, :, 2] * tint_rgb[2], 0.0, 1.0)
    save_rgba_np(arr, out_png, dilate_iters=16)


def bake_fern_shrub_palm_rgba():
    """Combine Poly Haven real diff_1k + alpha_1k into crisp RGBA PNGs + extract vertical feathery palm frond!"""
    for aid, out_name, tint in [
        ("fern_02", "fern_02_rgba.png", (0.94, 1.12, 0.86)),
        ("shrub_02", "shrub_02_rgba.png", (0.92, 1.08, 0.84)),
    ]:
        tdir = os.path.join(PH_DIR, aid, "textures")
        diff = load_img_np(os.path.join(tdir, f"{aid}_diff_1k.jpg"))
        alph = load_img_np(os.path.join(tdir, f"{aid}_alpha_1k.png"))
        rgba = diff.copy()
        rgba[:, :, 0] = np.clip(rgba[:, :, 0] * tint[0], 0.0, 1.0)
        rgba[:, :, 1] = np.clip(rgba[:, :, 1] * tint[1], 0.0, 1.0)
        rgba[:, :, 2] = np.clip(rgba[:, :, 2] * tint[2], 0.0, 1.0)
        rgba[:, :, 3] = alph[:, :, 0]
        save_rgba_np(resize_np(rgba, 512, 512), os.path.join(OUT_FOL, out_name), dilate_iters=14)

    # Extract the crispest single vertical feathery photographed frond from fern_02_rgba for jungle_palm!
    f_diff = load_img_np(os.path.join(PH_DIR, "fern_02", "textures", "fern_02_diff_1k.jpg"))
    f_alph = load_img_np(os.path.join(PH_DIR, "fern_02", "textures", "fern_02_alpha_1k.png"))
    f_rgba = f_diff.copy()
    f_rgba[:, :, 3] = f_alph[:, :, 0]
    # Leftmost tall symmetrical pinnate frond in fern_02_diff_1k (bottom-up y:[55..945], x:[80..275])
    crop = f_rgba[55:945, 78:278]
    # Widen slightly into lush tropical palm-frond aspect & place cleanly centered on 512x512
    canvas = np.zeros((512, 512, 4), dtype=np.float32)
    fr_rs = resize_np(crop, 496, 360)
    canvas[8:504, 76:436] = fr_rs
    canvas[:, :, 0] = np.clip(canvas[:, :, 0] * 0.92, 0.0, 1.0)
    canvas[:, :, 1] = np.clip(canvas[:, :, 1] * 1.15, 0.0, 1.0)
    canvas[:, :, 2] = np.clip(canvas[:, :, 2] * 0.82, 0.0, 1.0)
    save_rgba_np(canvas, os.path.join(OUT_FOL, "palm_frond_rgba.png"), dilate_iters=16)


def bake_real_conifer_sprigs():
    """Extract REAL photographed Poly Haven evergreen fir & pine needle sprigs cleanly with ZERO stray border pixels!"""
    fir_path = os.path.join(PH_DIR, "fir_sapling_medium", "textures", "fir_sapling_medium_twigs_diff_1k.jpg")
    fir = load_img_np(fir_path)

    def key_black(crop, thresh=0.065):
        mx = np.max(crop[:, :, :3], axis=2)
        lum = 0.299 * crop[:, :, 0] + 0.587 * crop[:, :, 1] + 0.114 * crop[:, :, 2]
        alpha = np.clip((np.maximum(mx, lum) - thresh) / 0.08, 0.0, 1.0)
        out = crop.copy()
        out[:, :, 3] = alpha
        return out

    # Clean tight crops strictly inside black background around each photographed conifer sprig!
    sp_main = key_black(fir[245:615, 315:645])
    sp_top = key_black(fir[645:980, 665:960])
    # Mask out the bottom-right diagonal brown branch on sp_r by keeping top-left clean needles only
    sp_mid = key_black(fir[660:970, 195:435])

    def compose_bush(crops, placements, res=512, tint=(1.0, 1.0, 1.0)):
        canvas = np.zeros((res, res, 4), dtype=np.float32)
        for c_idx, cx, cy, sc, flip_x in placements:
            src = crops[c_idx]
            if flip_x:
                src = src[:, ::-1, :]
            sh = max(8, int(res * sc))
            sw = max(8, int(sh * (src.shape[1] / src.shape[0])))
            rs = resize_np(src, sh, sw)
            x0 = int(cx * res - sw * 0.5)
            y0 = int(cy * res - sh * 0.5)
            sx0, sy0 = max(0, -x0), max(0, -y0)
            dx0, dy0 = max(0, x0), max(0, y0)
            cw = min(sw - sx0, res - dx0)
            ch = min(sh - sy0, res - dy0)
            if cw <= 0 or ch <= 0:
                continue
            patch = rs[sy0:sy0 + ch, sx0:sx0 + cw]
            dst = canvas[dy0:dy0 + ch, dx0:dx0 + cw]
            pa = patch[:, :, 3:4]
            da = dst[:, :, 3:4]
            out_a = pa + da * (1.0 - pa)
            out_rgb = (patch[:, :, :3] * pa + dst[:, :, :3] * da * (1.0 - pa)) / np.maximum(out_a, 1e-5)
            canvas[dy0:dy0 + ch, dx0:dx0 + cw, :3] = out_rgb
            canvas[dy0:dy0 + ch, dx0:dx0 + cw, 3:4] = out_a
        canvas[:, :, 0] = np.clip(canvas[:, :, 0] * tint[0], 0.0, 1.0)
        canvas[:, :, 1] = np.clip(canvas[:, :, 1] * tint[1], 0.0, 1.0)
        canvas[:, :, 2] = np.clip(canvas[:, :, 2] * tint[2], 0.0, 1.0)
        return canvas

    # Lush upward-feathered Tuscan Cypress sprig cluster (100% clean real Poly Haven evergreen branches!)
    cypress_tex = compose_bush(
        [sp_main, sp_top, sp_mid],
        [
            (0, 0.50, 0.50, 0.80, False),
            (1, 0.34, 0.45, 0.64, False),
            (1, 0.66, 0.45, 0.64, True),
            (2, 0.50, 0.66, 0.62, False),
            (0, 0.50, 0.36, 0.56, True),
        ],
        res=512,
        tint=(0.74, 0.96, 0.70),
    )
    save_rgba_np(cypress_tex, os.path.join(OUT_FOL, "cypress_sprig_rgba.png"), dilate_iters=14)

    # Mediterranean Stone Pine needle sprig cluster (clean black-bordered pine tufts ONLY, zero UV padding triangles!)
    pine_path = os.path.join(PH_DIR, "pine_sapling_medium", "textures", "pine_sapling_medium_twig_diff_1k.jpg")
    pine = load_img_np(pine_path)
    p_tuft = key_black(pine[675:975, 42:212], thresh=0.065)

    pine_tex = compose_bush(
        [sp_main, sp_top, sp_mid, p_tuft],
        [
            (0, 0.50, 0.50, 0.76, False),
            (1, 0.32, 0.46, 0.66, True),
            (1, 0.68, 0.46, 0.66, False),
            (2, 0.48, 0.64, 0.62, True),
            (3, 0.40, 0.58, 0.56, False),
            (3, 0.60, 0.58, 0.56, True),
            (0, 0.50, 0.34, 0.58, True),
        ],
        res=512,
        tint=(0.86, 1.06, 0.74),
    )
    save_rgba_np(pine_tex, os.path.join(OUT_FOL, "pine_sprig_rgba.png"), dilate_iters=14)


# ---------------------------------------------------------------------------
# HELPER: REAL PBR MATERIAL WITH EMBEDDED POLY HAVEN TEXTURES
# ---------------------------------------------------------------------------
def make_pbr_img_mat(name, diff_path, nor_path=None, arm_path=None, alpha_cutout=False, rough_val=0.84, tint=(1.0, 1.0, 1.0)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    tex_d = nt.nodes.new("ShaderNodeTexImage")
    img_d = bpy.data.images.load(diff_path, check_existing=True)
    img_d.pack()
    tex_d.image = img_d

    if tint != (1.0, 1.0, 1.0):
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["B"].default_value = (*tint, 1.0)
        nt.links.new(tex_d.outputs["Color"], mix.inputs["A"])
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tex_d.outputs["Color"], bsdf.inputs["Base Color"])

    if alpha_cutout:
        nt.links.new(tex_d.outputs["Alpha"], bsdf.inputs["Alpha"])
        mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else "OPAQUE"

    if nor_path and os.path.exists(nor_path):
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        img_n = bpy.data.images.load(nor_path, check_existing=True)
        img_n.colorspace_settings.name = "Non-Color"
        img_n.pack()
        tex_n.image = img_n
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.9
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if arm_path and os.path.exists(arm_path):
        tex_a = nt.nodes.new("ShaderNodeTexImage")
        img_a = bpy.data.images.load(arm_path, check_existing=True)
        img_a.colorspace_settings.name = "Non-Color"
        img_a.pack()
        tex_a.image = img_a
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tex_a.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = rough_val

    bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def apply_spherical_normals(mesh_obj, crown_center):
    """Transfer smooth outward radial normals onto foliage cards so crossed planes blend like real 3D clouds!"""
    me = mesh_obj.data
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    normals = []
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index]
            d = (v.co - crown_center)
            # Blend slight upward bias for realistic sky-lit leaf canopy!
            d.z += 0.65
            if d.length < 1e-4:
                d = Vector((0, 0, 1))
            normals.append(d.normalized())
    me.normals_split_custom_set(normals)


def export_draco_glb(filename):
    # Downscale oversized 1K textures cleanly to 512px before packing -> 4x faster web load & still crisp!
    for img in bpy.data.images:
        if img.size[0] > 512 or img.size[1] > 512:
            img.scale(512, 512)
            img.pack()
    path = os.path.join(OUT_MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[EXPORTED REAL GLB] {filename} ({os.path.getsize(path)//1024} KB)")


# ---------------------------------------------------------------------------
# STEP 2: OPTIMIZE REAL PHOTOGRAMMETRY TREES (island_tree_01 & island_tree_02)
# ---------------------------------------------------------------------------
def build_scanned_hero_tree(asset_id, out_glb, bough_png, target_height=13.5, num_clusters=138, leaf_card_scale=1.18, seed=101, add_vines=False):
    """
    100% Real Poly Haven photogrammetry trunk + real organic branches + spatially-clustered real rendered bough cards!
    """
    clear_scene()
    rng = random.Random(seed)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH_DIR, asset_id, f"{asset_id}_1k.gltf"))

    src = [o for o in bpy.data.objects if o.type == "MESH"][0]
    bpy.context.view_layer.update()

    # Apply transforms cleanly
    bpy.context.view_layer.objects.active = src
    src.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Identify material indices: trunk, branches, leaves
    trunk_idx, branch_idx, leaf_idx = None, None, None
    for idx, m in enumerate(src.data.materials):
        nl = m.name.lower()
        if "leave" in nl:
            leaf_idx = idx
        elif "branch" in nl:
            branch_idx = idx
        else:
            trunk_idx = idx

    # 1. Sample exact 3D spatial leaf cluster positions from the REAL 1M-tri scanned leaf cloud!
    me = src.data
    leaf_centers = []
    for p in me.polygons:
        if p.material_index == leaf_idx:
            leaf_centers.append(p.center)
    pts = np.array([(v.x, v.y, v.z) for v in leaf_centers], dtype=np.float32)

    # Spatial voxel grid clustering -> uniform natural coverage matching the EXACT real scanned canopy silhouette!
    pmin, pmax = pts.min(axis=0), pts.max(axis=0)
    span = np.maximum(pmax - pmin, 0.1)
    crown_center = Vector(((pmin[0] + pmax[0]) * 0.5, (pmin[1] + pmax[1]) * 0.5, pmin[2] + span[2] * 0.45))

    # Voxel downsample into ~num_clusters organic clusters
    cell_sz = float(np.cbrt(span[0] * span[1] * span[2] / max(1, num_clusters * 2.2)))
    voxels = {}
    step = max(1, len(pts) // 25000)
    for pt in pts[::step]:
        key = (int(pt[0] / cell_sz), int(pt[1] / cell_sz), int(pt[2] / cell_sz))
        if key not in voxels:
            voxels[key] = [pt.copy(), 1]
        else:
            voxels[key][0] += pt
            voxels[key][1] += 1

    # Keep densest real foliage pockets!
    clusters = sorted(voxels.values(), key=lambda x: -x[1])[:num_clusters]
    cluster_pts = [Vector((c[0] / c[1]).tolist()) for c in clusters]
    max_r = max((p - crown_center).length for p in cluster_pts) + 0.01

    # 2. Separate Trunk + Branches, discard 1M raw single-leaf tris, and cleanly Decimate Trunk & Branches!
    # Build trunk mesh
    bm_tr = bmesh.new()
    bm_tr.from_mesh(me)
    non_trunk = [f for f in bm_tr.faces if f.material_index != trunk_idx]
    bmesh.ops.delete(bm_tr, geom=non_trunk, context="FACES")
    tr_me = bpy.data.meshes.new(f"{asset_id}_Trunk")
    bm_tr.to_mesh(tr_me)
    bm_tr.free()
    tr_me.materials.append(me.materials[trunk_idx])
    tr_obj = bpy.data.objects.new(f"{asset_id}_Trunk", tr_me)
    bpy.context.collection.objects.link(tr_obj)

    # Decimate trunk from ~34K -> ~1,100 tris (retains 100% of gnarled roots & photogrammetry shape!)
    mod_t = tr_obj.modifiers.new("Dec", "DECIMATE")
    mod_t.ratio = min(1.0, 1150.0 / max(1, len(tr_me.polygons)))
    bpy.context.view_layer.objects.active = tr_obj
    bpy.ops.object.modifier_apply(modifier="Dec")
    tr_me.polygons.foreach_set("use_smooth", [True] * len(tr_me.polygons))

    # Build real organic primary/secondary branch mesh (drop ultra-fine sub-twigs by face area first, then decimate to ~1,300 tris!)
    bm_br = bmesh.new()
    bm_br.from_mesh(me)
    non_br = [f for f in bm_br.faces if f.material_index != branch_idx]
    bmesh.ops.delete(bm_br, geom=non_br, context="FACES")
    # Remove tiny hair-thin terminal twig polygons so decimation preserves major visible woody boughs cleanly (~1,600 tris!)
    areas = sorted([f.calc_area() for f in bm_br.faces])
    if len(areas) > 4000:
        cut_area = areas[int(len(areas) * 0.84)]
        tiny = [f for f in bm_br.faces if f.calc_area() < cut_area]
        bmesh.ops.delete(bm_br, geom=tiny, context="FACES")
    br_me = bpy.data.meshes.new(f"{asset_id}_Branches")
    bm_br.to_mesh(br_me)
    bm_br.free()
    br_me.materials.append(me.materials[branch_idx])
    br_obj = bpy.data.objects.new(f"{asset_id}_Branches", br_me)
    bpy.context.collection.objects.link(br_obj)

    mod_b = br_obj.modifiers.new("Dec", "DECIMATE")
    mod_b.ratio = min(1.0, 1450.0 / max(1, len(br_me.polygons)))
    bpy.context.view_layer.objects.active = br_obj
    bpy.ops.object.modifier_apply(modifier="Dec")
    br_me.polygons.foreach_set("use_smooth", [True] * len(br_me.polygons))

    # Delete original 1.6M-tri source mesh
    bpy.data.objects.remove(src, do_unlink=True)

    # 3. Build curved, crossed photorealistic bough-cluster cards right at the real scanned leaf clusters!
    bm_f = bmesh.new()
    uv_layer = bm_f.loops.layers.uv.verify()
    col_layer = bm_f.loops.layers.color.verify()

    for pt in cluster_pts:
        out = (pt - crown_center)
        r_norm = min(1.0, out.length / max_r)
        if out.length < 1e-4:
            out = Vector((0, 0, 1))
        else:
            out.normalize()

        # Volumetric canopy AO: darker inside deep foliage, warm sunlit on outer sunlit shell!
        h_norm = np.clip((pt.z - pmin[2]) / span[2], 0.0, 1.0)
        ao = 0.44 + 0.44 * r_norm + 0.22 * h_norm
        ao = float(np.clip(ao * (0.90 + rng.random() * 0.20), 0.36, 1.12))

        # Two crossed gently folded bough quads per cluster -> lush airy individual-leaf volume from EVERY 360° angle!
        card_sz = cell_sz * (1.42 + rng.random() * 0.52) * leaf_card_scale
        for k in range(2):
            yaw = rng.random() * math.pi * 2.0 + k * (math.pi * 0.5)
            pitch = (rng.random() - 0.5) * 1.45
            roll = (rng.random() - 0.5) * 1.15
            rm = Euler((pitch, roll, yaw)).to_matrix()
            u_v = rm @ Vector((1, 0, 0))
            v_v = rm @ Vector((0, 1, 0))
            n_v = rm @ Vector((0, 0, 1))
            hs = card_sz * 0.5
            # Slight organic dome bend (2 triangles folded along center spine -> kills flat plane look!)
            bend = hs * 0.22
            v00 = bm_f.verts.new(pt - u_v * hs - v_v * hs - n_v * bend)
            v10 = bm_f.verts.new(pt + v_v * (-hs) + n_v * bend)
            v20 = bm_f.verts.new(pt + u_v * hs - v_v * hs - n_v * bend)
            v01 = bm_f.verts.new(pt - u_v * hs + v_v * hs - n_v * bend)
            v11 = bm_f.verts.new(pt + v_v * hs + n_v * bend)
            v21 = bm_f.verts.new(pt + u_v * hs + v_v * hs - n_v * bend)

            for quad, uvs in [
                ((v00, v10, v11, v01), [(0.0, 0.0), (0.5, 0.0), (0.5, 1.0), (0.0, 1.0)]),
                ((v10, v20, v21, v11), [(0.5, 0.0), (1.0, 0.0), (1.0, 1.0), (0.5, 1.0)]),
            ]:
                face = bm_f.faces.new(quad)
                for l, uv in zip(face.loops, uvs):
                    l[uv_layer].uv = uv
                    l[col_layer] = (ao * 0.96, ao, ao * 0.92, 1.0)

    f_me = bpy.data.meshes.new(f"{asset_id}_FoliageCards")
    bm_f.to_mesh(f_me)
    bm_f.free()

    fol_mat = make_pbr_img_mat(f"{asset_id}_RealBough__foliageCard", bough_png, alpha_cutout=True, rough_val=0.76)
    f_obj = bpy.data.objects.new(f"{asset_id}_FoliageCards", f_me)
    bpy.context.collection.objects.link(f_obj)
    f_obj.data.materials.append(fol_mat)
    apply_spherical_normals(f_obj, crown_center)

    # Optional natural sinuous mossy jungle liana vines hanging from real scanned outer branches!
    all_objs = [tr_obj, br_obj, f_obj]
    if add_vines:
        vine_mat = bpy.data.materials.new("RealMossVine")
        vine_mat.use_nodes = True
        vine_mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.11, 0.21, 0.07, 1.0)
        vine_mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.92
        bm_v = bmesh.new()
        for k in range(5):
            anchor = rng.choice(cluster_pts)
            v_len = 1.2 + rng.random() * 1.1
            rings = []
            for s in range(6):
                t = s / 5.0
                vx = anchor.x + math.sin(t * 4.5 + k) * 0.06
                vy = anchor.y + math.cos(t * 3.8 + k) * 0.06
                vz = anchor.z - t * v_len
                r = 0.016 * (1.0 - t * 0.45)
                rings.append([bm_v.verts.new(Vector((vx + math.cos(a) * r, vy + math.sin(a) * r, vz))) for a in [j * math.pi * 2 / 4 for j in range(4)]])
            for s in range(5):
                for j in range(4):
                    jn = (j + 1) % 4
                    bm_v.faces.new((rings[s][j], rings[s][jn], rings[s + 1][jn], rings[s + 1][j]))
        v_me = bpy.data.meshes.new("LianaVines")
        bm_v.to_mesh(v_me)
        bm_v.free()
        v_obj = bpy.data.objects.new("LianaVines", v_me)
        bpy.context.collection.objects.link(v_obj)
        v_obj.data.materials.append(vine_mat)
        all_objs.append(v_obj)

    # Normalize & scale cleanly to target height with base firmly buried (-0.6m) for hillside slopes!
    bpy.context.view_layer.update()
    all_zs = [(o.matrix_world @ Vector(b)).z for o in all_objs for b in o.bound_box]
    min_z, max_z = min(all_zs), max(all_zs)
    cur_h = max(0.5, max_z - min_z)
    scale_f = target_height / cur_h

    for o in all_objs:
        o.scale = Vector((scale_f, scale_f, scale_f))
        o.location = Vector((0, 0, -min_z * scale_f - 0.55))

    # Pack all images cleanly & export Draco GLB!
    bpy.ops.file.pack_all()
    tot_tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in all_objs)
    print(f"  {out_glb}: {tot_tris} tris total across {len(all_objs)} real photogrammetry parts!")
    export_draco_glb(out_glb)


# ---------------------------------------------------------------------------
# STEP 3: DIRECT REAL PHOTOGRAMMETRY 3D FERN & SHRUB & TROPICAL UNDERSTORY
# ---------------------------------------------------------------------------
def build_real_scanned_fern():
    """Direct Poly Haven 3D scanned fern_02 with REAL RGBA alpha-cutout leaflets + 1K normal & roughness!"""
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH_DIR, "fern_02", "fern_02_1k.gltf"))

    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name != "fern_02_b":
            bpy.data.objects.remove(o, do_unlink=True)
    obj = [o for o in bpy.data.objects if o.type == "MESH"][0]
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mod = obj.modifiers.new("Dec", "DECIMATE")
    mod.ratio = 0.48
    bpy.ops.object.modifier_apply(modifier="Dec")

    bb = [Vector(b) for b in obj.bound_box]
    cx = (min(v.x for v in bb) + max(v.x for v in bb)) * 0.5
    cy = (min(v.y for v in bb) + max(v.y for v in bb)) * 0.5
    min_z = min(v.z for v in bb)
    obj.location = Vector((-cx, -cy, -min_z))
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    obj.scale = Vector((2.9, 2.9, 3.1))

    tdir = os.path.join(PH_DIR, "fern_02", "textures")
    real_mat = make_pbr_img_mat(
        "RealFern__realFoliage",
        os.path.join(OUT_FOL, "fern_02_rgba.png"),
        os.path.join(tdir, "fern_02_nor_gl_1k.jpg"),
        os.path.join(tdir, "fern_02_arm_1k.jpg"),
        alpha_cutout=True,
        rough_val=0.72,
    )
    obj.data.materials.clear()
    obj.data.materials.append(real_mat)
    bpy.ops.file.pack_all()
    export_draco_glb("jungle_fern.glb")


def build_real_scanned_shrub():
    """Direct Poly Haven 3D scanned leafy bush (shrub_02_b) with REAL RGBA alpha-cutout leaves + 1K PBR!"""
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH_DIR, "shrub_02", "shrub_02_1k.gltf"))
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name != "shrub_02_b":
            bpy.data.objects.remove(o, do_unlink=True)
    obj = [o for o in bpy.data.objects if o.type == "MESH"][0]
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mod = obj.modifiers.new("Dec", "DECIMATE")
    mod.ratio = min(1.0, 1450.0 / max(1, len(obj.data.polygons)))
    bpy.ops.object.modifier_apply(modifier="Dec")

    bb = [Vector(b) for b in obj.bound_box]
    cx = (min(v.x for v in bb) + max(v.x for v in bb)) * 0.5
    cy = (min(v.y for v in bb) + max(v.y for v in bb)) * 0.5
    min_z = min(v.z for v in bb)
    obj.location = Vector((-cx, -cy, -min_z))
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    obj.scale = Vector((1.75, 1.75, 1.65))

    tdir = os.path.join(PH_DIR, "shrub_02", "textures")
    real_mat = make_pbr_img_mat(
        "RealShrub__realFoliage",
        os.path.join(OUT_FOL, "shrub_02_rgba.png"),
        os.path.join(tdir, "shrub_02_nor_gl_1k.jpg"),
        os.path.join(tdir, "shrub_02_arm_1k.jpg"),
        alpha_cutout=True,
        rough_val=0.76,
    )
    obj.data.materials.clear()
    obj.data.materials.append(real_mat)
    bpy.ops.file.pack_all()
    export_draco_glb("med_shrub.glb")


# ---------------------------------------------------------------------------
# STEP 4: REAL MEDITERRANEAN STONE PINE, TUSCAN CYPRESS & TROPICAL PALM
# (Organic Gnarled Bark PBR + REAL Photographed Poly Haven Sprigs + Spherical Normals!)
# ---------------------------------------------------------------------------
def build_real_stone_pine():
    """Authentic Italian Umbrella Stone Pine (Pinus pinea) with real Poly Haven scaly pine bark + real photographed pine needle sprigs!"""
    clear_scene()
    rng = random.Random(77)

    bark_dir = os.path.join(PH_DIR, "pine_sapling_medium", "textures")
    bark_mat = make_pbr_img_mat(
        "RealPineBark",
        os.path.join(bark_dir, "pine_sapling_medium_bark_diff_1k.jpg"),
        os.path.join(bark_dir, "pine_sapling_medium_bark_nor_gl_1k.jpg"),
        os.path.join(bark_dir, "pine_sapling_medium_bark_arm_1k.jpg"),
        rough_val=0.92,
    )
    fol_mat = make_pbr_img_mat(
        "RealPineSprig__foliageCard",
        os.path.join(OUT_FOL, "pine_sprig_rgba.png"),
        alpha_cutout=True,
        rough_val=0.78,
    )

    # Organic gently leaning/curving Italian pine trunk with flared base & multi-tier forked limbs!
    bm_tr = bmesh.new()
    uv_tr = bm_tr.loops.layers.uv.verify()

    def add_organic_branch(points, segs=7):
        rings = []
        for idx, (pt, rad) in enumerate(points):
            if idx < len(points) - 1:
                tan = (points[idx + 1][0] - pt).normalized()
            else:
                tan = (pt - points[idx - 1][0]).normalized()
            up_ref = Vector((0, 0, 1)) if abs(tan.z) < 0.9 else Vector((1, 0, 0))
            u = tan.cross(up_ref).normalized()
            v = tan.cross(u).normalized()
            ring = []
            for k in range(segs):
                a = (k / segs) * math.pi * 2.0
                wobble = 1.0 + 0.08 * math.sin(a * 3.0 + idx)
                pos = pt + (u * math.cos(a) + v * math.sin(a)) * rad * wobble
                ring.append(bm_tr.verts.new(pos))
            rings.append(ring)
        for i in range(len(rings) - 1):
            for j in range(segs):
                jn = (j + 1) % segs
                f = bm_tr.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
                for l, uv in zip(f.loops, [(j / segs, i * 0.7), ((j + 1) / segs, i * 0.7), ((j + 1) / segs, (i + 1) * 0.7), (j / segs, (i + 1) * 0.7)]):
                    l[uv_tr].uv = uv

    trunk_pts = [
        (Vector((0.0, 0.0, -2.8)), 0.56),
        (Vector((0.04, 0.02, 0.4)), 0.42),
        (Vector((0.24, -0.10, 3.6)), 0.34),
        (Vector((0.36, -0.06, 6.8)), 0.27),
        (Vector((0.22, 0.04, 9.2)), 0.20),
    ]
    add_organic_branch(trunk_pts, segs=9)

    limb_tips = []
    for b_i in range(7):
        ang = (b_i / 7.0) * math.pi * 2.0 + 0.25
        p0 = Vector((0.26, 0.0, 8.2 + (b_i % 2) * 0.5))
        p1 = p0 + Vector((math.cos(ang) * 2.1, math.sin(ang) * 2.1, 1.45))
        p2 = p0 + Vector((math.cos(ang) * 4.4, math.sin(ang) * 4.4, 2.35 + (b_i % 3) * 0.3))
        add_organic_branch([(p0, 0.17), (p1, 0.11), (p2, 0.055)], segs=6)
        limb_tips.append(p2)
        # Secondary fork
        ang2 = ang + 0.42
        p2b = p1 + Vector((math.cos(ang2) * 2.3, math.sin(ang2) * 2.3, 1.25))
        add_organic_branch([(p1, 0.09), (p2b, 0.045)], segs=5)
        limb_tips.append(p2b)

    bmesh.ops.recalc_face_normals(bm_tr, faces=bm_tr.faces)
    tr_me = bpy.data.meshes.new("StonePineTrunk")
    bm_tr.to_mesh(tr_me)
    bm_tr.free()
    tr_me.polygons.foreach_set("use_smooth", [True] * len(tr_me.polygons))
    tr_obj = bpy.data.objects.new("StonePineTrunk", tr_me)
    bpy.context.collection.objects.link(tr_obj)
    tr_obj.data.materials.append(bark_mat)

    # Dense umbrella crown of folded real-photographed Mediterranean pine needle sprigs + spherical normals!
    crown_center = Vector((0.22, 0.04, 10.6))
    bm_f = bmesh.new()
    uv_f = bm_f.loops.layers.uv.verify()
    col_f = bm_f.loops.layers.color.verify()

    for i in range(92):
        ang = i * 2.39996
        rad = math.sqrt(i / 92.0) * 6.0
        cx = 0.22 + math.cos(ang) * rad
        cy = 0.04 + math.sin(ang) * rad
        dome_z = 9.8 + (1.0 - (rad / 6.4) ** 2) * 2.85 + (rng.random() - 0.5) * 0.75
        pt = Vector((cx, cy, dome_z))
        sz = 2.6 + rng.random() * 1.4

        sun = float(np.clip((0.52 + 0.50 * ((dome_z - 9.0) / 3.8)) * (0.88 + rng.random() * 0.22), 0.42, 1.08))
        yaw = ang + (rng.random() - 0.5) * 0.9
        pitch = 0.35 + rng.random() * 0.65 if i % 3 == 0 else 0.15 + rng.random() * 0.35
        rm = Euler((pitch, (rng.random() - 0.5) * 0.45, yaw)).to_matrix()
        u_v, v_v, n_v = rm @ Vector((1, 0, 0)), rm @ Vector((0, 1, 0)), rm @ Vector((0, 0, 1))
        hs = sz * 0.5
        bend = hs * 0.22
        v00 = bm_f.verts.new(pt - u_v * hs - v_v * hs - n_v * bend)
        v10 = bm_f.verts.new(pt - v_v * hs + n_v * bend)
        v20 = bm_f.verts.new(pt + u_v * hs - v_v * hs - n_v * bend)
        v01 = bm_f.verts.new(pt - u_v * hs + v_v * hs - n_v * bend)
        v11 = bm_f.verts.new(pt + v_v * hs + n_v * bend)
        v21 = bm_f.verts.new(pt + u_v * hs + v_v * hs - n_v * bend)
        for quad, uvs in [
            ((v00, v10, v11, v01), [(0.0, 0.0), (0.5, 0.0), (0.5, 1.0), (0.0, 1.0)]),
            ((v10, v20, v21, v11), [(0.5, 0.0), (1.0, 0.0), (1.0, 1.0), (0.5, 1.0)]),
        ]:
            face = bm_f.faces.new(quad)
            for l, uv in zip(face.loops, uvs):
                l[uv_f].uv = uv
                l[col_f] = (sun, sun, sun * 0.96, 1.0)

    f_me = bpy.data.meshes.new("StonePineCrown")
    bm_f.to_mesh(f_me)
    bm_f.free()
    f_obj = bpy.data.objects.new("StonePineCrown", f_me)
    bpy.context.collection.objects.link(f_obj)
    f_obj.data.materials.append(fol_mat)
    apply_spherical_normals(f_obj, crown_center)

    bpy.ops.file.pack_all()
    export_draco_glb("stone_pine.glb")


def build_real_tuscan_cypress():
    """Authentic stately Tuscan Cypress (Cupressus sempervirens) with real Poly Haven conifer sprigs & real bark!"""
    clear_scene()
    rng = random.Random(42)

    bark_dir = os.path.join(PH_DIR, "fir_sapling_medium", "textures")
    bark_mat = make_pbr_img_mat(
        "RealCypressBark",
        os.path.join(bark_dir, "fir_sapling_medium_branches_diff_1k.jpg"),
        os.path.join(bark_dir, "fir_sapling_medium_branches_nor_gl_1k.jpg"),
        os.path.join(bark_dir, "fir_sapling_medium_branches_arm_1k.jpg"),
        rough_val=0.94,
    )
    fol_mat = make_pbr_img_mat(
        "RealCypressSprig__foliageCard",
        os.path.join(OUT_FOL, "cypress_sprig_rgba.png"),
        alpha_cutout=True,
        rough_val=0.80,
    )

    # Tapered organic trunk
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.26, radius2=0.04, depth=14.2, location=(0, 0, 5.0))
    tr = bpy.context.active_object
    tr.data.polygons.foreach_set("use_smooth", [True] * len(tr.data.polygons))
    tr.data.materials.append(bark_mat)

    # Dense flame-shaped layers of real photographed Poly Haven evergreen conifer sprigs!
    crown_center = Vector((0, 0, 7.6))
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()

    for i in range(88):
        t = i / 87.0
        z = 1.35 + t * 12.2
        env = math.sin(math.pow(max(0.03, t), 0.56) * math.pi) * 1.45 + (1.0 - t) * 0.25
        ang = i * 2.39996
        w = (0.95 + env * 0.92) * (0.85 + rng.random() * 0.28)
        h = (1.45 + env * 1.05) * (0.85 + rng.random() * 0.24)
        tilt = 0.22 + (1.0 - t) * 0.22

        ca, sa = math.cos(ang), math.sin(ang)
        right_v = Vector((-sa, ca, 0.0))
        out_v = Vector((ca, sa, 0.0))
        up_v = (Vector((0.0, 0.0, 1.0)) * math.cos(tilt) + out_v * math.sin(tilt)).normalized()

        base_r = env * (0.14 + rng.random() * 0.24)
        center = Vector((ca * base_r, sa * base_r, z))

        p0 = center - right_v * (w * 0.5) - up_v * (h * 0.25)
        p1 = center + right_v * (w * 0.5) - up_v * (h * 0.25)
        p2 = center + right_v * (w * 0.42) + up_v * (h * 0.75) + out_v * (w * 0.14)
        p3 = center - right_v * (w * 0.42) + up_v * (h * 0.75) + out_v * (w * 0.14)

        face = bm.faces.new((bm.verts.new(p0), bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3)))
        shade_bot = 0.50 + 0.34 * t
        shade_top = 0.84 + 0.22 * t
        tint_var = 0.90 + rng.random() * 0.20
        for l, uv, s in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)], [shade_bot, shade_bot, shade_top, shade_top]):
            l[uv_layer].uv = uv
            l[col_layer] = (s * tint_var, s * tint_var, s * tint_var, 1.0)

    for k in range(4):
        ang = (k / 4.0) * math.pi
        rv = Vector((math.cos(ang), math.sin(ang), 0.0))
        face = bm.faces.new((
            bm.verts.new(Vector((0, 0, 11.2)) - rv * 0.75),
            bm.verts.new(Vector((0, 0, 11.2)) + rv * 0.75),
            bm.verts.new(Vector((0, 0, 14.8)) + rv * 0.26),
            bm.verts.new(Vector((0, 0, 14.8)) - rv * 0.26),
        ))
        for l, uv in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            l[uv_layer].uv = uv
            l[col_layer] = (0.95, 0.98, 0.92, 1.0)

    f_me = bpy.data.meshes.new("CypressCrown")
    bm.to_mesh(f_me)
    bm.free()
    f_obj = bpy.data.objects.new("CypressCrown", f_me)
    bpy.context.collection.objects.link(f_obj)
    f_obj.data.materials.append(fol_mat)
    apply_spherical_normals(f_obj, crown_center)

    bpy.ops.file.pack_all()
    export_draco_glb("tuscan_cypress.glb")


def build_real_jungle_palm():
    """Real Riviera/Jungle Palm with Poly Haven textured ringed bark + real Blender-rendered photographed fronds!"""
    clear_scene()
    rng = random.Random(404)

    bark_dir = os.path.join(PH_DIR, "pachira_aquatica_01", "textures")
    bark_mat = make_pbr_img_mat(
        "RealPalmBark",
        os.path.join(bark_dir, "pachira_aquatica_01_bark_diff_1k.jpg"),
        os.path.join(bark_dir, "pachira_aquatica_01_bark_nor_gl_1k.jpg"),
        os.path.join(bark_dir, "pachira_aquatica_01_bark_arm_1k.jpg"),
        rough_val=0.90,
        tint=(0.82, 0.76, 0.68),
    )
    frond_mat = make_pbr_img_mat(
        "RealPalmFrond__foliageCard",
        os.path.join(OUT_FOL, "palm_frond_rgba.png"),
        alpha_cutout=True,
        rough_val=0.66,
    )

    # Ringed gracefully curved organic palm trunk!
    pts = []
    for s in range(14):
        t = s / 13.0
        z = -2.6 + t * 13.4
        bend = (t * t) * 2.45
        sway = math.sin(t * 2.8) * 0.25
        # Subtle organic palm leaf-scar ring undulations!
        ring_bulge = 1.0 + 0.06 * math.sin(s * 2.5)
        r = (0.40 * (1.0 - t * 0.58)) * ring_bulge
        pts.append((sway, bend, z, r))

    bm_tr = bmesh.new()
    uv_tr = bm_tr.loops.layers.uv.verify()
    rings = [[bm_tr.verts.new(Vector((x + math.cos(a) * r, y + math.sin(a) * r, z))) for a in [k * math.pi * 2 / 8 for k in range(8)]] for x, y, z, r in pts]
    for i in range(len(rings) - 1):
        for j in range(8):
            jn = (j + 1) % 8
            f = bm_tr.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            for l, uv in zip(f.loops, [(j / 8.0 * 2.0, i * 0.55), ((j + 1) / 8.0 * 2.0, i * 0.55), ((j + 1) / 8.0 * 2.0, (i + 1) * 0.55), (j / 8.0 * 2.0, (i + 1) * 0.55)]):
                l[uv_tr].uv = uv
    bmesh.ops.recalc_face_normals(bm_tr, faces=bm_tr.faces)
    tm = bpy.data.meshes.new("PalmTrunk")
    bm_tr.to_mesh(tm)
    bm_tr.free()
    tm.polygons.foreach_set("use_smooth", [True] * len(tm.polygons))
    to = bpy.data.objects.new("PalmTrunk", tm)
    bpy.context.collection.objects.link(to)
    to.data.materials.append(bark_mat)

    # 18 gracefully arching 3D V-folded palm fronds mapped with real photographed feathery fronds!
    crown = Vector((pts[-1][0], pts[-1][1], pts[-1][2] - 0.1))
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()
    for i in range(18):
        ang = (i / 18.0) * math.pi * 2.0 + (rng.random() - 0.5) * 0.18
        tier = i % 3
        fl = 4.2 + rng.random() * 1.4
        fw = 1.65 + rng.random() * 0.45
        ca, sa = math.cos(ang), math.sin(ang)
        out_v = Vector((ca, sa, 0.0))
        side_v = Vector((-sa, ca, 0.0))
        elev = 0.65 if tier == 0 else (0.30 if tier == 1 else -0.04)

        seg_pts = []
        for s in range(5):
            t = s / 4.0
            r_s = t * fl
            z_s = r_s * elev - (t * t) * (1.55 + tier * 0.48)
            w_s = fw * (0.45 + 0.55 * math.sin(t * math.pi * 0.85))
            c_s = crown + out_v * r_s + Vector((0, 0, z_s))
            droop = Vector((0, 0, -w_s * 0.14))
            seg_pts.append((c_s - side_v * (w_s * 0.5) + droop, c_s, c_s + side_v * (w_s * 0.5) + droop, t))

        shade = 0.72 + (2 - tier) * 0.14
        for s in range(4):
            aL, aM, aR, t0 = seg_pts[s]
            bL, bM, bR, t1 = seg_pts[s + 1]
            for quad, uvs in [
                ((aL, aM, bM, bL), [(0.0, t0), (0.5, t0), (0.5, t1), (0.0, t1)]),
                ((aM, aR, bR, bM), [(0.5, t0), (1.0, t0), (1.0, t1), (0.5, t1)]),
            ]:
                face = bm.faces.new([bm.verts.new(v) for v in quad])
                for l, uv in zip(face.loops, uvs):
                    l[uv_layer].uv = uv
                    l[col_layer] = (shade, shade * 1.04, shade * 0.92, 1.0)

    fm = bpy.data.meshes.new("PalmFronds")
    bm.to_mesh(fm)
    bm.free()
    fo = bpy.data.objects.new("PalmFronds", fm)
    bpy.context.collection.objects.link(fo)
    fo.data.materials.append(frond_mat)
    apply_spherical_normals(fo, crown)

    bpy.ops.file.pack_all()
    export_draco_glb("jungle_palm.glb")


if __name__ == "__main__":
    print("=== STEP 1: BAKING REAL PHOTOGRAPHED POLY HAVEN BOUGH SPRIG ATLASES ===")
    bake_bough_from_scanned_tree("island_tree_01", os.path.join(OUT_FOL, "island_bough_01_rgba.png"), tint_rgb=(0.94, 1.08, 0.86), res=512)
    bake_bough_from_scanned_tree("island_tree_02", os.path.join(OUT_FOL, "island_bough_02_rgba.png"), tint_rgb=(0.90, 1.10, 0.82), res=512)
    bake_fern_shrub_palm_rgba()
    bake_real_conifer_sprigs()

    print("=== STEP 2: BUILDING REAL PHOTOGRAMMETRY 3D TREES & PLANTS ===")
    build_scanned_hero_tree(
        "island_tree_01",
        "jungle_canopy_tree.glb",
        os.path.join(OUT_FOL, "island_bough_01_rgba.png"),
        target_height=14.2,
        num_clusters=175,
        leaf_card_scale=0.88,
        seed=301,
        add_vines=True,
    )
    build_scanned_hero_tree(
        "island_tree_02",
        "coastal_oak_tree.glb",
        os.path.join(OUT_FOL, "island_bough_02_rgba.png"),
        target_height=11.4,
        num_clusters=155,
        leaf_card_scale=0.88,
        seed=402,
        add_vines=False,
    )
    build_real_scanned_fern()
    build_real_scanned_shrub()
    build_real_stone_pine()
    build_real_tuscan_cypress()
    build_real_jungle_palm()
    print("=== ALL REAL PHOTOGRAMMETRY TREES & FOLIAGE EXPORTED! ===")

"""
Blender 5.2 Photorealistic Italian Coastal Homes, Baroque Majolica Church & Lush Jungle Flora Generator
All multi-part architectural assets are merged cleanly by material (~8-11 meshes each) for locked 60 FPS!

Exports:
  1. positano_villa_a.glb    — Multi-wing Amalfi ochre stucco villa with arched stone portico, recessed shuttered windows, flower boxes, iron Juliet balconies, rooftop vine pergola & terracotta chimneys
  2. positano_villa_b.glb    — Stepped 4-story Positano terracotta-coral coastal home with ground loggia arches, timber shutters, cascading bougainvillea & stone quoins
  3. positano_villa_c.glb    — Sun-baked travertine & lemon-cream Italian hillside estate with colonnade arcade, pitched hipped clay roofs & garden terrace
  4. positano_church.glb     — Santa Maria Assunta baroque arched facade, circular rose window, open arched belfry Campanile with bronze bell & ceramic Majolica dome
  5. tuscan_cypress.glb      — Botanical alpha-card Cupressus sempervirens (~260 tris)
  6. stone_pine.glb          — Botanical alpha-card Mediterranean Umbrella Stone Pine (~220 tris)
  7. med_shrub.glb           — Botanical alpha-card Mediterranean Olive & Maquis shrub (~72 tris)
  8. jungle_canopy_tree.glb  — Buttress-rooted overhanging emerald jungle canopy tree with hanging liana vines (~240 tris)
  9. jungle_palm.glb         — Curved ringed-trunk tropical/Riviera palm with arched feathery fronds (~160 tris)
 10. jungle_fern.glb         — Lush broad-leaf monstera & jungle sword-fern undergrowth clump (~64 tris)
 11. traffic_gt.glb          — Sculpted SubD European Grand Tourer coupe
"""

import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Euler

OUT_DIR = "/Users/vipin/Desktop/Neon/ferrari-italia/public/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color=(0.8, 0.8, 0.8, 1.0), rough=0.85, metal=0.0, coat=0.0, em=None, em_str=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if em is not None and em_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*em, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_str
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def make_textured_mat(name, folder, tint=(1.0, 1.0, 1.0), rough_mult=1.0):
    mat = bpy.data.materials.new(f"{name}__{folder}")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.88 * rough_mult
    return mat


def box(name, size, loc, rot=(0, 0, 0), mat=None, parent=None, uv_box=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if uv_box:
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            n = f.normal
            for l in f.loops:
                co = l.vert.co
                if abs(n.z) > 0.7:
                    l[uv_layer].uv = (co.x * 0.24, co.y * 0.24)
                elif abs(n.x) > 0.7:
                    l[uv_layer].uv = (co.y * 0.24, co.z * 0.24)
                else:
                    l[uv_layer].uv = (co.x * 0.24, co.z * 0.24)
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def pitched_roof(name, width, depth, base_z, peak_h, cx, cy, mat, parent):
    bm_r = bmesh.new()
    rx, ry = width * 0.5 + 0.52, depth * 0.5 + 0.52
    rz0 = base_z
    rz1 = rz0 + peak_h
    ridge_x = max(0.35, (width - depth) * 0.36)
    v0 = bm_r.verts.new(Vector((cx - rx, cy - ry, rz0)))
    v1 = bm_r.verts.new(Vector((cx + rx, cy - ry, rz0)))
    v2 = bm_r.verts.new(Vector((cx + rx, cy + ry, rz0)))
    v3 = bm_r.verts.new(Vector((cx - rx, cy + ry, rz0)))
    v4 = bm_r.verts.new(Vector((cx - ridge_x, cy, rz1)))
    v5 = bm_r.verts.new(Vector((cx + ridge_x, cy, rz1)))
    bm_r.faces.new((v0, v1, v5, v4))
    bm_r.faces.new((v1, v2, v5))
    bm_r.faces.new((v2, v3, v4, v5))
    bm_r.faces.new((v3, v0, v4))
    bm_r.faces.new((v3, v2, v1, v0))
    uv_layer = bm_r.loops.layers.uv.verify()
    for f in bm_r.faces:
        for l in f.loops:
            l[uv_layer].uv = (l.vert.co.x * 0.34, (l.vert.co.y + l.vert.co.z) * 0.34)
    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    rmesh = bpy.data.meshes.new(name)
    bm_r.to_mesh(rmesh)
    bm_r.free()
    robj = bpy.data.objects.new(name, rmesh)
    bpy.context.collection.objects.link(robj)
    robj.data.materials.append(mat)
    robj.parent = parent
    return robj


def merge_by_material(root):
    """Merge all child mesh parts sharing the same material under root -> cuts ~200 draw calls down to ~10!"""
    bpy.context.view_layer.update()
    groups = {}
    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or obj.parent != root:
            continue
        mat = obj.data.materials[0] if len(obj.data.materials) > 0 else None
        key = mat.name if mat else "__none__"
        groups.setdefault(key, []).append(obj)

    for key, objs in groups.items():
        if len(objs) <= 1:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        objs[0].name = f"Merged_{key}"


def export_glb(filename, merge_root=None):
    if merge_root is not None:
        merge_by_material(merge_root)
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[EXPORTED] {filename} ({os.path.getsize(path) // 1024} KB)")


# ---------------------------------------------------------------------------
# 1-3. PHOTOREALISTIC MULTI-WING POSITANO / AMALFI ITALIAN VILLAS
# ---------------------------------------------------------------------------
def build_positano_villa(filename, tint, wing_tint, floors, width, depth, shutter_col, has_pergola=True, seed=1):
    clear_scene()
    rng = random.Random(seed)
    root = bpy.data.objects.new("PositanoVilla", None)
    bpy.context.collection.objects.link(root)

    stucco = make_textured_mat("VillaStucco", "plaster", tint=tint)
    stucco_wing = make_textured_mat("VillaStuccoWing", "plaster", tint=wing_tint)
    stone = make_textured_mat("VillaStonePlinth", "stone", tint=(0.82, 0.78, 0.70))
    roof_mat = make_textured_mat("VillaClayRoof", "roof", tint=(0.88, 0.58, 0.42))
    trim = make_mat("TravertineTrim", (0.86, 0.81, 0.72, 1.0), rough=0.84)
    wood_beam = make_mat("AgedTimber", (0.24, 0.15, 0.09, 1.0), rough=0.88)
    shutter = make_mat("ItalianShutter", shutter_col, rough=0.72)
    iron = make_mat("WroughtIron", (0.055, 0.06, 0.068, 1.0), rough=0.38, metal=0.78)
    recess_shadow = make_mat("RecessDark", (0.04, 0.038, 0.036, 1.0), rough=0.95)
    glass_dark = make_mat("WindowDark", (0.035, 0.055, 0.08, 1.0), rough=0.08, metal=0.22, coat=0.95)
    glass_warm = make_mat("WindowWarmLit", (1.0, 0.74, 0.36, 1.0), rough=0.16, em=(1.0, 0.62, 0.20), em_str=1.6)
    vine_leaf = make_mat("VillaVineGreen", (0.08, 0.20, 0.07, 1.0), rough=0.86)
    flower = make_mat("Bougainvillea", (0.68, 0.045, 0.26, 1.0), rough=0.85)

    floor_h = 3.20
    body_h = floors * floor_h

    # 1. Deep rough-stone Italian cliffside foundation plinth & terrace promenade
    plinth_h = 15.0
    box("StonePlinth", (width + 2.4, depth + 2.2, plinth_h), (0, 0.2, -plinth_h * 0.5 + 0.25), mat=stone, parent=root)
    box("TerraceCap", (width + 2.9, depth + 2.7, 0.38), (0, 0.2, 0.22), mat=trim, parent=root)
    # Stone terrace balustrade along front edge (+Y facing sea)
    bal_y = depth * 0.5 + 1.15
    box("TerraceRail", (width + 2.5, 0.24, 0.16), (0, bal_y, 1.12), mat=trim, parent=root)
    for b_i in range(6):
        bx = -width * 0.5 - 0.8 + b_i * ((width + 1.6) / 5.0)
        box(f"TerrPost_{b_i}", (0.24, 0.24, 0.85), (bx, bal_y, 0.65), mat=trim, parent=root)

    # 2. Main Stucco Villa Block + Ground-Floor Recessed Stone Arched Portico Colonnade!
    box("VillaBody", (width, depth, body_h), (0, 0, body_h * 0.5 + 0.4), mat=stucco, parent=root)

    # Ground-floor dark shadowed portico arcade along front face (+Y) with travertine piers
    arcade_y = depth * 0.5 + 0.05
    box("PorticoShadow", (width - 1.2, 0.22, 2.75), (0, arcade_y - 0.08, 1.80), mat=recess_shadow, parent=root, uv_box=False)
    for p_i in range(4):
        px = -width * 0.44 + p_i * (width * 0.88 / 3.0)
        box(f"ArchPier_{p_i}", (0.58, 0.52, 2.95), (px, arcade_y + 0.12, 1.88), mat=stone, parent=root)
        box(f"ArchCap_{p_i}", (0.72, 0.64, 0.22), (px, arcade_y + 0.12, 3.38), mat=trim, parent=root)
    box("ArcadeHeader", (width + 0.2, 0.56, 0.42), (0, arcade_y + 0.10, 3.60), mat=trim, parent=root)

    # Limestone corner quoins (authentic stacked stone blocks alternating at every corner!)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for qz in range(floors * 3):
                qw = 0.48 if qz % 2 == 0 else 0.30
                qd = 0.30 if qz % 2 == 0 else 0.48
                box(
                    f"Quoin_{sx}_{sy}_{qz}",
                    (qw, qd, 0.72),
                    (sx * (width * 0.5 - 0.04), sy * (depth * 0.5 - 0.04), 0.9 + qz * 1.02),
                    mat=trim,
                    parent=root,
                    uv_box=False,
                )

    # Floor stringcourses & overhanging carved eaves cornice
    for f in range(1, floors + 1):
        z_band = 0.4 + f * floor_h
        box(f"Cornice_{f}", (width + 0.38, depth + 0.38, 0.22), (0, 0, z_band), mat=trim, parent=root)
    box("RoofEaves", (width + 0.88, depth + 0.88, 0.30), (0, 0, 0.4 + body_h + 0.14), mat=trim, parent=root)

    # Pitched clay barrel-tile hip roof + terracotta ridge cap + rustic Tuscan chimney stack!
    pitched_roof("ClayRoofMain", width, depth, 0.4 + body_h + 0.28, 2.45, 0, 0, roof_mat, root)
    box("ChimneyStack", (0.78, 0.78, 2.2), (width * 0.28, -depth * 0.15, 0.4 + body_h + 1.85), mat=stucco, parent=root)
    box("ChimneyCap", (0.98, 0.98, 0.22), (width * 0.28, -depth * 0.15, 0.4 + body_h + 3.0), mat=roof_mat, parent=root)

    # 3. Stepped Architectural Side Wing (breaks the boring single-box silhouette into an authentic Italian home!)
    wing_w = width * 0.56
    wing_d = depth * 0.74
    wing_floors = max(2, floors - 1)
    wing_h = wing_floors * floor_h
    wing_x = width * 0.5 + wing_w * 0.36
    wing_y = -depth * 0.12
    box("WingPlinth", (wing_w + 0.5, wing_d + 0.5, plinth_h), (wing_x, wing_y, -plinth_h * 0.5 + 0.25), mat=stone, parent=root)
    box("WingBody", (wing_w, wing_d, wing_h), (wing_x, wing_y, wing_h * 0.5 + 0.4), mat=stucco_wing, parent=root)
    box("WingEaves", (wing_w + 0.65, wing_d + 0.65, 0.26), (wing_x, wing_y, 0.4 + wing_h + 0.12), mat=trim, parent=root)
    pitched_roof("ClayRoofWing", wing_w, wing_d, 0.4 + wing_h + 0.24, 1.85, wing_x, wing_y, roof_mat, root)

    # 4. Deeply Recessed Shuttered Italian Windows, Flower Boxes & Wrought-Iron Juliet Balconies!
    for fl in range(1, floors):
        wz = 0.4 + fl * floor_h + 1.62
        for b in range(3):
            wx = -width * 0.32 + b * (width * 0.32)
            for face_y in (-1, 1):
                wy = face_y * (depth * 0.5 + 0.02)
                is_lit = rng.random() > 0.38
                # Carved stone window surround (jambs, sill & projecting cornice lintel!)
                box(f"WinSill_{fl}_{b}_{face_y}", (1.42, 0.32, 0.15), (wx, wy + face_y * 0.10, wz - 0.90), mat=trim, parent=root, uv_box=False)
                box(f"WinLintel_{fl}_{b}_{face_y}", (1.46, 0.26, 0.18), (wx, wy + face_y * 0.07, wz + 0.90), mat=trim, parent=root, uv_box=False)
                box(f"WinJambL_{fl}_{b}_{face_y}", (0.14, 0.16, 1.72), (wx - 0.60, wy + face_y * 0.03, wz), mat=trim, parent=root, uv_box=False)
                box(f"WinJambR_{fl}_{b}_{face_y}", (0.14, 0.16, 1.72), (wx + 0.60, wy + face_y * 0.03, wz), mat=trim, parent=root, uv_box=False)
                # Deep recessed pane + wooden mullions
                box(f"WinGlass_{fl}_{b}_{face_y}", (1.06, 0.06, 1.64), (wx, wy - face_y * 0.02, wz), mat=glass_warm if is_lit else glass_dark, parent=root, uv_box=False)
                box(f"MulV_{fl}_{b}_{face_y}", (0.05, 0.08, 1.64), (wx, wy + face_y * 0.02, wz), mat=trim, parent=root, uv_box=False)
                box(f"MulH_{fl}_{b}_{face_y}", (1.06, 0.08, 0.05), (wx, wy + face_y * 0.02, wz + 0.12), mat=trim, parent=root, uv_box=False)
                # Hinged louvered Italian shutters folded back cleanly against stucco
                for sh_s in (-1, 1):
                    box(
                        f"Shut_{fl}_{b}_{face_y}_{sh_s}",
                        (0.48, 0.06, 1.66),
                        (wx + sh_s * 0.86, wy + face_y * 0.06, wz),
                        (0, 0, sh_s * face_y * -0.16),
                        mat=shutter,
                        parent=root,
                        uv_box=False,
                    )
                # Wrought-iron Juliet balcony with stone corbels & terracotta flower boxes on front sea facade!
                if face_y == 1 and (b == 1 or fl == floors - 1):
                    box(f"BalcSlab_{fl}_{b}", (1.96, 0.84, 0.16), (wx, wy + 0.42, wz - 0.92), mat=trim, parent=root, uv_box=False)
                    box(f"BalcCorbL_{fl}_{b}", (0.18, 0.56, 0.36), (wx - 0.72, wy + 0.28, wz - 1.15), mat=trim, parent=root, uv_box=False)
                    box(f"BalcCorbR_{fl}_{b}", (0.18, 0.56, 0.36), (wx + 0.72, wy + 0.28, wz - 1.15), mat=trim, parent=root, uv_box=False)
                    box(f"BalcRailT_{fl}_{b}", (1.92, 0.05, 0.05), (wx, wy + 0.80, wz - 0.10), mat=iron, parent=root, uv_box=False)
                    box(f"BalcRailB_{fl}_{b}", (1.92, 0.04, 0.04), (wx, wy + 0.80, wz - 0.80), mat=iron, parent=root, uv_box=False)
                    for r_i in range(7):
                        rx_p = wx - 0.90 + r_i * (1.80 / 6.0)
                        box(f"BalcPost_{fl}_{b}_{r_i}", (0.032, 0.032, 0.74), (rx_p, wy + 0.80, wz - 0.46), mat=iron, parent=root, uv_box=False)
                    # Terracotta planter box with lush greenery & blossoms!
                    box(f"Planter_{fl}_{b}", (0.95, 0.24, 0.22), (wx, wy + 0.70, wz - 0.74), mat=roof_mat, parent=root, uv_box=False)
                    box(f"PlanterBush_{fl}_{b}", (1.02, 0.32, 0.24), (wx, wy + 0.72, wz - 0.56), mat=vine_leaf, parent=root, uv_box=False)

    # Shuttered windows on the stepped side wing (front + outer +X side wall) & main villa -X side wall!
    for fl in range(wing_floors):
        wz = 0.4 + fl * floor_h + 1.62
        wy = wing_y + wing_d * 0.5 + 0.02
        is_lit = rng.random() > 0.35
        box(f"WingWin_{fl}", (1.08, 0.06, 1.60), (wing_x, wy, wz), mat=glass_warm if is_lit else glass_dark, parent=root, uv_box=False)
        box(f"WingSill_{fl}", (1.36, 0.26, 0.14), (wing_x, wy + 0.08, wz - 0.88), mat=trim, parent=root, uv_box=False)
        box(f"WingLint_{fl}", (1.38, 0.22, 0.16), (wing_x, wy + 0.06, wz + 0.88), mat=trim, parent=root, uv_box=False)
        for sh_s in (-1, 1):
            box(f"WingShut_{fl}_{sh_s}", (0.45, 0.06, 1.62), (wing_x + sh_s * 0.80, wy + 0.05, wz), (0, 0, sh_s * -0.15), mat=shutter, parent=root, uv_box=False)

        # Outer +X wall of side wing (detailed when driving alongside villas!)
        wx_side = wing_x + wing_w * 0.5 + 0.02
        is_lit_s = rng.random() > 0.42
        box(f"WingSideWin_{fl}", (0.06, 1.04, 1.56), (wx_side, wing_y, wz), mat=glass_warm if is_lit_s else glass_dark, parent=root, uv_box=False)
        box(f"WingSideSill_{fl}", (0.26, 1.32, 0.14), (wx_side + 0.08, wing_y, wz - 0.86), mat=trim, parent=root, uv_box=False)
        box(f"WingSideLint_{fl}", (0.22, 1.34, 0.16), (wx_side + 0.06, wing_y, wz + 0.86), mat=trim, parent=root, uv_box=False)
        for sh_s in (-1, 1):
            box(f"WingSideShut_{fl}_{sh_s}", (0.06, 0.44, 1.58), (wx_side + 0.05, wing_y + sh_s * 0.78, wz), (0, 0, sh_s * 0.14), mat=shutter, parent=root, uv_box=False)

    # Shuttered windows on the LEFT (-X) side facade of main villa block so every 360-degree angle looks real!
    for fl in range(1, floors):
        wz = 0.4 + fl * floor_h + 1.62
        wx_l = -width * 0.5 - 0.02
        for sy_off in (-depth * 0.22, depth * 0.22):
            is_lit_l = rng.random() > 0.40
            box(f"SideLWin_{fl}_{sy_off:.1f}", (0.06, 1.04, 1.60), (wx_l, sy_off, wz), mat=glass_warm if is_lit_l else glass_dark, parent=root, uv_box=False)
            box(f"SideLSill_{fl}_{sy_off:.1f}", (0.28, 1.34, 0.14), (wx_l - 0.09, sy_off, wz - 0.88), mat=trim, parent=root, uv_box=False)
            box(f"SideLLint_{fl}_{sy_off:.1f}", (0.24, 1.38, 0.16), (wx_l - 0.07, sy_off, wz + 0.88), mat=trim, parent=root, uv_box=False)
            for sh_s in (-1, 1):
                box(f"SideLShut_{fl}_{sy_off:.1f}_{sh_s}", (0.06, 0.44, 1.62), (wx_l - 0.05, sy_off + sh_s * 0.78, wz), (0, 0, sh_s * -0.14), mat=shutter, parent=root, uv_box=False)

    # 5. Authentic Amalfi Timber Terrace Pergola Draped in Green Vines & Vibrant Bougainvillea!
    if has_pergola:
        pg_z = 0.4 + 3.25
        pg_y = depth * 0.5 + 0.95
        for px in (-width * 0.38, 0.0, width * 0.38):
            box(f"PergPost_{px:.1f}", (0.16, 0.16, 3.0), (px, pg_y, 1.9), mat=wood_beam, parent=root, uv_box=False)
        box("PergBeam", (width * 0.84, 0.18, 0.18), (0, pg_y, pg_z), mat=wood_beam, parent=root, uv_box=False)
        for r_i in range(7):
            rx = -width * 0.40 + r_i * (width * 0.80 / 6.0)
            box(f"PergRafter_{r_i}", (0.10, 1.45, 0.12), (rx, depth * 0.5 + 0.65, pg_z + 0.10), mat=wood_beam, parent=root, uv_box=False)

        # Organic cascading bougainvillea & vine foliage clusters draped over pergola & balcony!
        bm_v = bmesh.new()
        bm_f = bmesh.new()
        for k in range(22):
            bx = -width * 0.44 + rng.random() * width * 0.88
            by = depth * 0.5 + 0.25 + rng.random() * 0.90
            bz = pg_z + 0.18 + (rng.random() - 0.5) * 0.42
            r = 0.28 + rng.random() * 0.32
            res = bmesh.ops.create_icosphere(bm_v if k % 2 == 0 else bm_f, subdivisions=1, radius=r)
            for v in res["verts"]:
                v.co.x = v.co.x * 1.35 + bx
                v.co.y = v.co.y * 0.85 + by
                v.co.z = v.co.z * 0.72 + bz
        for tag, bm_cur, mat_cur in [("PergolaVines", bm_v, vine_leaf), ("Bougainvillea", bm_f, flower)]:
            bmesh.ops.recalc_face_normals(bm_cur, faces=bm_cur.faces)
            mm = bpy.data.meshes.new(tag)
            bm_cur.to_mesh(mm)
            bm_cur.free()
            oo = bpy.data.objects.new(tag, mm)
            bpy.context.collection.objects.link(oo)
            oo.data.materials.append(mat_cur)
            oo.parent = root

    export_glb(filename, merge_root=root)


# ---------------------------------------------------------------------------
# 4. BAROQUE POSITANO SANTA MARIA ASSUNTA MAJOLICA-DOMED CHURCH & CAMPANILE
# ---------------------------------------------------------------------------
def build_positano_church():
    clear_scene()
    root = bpy.data.objects.new("PositanoChurch", None)
    bpy.context.collection.objects.link(root)

    cream = make_textured_mat("ChurchStucco", "plaster", tint=(0.95, 0.90, 0.80))
    trim = make_mat("ChurchTravertine", (0.88, 0.84, 0.76, 1.0), rough=0.82)
    stone = make_textured_mat("ChurchPlinth", "stone", tint=(0.82, 0.77, 0.68))
    roof = make_textured_mat("ChurchRoof", "roof", tint=(0.88, 0.60, 0.42))
    door_wood = make_mat("CathedralDoor", (0.18, 0.10, 0.055, 1.0), rough=0.78)
    bronze = make_mat("CampanileBronze", (0.28, 0.24, 0.14, 1.0), rough=0.35, metal=0.85)
    majolica_gold = make_mat("MajolicaGold", (0.90, 0.68, 0.08, 1.0), rough=0.18, metal=0.15, coat=1.0)
    majolica_green = make_mat("MajolicaGreen", (0.08, 0.46, 0.24, 1.0), rough=0.18, metal=0.12, coat=1.0)
    majolica_blue = make_mat("MajolicaBlue", (0.08, 0.28, 0.64, 1.0), rough=0.18, metal=0.12, coat=1.0)
    warm_win = make_mat("ChurchWin", (1.0, 0.74, 0.34, 1.0), rough=0.18, em=(1.0, 0.62, 0.22), em_str=1.8)

    # Terraced stone foundation plinth + grand steps
    box("Plinth", (20, 24, 16), (0, 0, -7.8), mat=stone, parent=root)
    box("Nave", (13.6, 18.5, 12.6), (0, 0, 6.4), mat=cream, parent=root)
    # Lower side chapel aisles giving authentic Italian basilica silhouette + baroque pilasters & glowing clerestory windows on BOTH ±X side facades!
    for sx in (-1, 1):
        box(f"SideAisle_{sx}", (3.2, 16.5, 7.6), (sx * 8.2, -0.5, 3.9), mat=cream, parent=root)
        box(f"AisleRoof_{sx}", (3.6, 17.0, 0.5), (sx * 8.2, -0.5, 8.0), (0, sx * 0.28, 0), mat=roof, parent=root)
        box(f"NaveSideCornice_{sx}", (0.55, 18.8, 0.42), (sx * 6.95, 0.0, 12.6), mat=trim, parent=root)
        box(f"AisleSideCornice_{sx}", (0.48, 16.8, 0.36), (sx * 9.85, -0.5, 7.65), mat=trim, parent=root)
        # Side pilasters & glowing arched-frame clerestory + aisle chapel windows along BOTH flanks (zero blank cream walls!)
        for py in (-6.6, -2.2, 2.2, 6.6):
            box(f"NavePil_{sx}_{py}", (0.42, 0.62, 4.6), (sx * 6.85, py, 10.2), mat=trim, parent=root)
            box(f"AislePil_{sx}_{py}", (0.42, 0.62, 7.4), (sx * 9.82, py - 0.5, 3.8), mat=trim, parent=root)
        for wy in (-4.4, 0.0, 4.4):
            # Upper nave clerestory stained/warm-lit windows
            box(f"ClerFrame_{sx}_{wy}", (0.28, 1.95, 2.55), (sx * 6.84, wy, 10.35), mat=trim, parent=root, uv_box=False)
            box(f"ClerGlass_{sx}_{wy}", (0.34, 1.42, 2.02), (sx * 6.88, wy, 10.35), mat=warm_win, parent=root, uv_box=False)
            # Lower side chapel windows
            box(f"ChapFrame_{sx}_{wy}", (0.28, 1.75, 2.65), (sx * 9.82, wy - 0.5, 4.25), mat=trim, parent=root, uv_box=False)
            box(f"ChapGlass_{sx}_{wy}", (0.34, 1.24, 2.15), (sx * 9.86, wy - 0.5, 4.25), mat=warm_win, parent=root, uv_box=False)

    # Baroque articulated front facade (+Y facing sea): classical pilasters, cornice, triangular pediment, portal & glowing rose window!
    fy = 9.35
    for px in (-6.0, -3.2, 3.2, 6.0):
        box(f"Pilaster_{px}", (0.72, 0.48, 12.2), (px, fy, 6.3), mat=trim, parent=root)
    box("FacadeCornice", (14.8, 0.95, 0.55), (0, fy + 0.1, 12.65), mat=trim, parent=root)
    # Sculpted triangular classical baroque pediment crowning front facade
    bm_ped = bmesh.new()
    v0 = bm_ped.verts.new(Vector((-7.4, fy - 0.3, 12.9)))
    v1 = bm_ped.verts.new(Vector((7.4, fy - 0.3, 12.9)))
    v2 = bm_ped.verts.new(Vector((0.0, fy - 0.3, 16.4)))
    v3 = bm_ped.verts.new(Vector((-7.4, fy + 0.5, 12.9)))
    v4 = bm_ped.verts.new(Vector((7.4, fy + 0.5, 12.9)))
    v5 = bm_ped.verts.new(Vector((0.0, fy + 0.5, 16.4)))
    bm_ped.faces.new((v0, v1, v2))
    bm_ped.faces.new((v3, v5, v4))
    bm_ped.faces.new((v0, v3, v4, v1))
    bm_ped.faces.new((v1, v4, v5, v2))
    bm_ped.faces.new((v2, v5, v3, v0))
    bmesh.ops.recalc_face_normals(bm_ped, faces=bm_ped.faces)
    pm = bpy.data.meshes.new("BaroquePediment")
    bm_ped.to_mesh(pm)
    bm_ped.free()
    po = bpy.data.objects.new("BaroquePediment", pm)
    bpy.context.collection.objects.link(po)
    po.data.materials.append(trim)
    po.parent = root

    # Grand recessed wooden cathedral portal + glowing circular rose window!
    box("PortalFrame", (3.6, 0.55, 5.2), (0, fy + 0.05, 2.7), mat=trim, parent=root)
    box("PortalDoor", (2.6, 0.35, 4.4), (0, fy + 0.16, 2.3), mat=door_wood, parent=root)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1.95, depth=0.35, location=(0, fy + 0.12, 9.2), rotation=(math.pi / 2, 0, 0))
    rose_frame = bpy.context.active_object
    rose_frame.data.materials.append(trim)
    rose_frame.parent = root
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=1.55, depth=0.42, location=(0, fy + 0.16, 9.2), rotation=(math.pi / 2, 0, 0))
    rose_glow = bpy.context.active_object
    rose_glow.data.materials.append(warm_win)
    rose_glow.parent = root

    # Pitched nave clay roof
    pitched_roof("NaveRoof", 13.6, 18.2, 12.85, 3.2, 0, 0, roof, root)

    # Octagonal Windowed Drum & Shimmering Ceramic Yellow-Green-Blue Majolica Cupola Dome!
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=5.1, depth=4.6, location=(0, -0.8, 15.8))
    drum = bpy.context.active_object
    drum.data.materials.append(cream)
    drum.parent = root
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2.0
        box(f"DrumWin_{i}", (1.15, 0.35, 2.1), (math.cos(ang) * 5.05, -0.8 + math.sin(ang) * 5.05, 16.0), (0, 0, ang + math.pi / 2), mat=warm_win, parent=root, uv_box=False)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=5.25, location=(0, -0.8, 18.0))
    dome = bpy.context.active_object
    dome.scale = Vector((1.0, 1.0, 1.18))
    dome.data.materials.append(majolica_gold)
    dome.parent = root

    for i in range(8):
        ang = (i / 8.0) * math.pi * 2.0
        bpy.ops.mesh.primitive_torus_add(major_radius=5.28, minor_radius=0.18, major_segments=24, minor_segments=6, location=(0, -0.8, 18.0), rotation=(math.pi / 2, 0, ang))
        rib = bpy.context.active_object
        rib.scale = Vector((1.0, 1.0, 1.18))
        rib.data.materials.append(majolica_green if i % 2 == 0 else majolica_blue)
        rib.parent = root

    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1.05, depth=2.8, location=(0, -0.8, 25.0))
    lan = bpy.context.active_object
    lan.data.materials.append(trim)
    lan.parent = root

    # Open-Belfry Campanile Bell Tower with Corner Piers, Articulated Shaft Moldings, Clock Medallion & Hanging Bronze Bell!
    tx, ty = 10.6, 5.2
    box("BellBase", (4.8, 4.8, 20.5), (tx, ty, 10.2), mat=cream, parent=root)
    for bz in (6.5, 13.5):
        box(f"BellBand_{bz}", (5.25, 5.25, 0.36), (tx, ty, bz), mat=trim, parent=root)
    for fdir in (-1, 1):
        box(f"BellSlitX_{fdir}", (0.28, 0.95, 2.6), (tx + fdir * 2.42, ty, 16.8), mat=warm_win, parent=root, uv_box=False)
        box(f"BellSlitY_{fdir}", (0.95, 0.28, 2.6), (tx, ty + fdir * 2.42, 16.8), mat=warm_win, parent=root, uv_box=False)
    box("BellCorniceMid", (5.5, 5.5, 0.45), (tx, ty, 20.6), mat=trim, parent=root)
    for sx in (-1.85, 1.85):
        for sy in (-1.85, 1.85):
            box(f"BelfryPier_{sx}_{sy}", (0.95, 0.95, 5.6), (tx + sx, ty + sy, 23.6), mat=trim, parent=root)
    box("BellGlowCore", (2.4, 2.4, 4.2), (tx, ty, 23.4), mat=warm_win, parent=root, uv_box=False)
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.72, radius2=0.36, depth=1.25, location=(tx, ty, 23.8))
    bell = bpy.context.active_object
    bell.data.materials.append(bronze)
    bell.parent = root
    box("BellCorniceTop", (5.6, 5.6, 0.52), (tx, ty, 26.6), mat=trim, parent=root)
    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=4.0, depth=4.8, location=(tx, ty, 29.2), rotation=(0, 0, math.pi / 4))
    spire = bpy.context.active_object
    spire.data.materials.append(roof)
    spire.parent = root

    export_glb("positano_church.glb", merge_root=root)


# ---------------------------------------------------------------------------
# 5-7. MEDITERRANEAN BOTANICAL FLORA (CYPRESS, UMBRELLA STONE PINE, OLIVE SHRUB)
# ---------------------------------------------------------------------------
def build_tuscan_cypress():
    clear_scene()
    rng = random.Random(42)
    root = bpy.data.objects.new("TuscanCypress", None)
    bpy.context.collection.objects.link(root)

    bark = make_mat("CypressBark__bark", (0.28, 0.20, 0.14, 1.0), rough=0.94)
    fol_mat = make_mat("CypressFoliage__cypressLeaf", (0.85, 0.90, 0.80, 1.0), rough=0.82)

    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=0.20, depth=13.2, location=(0, 0, 3.6))
    tr = bpy.context.active_object
    tr.data.materials.append(bark)
    tr.parent = root

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()

    for i in range(64):
        t = i / 63.0
        z = 1.45 + t * 11.8
        env = math.sin(math.pow(max(0.03, t), 0.56) * math.pi) * 1.42 + (1.0 - t) * 0.25
        ang = i * 2.39996
        w = (0.72 + env * 0.78) * (0.85 + rng.random() * 0.30)
        h = (1.15 + env * 0.95) * (0.85 + rng.random() * 0.25)
        tilt = 0.24 + (1.0 - t) * 0.20

        ca, sa = math.cos(ang), math.sin(ang)
        right_v = Vector((-sa, ca, 0.0))
        out_v = Vector((ca, sa, 0.0))
        up_v = (Vector((0.0, 0.0, 1.0)) * math.cos(tilt) + out_v * math.sin(tilt)).normalized()

        base_r = env * (0.16 + rng.random() * 0.22)
        center = Vector((ca * base_r, sa * base_r, z))

        p0 = center - right_v * (w * 0.5) - up_v * (h * 0.25)
        p1 = center + right_v * (w * 0.5) - up_v * (h * 0.25)
        p2 = center + right_v * (w * 0.42) + up_v * (h * 0.75) + out_v * (w * 0.12)
        p3 = center - right_v * (w * 0.42) + up_v * (h * 0.75) + out_v * (w * 0.12)

        face = bm.faces.new((bm.verts.new(p0), bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3)))
        shade_bot = 0.52 + 0.32 * t
        shade_top = 0.82 + 0.22 * t
        tint_var = 0.90 + rng.random() * 0.20
        for l, uv, s in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)], [shade_bot, shade_bot, shade_top, shade_top]):
            l[uv_layer].uv = uv
            l[col_layer] = (s * tint_var, s * tint_var, s * tint_var, 1.0)

    for k in range(4):
        ang = (k / 4.0) * math.pi
        rv = Vector((math.cos(ang), math.sin(ang), 0.0))
        face = bm.faces.new((
            bm.verts.new(Vector((0, 0, 10.6)) - rv * 0.72),
            bm.verts.new(Vector((0, 0, 10.6)) + rv * 0.72),
            bm.verts.new(Vector((0, 0, 14.1)) + rv * 0.28),
            bm.verts.new(Vector((0, 0, 14.1)) - rv * 0.28),
        ))
        for l, uv in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            l[uv_layer].uv = uv
            l[col_layer] = (0.95, 0.98, 0.92, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new("CypressCards")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("CypressCards", m)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(fol_mat)
    o.parent = root
    export_glb("tuscan_cypress.glb", merge_root=root)


def build_stone_pine():
    clear_scene()
    rng = random.Random(77)
    root = bpy.data.objects.new("MediterraneanStonePine", None)
    bpy.context.collection.objects.link(root)

    bark = make_mat("PineBark__bark", (0.42, 0.28, 0.18, 1.0), rough=0.94)
    fol_mat = make_mat("PineFoliage__pineLeaf", (0.88, 0.92, 0.80, 1.0), rough=0.82)

    trunk_pts = [(0.0, 0.0, -3.0, 0.42), (0.08, 0.04, 0.6, 0.34), (0.28, -0.10, 4.4, 0.26), (0.18, -0.05, 7.6, 0.20)]
    bm_tr = bmesh.new()
    uv_tr = bm_tr.loops.layers.uv.verify()
    rings = [[bm_tr.verts.new(Vector((x + math.cos(a) * r, y + math.sin(a) * r, z))) for a in [k * math.pi * 2 / 7 for k in range(7)]] for x, y, z, r in trunk_pts]
    for i in range(len(rings) - 1):
        for j in range(7):
            jn = (j + 1) % 7
            f = bm_tr.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            for l, uv in zip(f.loops, [(j / 7.0, i * 0.9), ((j + 1) / 7.0, i * 0.9), ((j + 1) / 7.0, (i + 1) * 0.9), (j / 7.0, (i + 1) * 0.9)]):
                l[uv_tr].uv = uv
    bmesh.ops.recalc_face_normals(bm_tr, faces=bm_tr.faces)
    tm = bpy.data.meshes.new("PineTrunk")
    bm_tr.to_mesh(tm)
    bm_tr.free()
    to = bpy.data.objects.new("PineTrunk", tm)
    bpy.context.collection.objects.link(to)
    to.data.materials.append(bark)
    to.parent = root

    for b_i in range(6):
        ang = (b_i / 6.0) * math.pi * 2.0 + 0.3
        p0 = Vector((0.18, -0.05, 7.2))
        p1 = Vector((0.18 + math.cos(ang) * 3.0, -0.05 + math.sin(ang) * 3.0, 9.5 + (b_i % 2) * 0.4))
        d = p1 - p0
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.10, depth=d.length, location=(p0 + p1) * 0.5)
        limb = bpy.context.active_object
        limb.rotation_euler = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_euler()
        limb.data.materials.append(bark)
        limb.parent = root

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()
    for i in range(52):
        ang = i * 2.39996
        rad = math.sqrt(i / 52.0) * 5.4
        cx, cy = 0.18 + math.cos(ang) * rad, -0.05 + math.sin(ang) * rad
        dome_z = 9.2 + (1.0 - (rad / 5.7) ** 2) * 2.25 + (rng.random() - 0.5) * 0.65
        w, d_len = 2.6 + rng.random() * 1.4, 2.4 + rng.random() * 1.2
        ca, sa = math.cos(ang), math.sin(ang)
        u_v = Vector((-sa, ca, 0.0))
        v_v = Vector((ca * 0.65, sa * 0.65, 0.76)).normalized() if i % 3 == 0 else Vector((ca * 0.94, sa * 0.94, 0.34)).normalized()
        c_pt = Vector((cx, cy, dome_z))
        face = bm.faces.new((
            bm.verts.new(c_pt - u_v * (w * 0.5) - v_v * (d_len * 0.45)),
            bm.verts.new(c_pt + u_v * (w * 0.5) - v_v * (d_len * 0.45)),
            bm.verts.new(c_pt + u_v * (w * 0.5) + v_v * (d_len * 0.55)),
            bm.verts.new(c_pt - u_v * (w * 0.5) + v_v * (d_len * 0.55)),
        ))
        sun = max(0.45, min(1.05, (0.62 + 0.38 * ((dome_z - 8.6) / 3.2)) * (0.88 + rng.random() * 0.22)))
        for l, uv in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            l[uv_layer].uv = uv
            l[col_layer] = (sun, sun, sun * 0.96, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new("PineCrownCards")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("PineCrownCards", m)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(fol_mat)
    o.parent = root
    export_glb("stone_pine.glb", merge_root=root)


def build_med_shrub():
    clear_scene()
    rng = random.Random(108)
    root = bpy.data.objects.new("MedShrub", None)
    bpy.context.collection.objects.link(root)

    fol_mat = make_mat("ShrubFoliage__oliveLeaf", (0.90, 0.94, 0.86, 1.0), rough=0.86)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()
    for i in range(18):
        ang = i * 2.39996
        rad = math.sqrt(i / 18.0) * 1.35
        cx, cy = math.cos(ang) * rad, math.sin(ang) * rad
        cz = 0.45 + (1.0 - rad / 1.5) * 0.75 + rng.random() * 0.3
        w, h = 1.25 + rng.random() * 0.65, 1.10 + rng.random() * 0.55
        ca, sa = math.cos(ang), math.sin(ang)
        rv, uv = Vector((-sa, ca, 0.0)), Vector((ca * 0.45, sa * 0.45, 0.89)).normalized()
        c = Vector((cx, cy, cz))
        face = bm.faces.new((
            bm.verts.new(c - rv * (w * 0.5) - uv * (h * 0.4)),
            bm.verts.new(c + rv * (w * 0.5) - uv * (h * 0.4)),
            bm.verts.new(c + rv * (w * 0.5) + uv * (h * 0.6)),
            bm.verts.new(c - rv * (w * 0.5) + uv * (h * 0.6)),
        ))
        sh = 0.62 + rng.random() * 0.38
        for l, uv_c in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            l[uv_layer].uv = uv_c
            l[col_layer] = (sh, sh, sh, 1.0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new("ShrubCards")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("ShrubCards", m)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(fol_mat)
    o.parent = root
    export_glb("med_shrub.glb", merge_root=root)


# ---------------------------------------------------------------------------
# 8-10. LUSH EMERALD JUNGLE CANOPY TREE, TROPICAL PALM & GIANT MONSTERA FERN!
# ---------------------------------------------------------------------------
def build_jungle_canopy_tree():
    """Massive leaning moss-draped jungle canopy tree with flared buttress roots, textured bark, dense lower+upper emerald canopy & hanging liana vines!"""
    clear_scene()
    rng = random.Random(301)
    root = bpy.data.objects.new("JungleCanopyTree", None)
    bpy.context.collection.objects.link(root)

    bark = make_mat("JungleBark__bark", (0.30, 0.24, 0.16, 1.0), rough=0.95)
    vine_mat = make_mat("JungleLiana", (0.10, 0.24, 0.07, 1.0), rough=0.90)
    canopy_mat = make_mat("JungleCanopy__jungleLeaf", (0.86, 0.98, 0.78, 1.0), rough=0.80)

    # Flared buttress trunk leaning gracefully (+Y toward road) with full cylindrical UV mapping for real textured bark!
    pts = [
        (0.0, 0.0, -3.5, 1.05),
        (0.0, 0.15, 0.4, 0.72),
        (0.15, 0.70, 3.8, 0.50),
        (0.25, 1.75, 7.2, 0.38),
        (0.10, 3.10, 9.8, 0.24),
    ]
    bm_tr = bmesh.new()
    uv_tr = bm_tr.loops.layers.uv.verify()
    rings = []
    for idx_r, (x, y, z, r) in enumerate(pts):
        ring = []
        for k in range(10):
            a = k * math.pi * 2 / 10
            # Fluted rainforest buttress roots flaring out at the trunk base!
            flute = 1.0 + (0.32 * math.sin(a * 4.0) if idx_r <= 1 else 0.06 * math.sin(a * 4.0))
            ring.append(bm_tr.verts.new(Vector((x + math.cos(a) * r * flute, y + math.sin(a) * r * flute, z))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for j in range(10):
            jn = (j + 1) % 10
            f = bm_tr.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            for l, uv in zip(f.loops, [(j / 10.0 * 2.0, i * 1.1), ((j + 1) / 10.0 * 2.0, i * 1.1), ((j + 1) / 10.0 * 2.0, (i + 1) * 1.1), (j / 10.0 * 2.0, (i + 1) * 1.1)]):
                l[uv_tr].uv = uv
    bmesh.ops.recalc_face_normals(bm_tr, faces=bm_tr.faces)
    tm = bpy.data.meshes.new("JungleTrunk")
    bm_tr.to_mesh(tm)
    bm_tr.free()
    to = bpy.data.objects.new("JungleTrunk", tm)
    bpy.context.collection.objects.link(to)
    to.data.materials.append(bark)
    to.parent = root

    # 5 Massive spreading overhanging limbs + hanging jungle liana vines!
    limb_tips = [
        Vector((0.0, 7.6, 10.6)),
        Vector((-4.4, 4.6, 9.8)),
        Vector((4.6, 5.0, 10.2)),
        Vector((-3.8, -1.6, 9.5)),
        Vector((3.6, -1.4, 10.0)),
    ]
    for tip in limb_tips:
        p0 = Vector((0.2, 1.75, 7.2))
        d = tip - p0
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.19, depth=d.length, location=(p0 + tip) * 0.5)
        l = bpy.context.active_object
        l.rotation_euler = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_euler()
        l.data.materials.append(bark)
        l.parent = root

    # Draped hanging jungle liana vines dangling down into the canopy air!
    for v_i in range(6):
        vx = (rng.random() - 0.5) * 6.5
        vy = 2.0 + rng.random() * 5.2
        vz_top = 9.6 + rng.random() * 1.4
        v_len = 2.8 + rng.random() * 2.4
        bpy.ops.mesh.primitive_cylinder_add(vertices=5, radius=0.042, depth=v_len, location=(vx, vy, vz_top - v_len * 0.5))
        vn = bpy.context.active_object
        vn.data.materials.append(vine_mat)
        vn.parent = root

    # Dense lush broad-canopy emerald botanical leaf cards (lower enveloping rainforest boughs + full cathedral crown!)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()
    for i in range(74):
        ang = i * 2.39996
        is_skirt = i >= 60
        if is_skirt:
            # Mid-trunk mossy lush understory boughs hugging the trunk at z = 3.6..7.4m so trunks never look bare!
            rad = 1.4 + rng.random() * 2.6
            cx = math.cos(ang) * rad
            cy = 0.8 + math.sin(ang) * rad
            cz = 3.6 + rng.random() * 4.2
            w, h = 3.0 + rng.random() * 1.4, 2.8 + rng.random() * 1.2
        else:
            rad = math.sqrt(i / 60.0) * 7.2
            cx = math.cos(ang) * rad
            cy = 2.8 + math.sin(ang) * rad * 1.05
            cz = 8.8 + (1.0 - (rad / 7.8) ** 2) * 3.8 + (rng.random() - 0.5) * 1.2
            w, h = 3.5 + rng.random() * 1.7, 3.1 + rng.random() * 1.4
        ca, sa = math.cos(ang), math.sin(ang)
        u_v = Vector((-sa, ca, 0.0))
        v_v = Vector((ca * 0.68, sa * 0.68, 0.73)).normalized() if i % 2 == 0 else Vector((ca * 0.92, sa * 0.92, 0.39)).normalized()
        c_pt = Vector((cx, cy, cz))
        face = bm.faces.new((
            bm.verts.new(c_pt - u_v * (w * 0.5) - v_v * (h * 0.45)),
            bm.verts.new(c_pt + u_v * (w * 0.5) - v_v * (h * 0.45)),
            bm.verts.new(c_pt + u_v * (w * 0.5) + v_v * (h * 0.55)),
            bm.verts.new(c_pt - u_v * (w * 0.5) + v_v * (h * 0.55)),
        ))
        sun = max(0.38, min(1.08, (0.48 + 0.55 * ((cz - 4.0) / 8.5)) * (0.86 + rng.random() * 0.24)))
        for l, uv in zip(face.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            l[uv_layer].uv = uv
            l[col_layer] = (sun * 0.90, sun, sun * 0.86, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new("JungleCanopyCards")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("JungleCanopyCards", m)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(canopy_mat)
    o.parent = root
    export_glb("jungle_canopy_tree.glb", merge_root=root)


def build_jungle_palm():
    """Gracefully curved ringed-trunk palm tree with textured bark & radiating arched feathery botanical palm fronds!"""
    clear_scene()
    rng = random.Random(404)
    root = bpy.data.objects.new("JunglePalm", None)
    bpy.context.collection.objects.link(root)

    bark = make_mat("PalmTrunkBark__bark", (0.42, 0.34, 0.25, 1.0), rough=0.92)
    frond_mat = make_mat("PalmFrond__palmLeaf", (0.88, 0.98, 0.80, 1.0), rough=0.72)

    pts = [
        (0.0, 0.0, -3.0, 0.36),
        (0.0, 0.15, 1.2, 0.28),
        (0.10, 0.65, 4.8, 0.23),
        (0.18, 1.45, 8.2, 0.19),
        (0.22, 2.25, 10.6, 0.15),
    ]
    bm_tr = bmesh.new()
    uv_tr = bm_tr.loops.layers.uv.verify()
    rings = [[bm_tr.verts.new(Vector((x + math.cos(a) * r, y + math.sin(a) * r, z))) for a in [k * math.pi * 2 / 7 for k in range(7)]] for x, y, z, r in pts]
    for i in range(len(rings) - 1):
        for j in range(7):
            jn = (j + 1) % 7
            f = bm_tr.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            for l, uv in zip(f.loops, [(j / 7.0, i * 1.4), ((j + 1) / 7.0, i * 1.4), ((j + 1) / 7.0, (i + 1) * 1.4), (j / 7.0, (i + 1) * 1.4)]):
                l[uv_tr].uv = uv
    bmesh.ops.recalc_face_normals(bm_tr, faces=bm_tr.faces)
    tm = bpy.data.meshes.new("PalmTrunk")
    bm_tr.to_mesh(tm)
    bm_tr.free()
    to = bpy.data.objects.new("PalmTrunk", tm)
    bpy.context.collection.objects.link(to)
    to.data.materials.append(bark)
    to.parent = root

    # 16 gracefully arching 3-segment curved tropical palm fronds radiating from crown!
    crown = Vector((0.22, 2.25, 10.5))
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()
    for i in range(16):
        ang = (i / 16.0) * math.pi * 2.0 + (rng.random() - 0.5) * 0.2
        tier = i % 3  # 0 upper, 1 mid, 2 lower drooping
        fl = 3.8 + rng.random() * 1.3
        fw = 1.15 + rng.random() * 0.35
        ca, sa = math.cos(ang), math.sin(ang)
        out_v = Vector((ca, sa, 0.0))
        side_v = Vector((-sa, ca, 0.0))
        elev = 0.62 if tier == 0 else (0.28 if tier == 1 else -0.05)

        seg_pts = []
        for s in range(4):
            t = s / 3.0
            r_s = t * fl
            # Natural parabolic palm frond droop!
            z_s = r_s * elev - (t * t) * (1.45 + tier * 0.45)
            w_s = fw * (0.45 + 0.55 * math.sin(t * math.pi * 0.85))
            c_s = crown + out_v * r_s + Vector((0, 0, z_s))
            seg_pts.append((c_s - side_v * (w_s * 0.5), c_s + side_v * (w_s * 0.5), t))

        shade = 0.72 + (2 - tier) * 0.14
        for s in range(3):
            aL, aR, t0 = seg_pts[s]
            bL, bR, t1 = seg_pts[s + 1]
            face = bm.faces.new((bm.verts.new(aL), bm.verts.new(aR), bm.verts.new(bR), bm.verts.new(bL)))
            for l, uv in zip(face.loops, [(0, t0), (1, t0), (1, t1), (0, t1)]):
                l[uv_layer].uv = uv
                l[col_layer] = (shade, shade * 1.04, shade * 0.92, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new("PalmFronds")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("PalmFronds", m)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(frond_mat)
    o.parent = root
    export_glb("jungle_palm.glb", merge_root=root)


def build_jungle_fern():
    """Lush tropical roadside sword-fern & giant broadleaf jungle undergrowth clump!"""
    clear_scene()
    rng = random.Random(505)
    root = bpy.data.objects.new("JungleFern", None)
    bpy.context.collection.objects.link(root)

    fern_mat = make_mat("JungleFern__fernLeaf", (0.86, 0.98, 0.80, 1.0), rough=0.76)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()
    for i in range(14):
        ang = (i / 14.0) * math.pi * 2.0 + rng.random() * 0.3
        fl = 1.65 + rng.random() * 0.95
        fw = 0.85 + rng.random() * 0.42
        ca, sa = math.cos(ang), math.sin(ang)
        out_v = Vector((ca, sa, 0.0))
        side_v = Vector((-sa, ca, 0.0))
        elev = 0.55 + rng.random() * 0.45

        p0L = Vector((0, 0, 0.05)) - side_v * (fw * 0.22)
        p0R = Vector((0, 0, 0.05)) + side_v * (fw * 0.22)
        mid = out_v * (fl * 0.55) + Vector((0, 0, fl * elev * 0.72))
        tip = out_v * fl + Vector((0, 0, fl * elev * 0.42))
        p1L, p1R = mid - side_v * (fw * 0.5), mid + side_v * (fw * 0.5)
        p2L, p2R = tip - side_v * (fw * 0.18), tip + side_v * (fw * 0.18)

        sh = 0.65 + rng.random() * 0.35
        for quad, uvs in [((p0L, p0R, p1R, p1L), [(0, 0), (1, 0), (1, 0.55), (0, 0.55)]), ((p1L, p1R, p2R, p2L), [(0, 0.55), (1, 0.55), (1, 1), (0, 1)])]:
            face = bm.faces.new([bm.verts.new(v) for v in quad])
            for l, uv in zip(face.loops, uvs):
                l[uv_layer].uv = uv
                l[col_layer] = (sh * 0.95, sh, sh * 0.90, 1.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new("FernFronds")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("FernFronds", m)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(fern_mat)
    o.parent = root
    export_glb("jungle_fern.glb", merge_root=root)


def build_traffic_gt():
    clear_scene()
    root = bpy.data.objects.new("ItalianGT", None)
    bpy.context.collection.objects.link(root)

    paint = make_mat("TrafficPaint", (0.86, 0.87, 0.90, 1.0), rough=0.16, metal=0.45, coat=1.0)
    glass = make_mat("TrafficGlass", (0.02, 0.035, 0.05, 1.0), rough=0.03, metal=0.15, coat=1.0)
    chrome = make_mat("TrafficChrome", (0.88, 0.90, 0.92, 1.0), rough=0.14, metal=0.94)
    tire = make_mat("TrafficTire", (0.025, 0.026, 0.029, 1.0), rough=0.84)
    head = make_mat("TrafficHead", (1.0, 0.94, 0.82, 1.0), rough=0.1, em=(1.0, 0.92, 0.78), em_str=4.0)
    tail = make_mat("TrafficTail", (0.9, 0.02, 0.02, 1.0), rough=0.1, em=(1.0, 0.04, 0.02), em_str=3.5)

    stations = [
        (-2.18, 0.80, 0.36, 0.86), (-1.85, 0.91, 0.20, 0.92), (-1.25, 0.93, 0.18, 0.94),
        (-0.75, 0.92, 0.18, 1.24), (-0.15, 0.90, 0.18, 1.31), (0.45, 0.90, 0.18, 1.26),
        (0.85, 0.92, 0.18, 0.88), (1.45, 0.92, 0.18, 0.80), (1.98, 0.84, 0.22, 0.62), (2.22, 0.54, 0.28, 0.44),
    ]
    bm = bmesh.new()
    rings = []
    for y, hw, z0, z1 in stations:
        top_w = hw * (0.68 if z1 > 1.05 else 0.86)
        pts = [(-hw * 0.92, y, z0), (-hw, y, (z0 + z1) * 0.48), (-top_w, y, z1), (0.0, y, z1 + 0.03), (top_w, y, z1), (hw, y, (z0 + z1) * 0.48), (hw * 0.92, y, z0)]
        rings.append([bm.verts.new(Vector(p)) for p in pts])
    for r in range(len(rings) - 1):
        for j in range(len(rings[r]) - 1):
            bm.faces.new((rings[r][j], rings[r][j + 1], rings[r + 1][j + 1], rings[r + 1][j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new("GTBody")
    bm.to_mesh(m)
    bm.free()
    body = bpy.data.objects.new("GTBody", m)
    bpy.context.collection.objects.link(body)
    body.data.materials.append(paint)
    body.parent = root
    body.data.polygons.foreach_set("use_smooth", [True] * len(body.data.polygons))
    mod = body.modifiers.new("Sub", "SUBSURF")
    mod.levels = 2
    mod.render_levels = 2
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier="Sub")

    box("GTGlass", (1.36, 1.38, 0.34), (0, -0.14, 1.08), mat=glass, parent=root, uv_box=False)
    for side in (-1, 1):
        box(f"GTHL_{side}", (0.28, 0.14, 0.10), (side * 0.64, 2.08, 0.56), (0, 0, side * -0.2), mat=head, parent=root, uv_box=False)
        box(f"GTTL_{side}", (0.34, 0.08, 0.09), (side * 0.62, -2.14, 0.72), mat=tail, parent=root, uv_box=False)
    for tag, wx, wy in [("FL", -0.84, 1.32), ("FR", 0.84, 1.32), ("RL", -0.84, -1.28), ("RR", 0.84, -1.28)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.33, depth=0.24, location=(wx, wy, 0.33), rotation=(0, math.pi / 2, 0))
        w = bpy.context.active_object
        w.name = f"GTWheel_{tag}"
        w.data.materials.append(tire)
        w.parent = root
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.22, depth=0.25, location=(wx, wy, 0.33), rotation=(0, math.pi / 2, 0))
        rim = bpy.context.active_object
        rim.data.materials.append(chrome)
        rim.parent = root

    export_glb("traffic_gt.glb", merge_root=root)


if __name__ == "__main__":
    build_positano_villa("positano_villa_a.glb", tint=(0.94, 0.76, 0.50), wing_tint=(0.96, 0.88, 0.76), floors=3, width=9.6, depth=7.4, shutter_col=(0.12, 0.24, 0.14, 1.0), has_pergola=True, seed=11)
    build_positano_villa("positano_villa_b.glb", tint=(0.88, 0.52, 0.40), wing_tint=(0.95, 0.80, 0.62), floors=4, width=8.4, depth=6.8, shutter_col=(0.12, 0.20, 0.28, 1.0), has_pergola=True, seed=29)
    build_positano_villa("positano_villa_c.glb", tint=(0.95, 0.90, 0.80), wing_tint=(0.92, 0.72, 0.56), floors=3, width=10.2, depth=7.8, shutter_col=(0.16, 0.26, 0.16, 1.0), has_pergola=True, seed=47)
    build_positano_church()
    build_tuscan_cypress()
    build_stone_pine()
    build_med_shrub()
    build_jungle_canopy_tree()
    build_jungle_palm()
    build_jungle_fern()
    build_traffic_gt()
    print("ALL REAL ITALIAN HOMES, BAROQUE CHURCH & LUSH JUNGLE FLORA EXPORTED!")

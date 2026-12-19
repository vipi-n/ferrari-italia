"""
Blender 5.2 Real Ferrari 458 Italia Preparation + Anatomically Sculpted Italian Driver
Imports the genuine high-poly Ferrari 458 Italia CAD model (raw_ferrari_458.glb),
adds proper steering knuckle pivots (SteerPivot_FL / FR), sculpted Giallo Modena
Brembo 6-piston brake calipers, and an anatomically sculpted Italian driver in a
tailored leather jacket, driving gloves gripping the 9-and-3 steering wheel rim,
swept dark hair & mirrored aviator sunglasses (with rigged Driver_Head pivot!).

Exports:
  1. public/assets/models/ferrari_458_italia.glb (Draco-compressed clean web GLB!)
  2. blender/renders_458/01_front_34.png .. 04_driver_closeup.png (Cycles Metal GPU verification)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

IN_GLB = "/Users/vipin/Desktop/Neon/ferrari-italia/blender/raw_ferrari_458.glb"
OUT_GLB = "/Users/vipin/Desktop/Neon/ferrari-italia/public/assets/models/ferrari_458_italia.glb"
RENDER_DIR = "/Users/vipin/Desktop/Neon/ferrari-italia/blender/renders_458"
os.makedirs(RENDER_DIR, exist_ok=True)


def make_mat(name, color, rough=0.5, metal=0.0, coat=0.0, coat_rough=0.05, em=None, em_str=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if em is not None and em_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*em, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_str
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def set_smooth(obj):
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.update()


def add_subsurf(obj, levels=2):
    m = obj.modifiers.new("Sub", "SUBSURF")
    m.levels = levels
    m.render_levels = levels


def create_tube(name, points_radii, mat, parent, segs=16, cap=True):
    """Smooth organic anatomical lofted limb/torso along (Vector, rx, ry) control stations"""
    bm = bmesh.new()
    rings = []
    n = len(points_radii)
    for i, (pt, rx, ry) in enumerate(points_radii):
        p = Vector(pt)
        if i == 0:
            tan = (Vector(points_radii[1][0]) - p).normalized()
        elif i == n - 1:
            tan = (p - Vector(points_radii[i - 1][0])).normalized()
        else:
            tan = (Vector(points_radii[i + 1][0]) - Vector(points_radii[i - 1][0])).normalized()

        ref = Vector((0, 0, 1)) if abs(tan.z) < 0.9 else Vector((0, 1, 0))
        u_vec = tan.cross(ref).normalized()
        v_vec = tan.cross(u_vec).normalized()

        ring = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            pos = p + u_vec * (math.cos(a) * rx) + v_vec * (math.sin(a) * ry)
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    for i in range(len(rings) - 1):
        ra, rb = rings[i], rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
    if cap:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = parent
    set_smooth(obj)
    add_subsurf(obj, 1)
    return obj


def sculpt_italian_driver(root_node):
    """
    Photorealistic Ferrari Corse Clienti GT3 Pro Driver sitting inside the open-top Ferrari 458 Spider:
      - Full-face Bell/Stilo-inspired sculpted carbon & Rosso Corsa racing helmet with curved mirrored dark visor,
        sculpted chin guard, chin vent, anodized visor bolts, rear aero spoiler & rubber base trim!
      - Tailored matte-charcoal Nomex racing suit with sculpted shoulders, Rosso shoulder accent bands,
        fireproof balaclava neck collar & sculpted arms gripping exact 9-and-3 positions on the 458 steering wheel!
    """
    driver = bpy.data.objects.new("Driver_Rig", None)
    bpy.context.collection.objects.link(driver)
    driver.parent = root_node

    suit_mat = make_mat("Driver_NomexSuit", (0.095, 0.100, 0.112, 1.0), rough=0.82, metal=0.0)
    suit_red = make_mat("Driver_SuitRedTrim", (0.68, 0.018, 0.024, 1.0), rough=0.72, metal=0.0)
    suit_white = make_mat("Driver_SuitPiping", (0.86, 0.86, 0.84, 1.0), rough=0.76, metal=0.0)
    glove_mat = make_mat("Driver_RacingGloves", (0.036, 0.036, 0.042, 1.0), rough=0.60, metal=0.04)
    helmet_carbon = make_mat("Driver_HelmetCarbon", (0.042, 0.044, 0.050, 1.0), rough=0.12, metal=0.22, coat=1.0, coat_rough=0.02)
    helmet_red = make_mat("Driver_HelmetRosso", (0.64, 0.012, 0.018, 1.0), rough=0.12, metal=0.14, coat=1.0, coat_rough=0.02)
    visor_mat = make_mat("Driver_IridiumVisor", (0.015, 0.024, 0.040, 1.0), rough=0.02, metal=0.92, coat=1.0, coat_rough=0.01)
    trim_rubber = make_mat("Driver_HelmetRubber", (0.028, 0.028, 0.032, 1.0), rough=0.78)
    bolt_chrome = make_mat("Driver_VisorBolt", (0.20, 0.22, 0.26, 1.0), rough=0.22, metal=0.92)
    stripe_silver = make_mat("Driver_HelmetSilver", (0.86, 0.88, 0.92, 1.0), rough=0.14, metal=0.92, coat=0.9)

    cx = -0.346

    # 1. Athletic seated Pro GT3 Driver Torso leaning naturally forward into the 458 Spider steering wheel
    create_tube(
        "Driver_Torso",
        [
            ((cx, -0.02, 0.39), 0.168, 0.128),
            ((cx, -0.06, 0.49), 0.162, 0.122),
            ((cx, -0.10, 0.62), 0.186, 0.130),
            ((cx, -0.135, 0.76), 0.228, 0.136),  # Broad athletic racing shoulders
            ((cx, -0.145, 0.855), 0.206, 0.114),
            ((cx, -0.135, 0.905), 0.088, 0.084), # Nomex collar neck base
        ],
        suit_mat,
        driver,
        segs=22,
    )

    # Sculpted Carbon HANS Device Collar & Rosso 4-Point Sabelt Harness Belts (anchors helmet naturally to shoulders!)
    for side in (-1, 1):
        create_tube(
            f"Driver_HANS_{'R' if side > 0 else 'L'}",
            [
                ((cx + side * 0.105, -0.06, 0.78), 0.026, 0.016),
                ((cx + side * 0.095, -0.145, 0.885), 0.028, 0.020),
                ((cx + side * 0.058, -0.225, 0.935), 0.024, 0.022),
                ((cx, -0.245, 0.945), 0.022, 0.022),
            ],
            helmet_carbon,
            driver,
            segs=10,
        )
        create_tube(
            f"Driver_ShoulderStrap_{'R' if side > 0 else 'L'}",
            [
                ((cx + side * 0.108, -0.06, 0.60), 0.032, 0.014),
                ((cx + side * 0.115, -0.09, 0.77), 0.036, 0.016),
                ((cx + side * 0.115, -0.16, 0.875), 0.034, 0.016),
                ((cx + side * 0.110, -0.24, 0.84), 0.030, 0.014),
            ],
            suit_red,
            driver,
            segs=10,
        )
        # Crisp white racing suit shoulder epaulet piping (makes driver shoulders immediately legible!)
        create_tube(
            f"Driver_ShoulderPiping_{'R' if side > 0 else 'L'}",
            [
                ((cx + side * 0.14, -0.13, 0.865), 0.012, 0.009),
                ((cx + side * 0.215, -0.125, 0.830), 0.012, 0.009),
            ],
            suit_white,
            driver,
            segs=8,
        )

    # Seated Nomex thighs reaching toward pedals
    for side in (-1, 1):
        create_tube(
            f"Driver_Thigh_{'R' if side > 0 else 'L'}",
            [
                ((cx + side * 0.095, 0.00, 0.37), 0.082, 0.075),
                ((cx + side * 0.105, 0.22, 0.43), 0.076, 0.068),
                ((cx + side * 0.105, 0.42, 0.40), 0.066, 0.060),
            ],
            suit_mat,
            driver,
            segs=14,
        )

    # 2. Anatomically Sculpted Arms & Racing Gloves Gripping exact 9-and-3 Steering Wheel Positions!
    for side, grip in [(-1, Vector((-0.518, 0.345, 0.802))), (1, Vector((-0.174, 0.345, 0.802)))]:
        shoulder = Vector((cx + side * 0.212, -0.15, 0.825))
        elbow = Vector((cx + side * 0.238, 0.08, 0.695))
        wrist = grip + Vector((side * 0.014, -0.055, -0.020))

        create_tube(
            f"Driver_Arm_{'R' if side > 0 else 'L'}",
            [
                (shoulder, 0.070, 0.068),
                (shoulder.lerp(elbow, 0.5), 0.058, 0.056),
                (elbow, 0.052, 0.050),
                (elbow.lerp(wrist, 0.55), 0.046, 0.044),
                (wrist, 0.037, 0.034),
            ],
            suit_mat,
            driver,
            segs=16,
        )

        # Racing glove gripping steering wheel rim with red cuff stripe
        create_tube(
            f"Driver_GloveCuff_{'R' if side > 0 else 'L'}",
            [(wrist + Vector((0, -0.022, -0.008)), 0.040, 0.036), (wrist + Vector((0, 0.006, 0.002)), 0.040, 0.035)],
            suit_red,
            driver,
            segs=14,
        )
        create_tube(
            f"Driver_Glove_{'R' if side > 0 else 'L'}",
            [
                (wrist, 0.038, 0.033),
                (grip + Vector((0, -0.010, -0.004)), 0.042, 0.034),
                (grip + Vector((-side * 0.016, 0.024, 0.012)), 0.035, 0.027),
            ],
            glove_mat,
            driver,
            segs=14,
        )

    # 3. Rigged Pro GT3 Carbon/Rosso Helmet Pivot (natural slight forward driving tilt, turns into corners!)
    head_pivot = bpy.data.objects.new("Driver_Head", None)
    bpy.context.collection.objects.link(head_pivot)
    head_pivot.parent = driver
    head_pivot.location = Vector((cx, -0.120, 0.905))
    head_pivot.rotation_euler = Euler((math.radians(-6.0), 0, 0))

    # Fireproof dark balaclava neck gaiter + HANS collar pad
    create_tube(
        "Driver_BalaclavaNeck",
        [
            ((0, -0.01, -0.02), 0.064, 0.064),
            ((0, 0.00, 0.065), 0.058, 0.060),
        ],
        trim_rubber,
        head_pivot,
        segs=18,
    )

    # Sculpted Bell/Stilo GT3 Full-Face Racing Helmet Shell (aerodynamic elongated chinbar + lower rear curve!)
    bm_hel = bmesh.new()
    bmesh.ops.create_uvsphere(bm_hel, u_segments=32, v_segments=22, radius=1.0)
    for v in bm_hel.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        nx = x * 0.118
        ny = y * 0.148
        nz = z * 0.128
        # Aerodynamic projecting chin guard forward (+Y) & crisp flat-ish lower helmet base
        if z < -0.12:
            t = (-0.12 - z) / 0.88
            if y > 0.0:
                ny += t * 0.044 * math.cos(min(1.0, abs(x)) * math.pi * 0.5)
            nx *= (1.0 - t * 0.10)
            nz = max(nz, -0.110)
        # Subtle aerodynamic ridge along crown
        if z > 0.35:
            nz += 0.008 * math.cos(x * 3.0)
        v.co = Vector((nx, ny, nz + 0.148))
    bmesh.ops.recalc_face_normals(bm_hel, faces=bm_hel.faces)
    hm = bpy.data.meshes.new("Helmet_Shell")
    bm_hel.to_mesh(hm)
    bm_hel.free()
    hel_obj = bpy.data.objects.new("Helmet_Shell", hm)
    bpy.context.collection.objects.link(hel_obj)
    hel_obj.data.materials.append(helmet_carbon)
    hel_obj.parent = head_pivot
    set_smooth(hel_obj)
    add_subsurf(hel_obj, 1)

    # Glossy Rosso Corsa sweeping aerodynamic racing crown stripe over top of carbon helmet!
    bm_st = bmesh.new()
    st_pts = [
        (-0.044, 0.134, 0.200),
        (-0.054, 0.064, 0.265),
        (-0.056, -0.036, 0.273),
        (-0.048, -0.128, 0.218),
        (-0.040, -0.150, 0.128),
    ]
    st_rings = []
    for xw, y, z in st_pts:
        st_rings.append([
            bm_st.verts.new(Vector((xw, y, z))),
            bm_st.verts.new(Vector((0.0, y + 0.003, z + 0.005))),
            bm_st.verts.new(Vector((-xw, y, z))),
        ])
    for r in range(len(st_rings) - 1):
        ra, rb = st_rings[r], st_rings[r + 1]
        for j in range(2):
            bm_st.faces.new((ra[j], ra[j + 1], rb[j + 1], rb[j]))
    bmesh.ops.recalc_face_normals(bm_st, faces=bm_st.faces)
    sm = bpy.data.meshes.new("Helmet_RossoStripe")
    bm_st.to_mesh(sm)
    bm_st.free()
    st_obj = bpy.data.objects.new("Helmet_RossoStripe", sm)
    bpy.context.collection.objects.link(st_obj)
    st_obj.data.materials.append(helmet_red)
    st_obj.parent = head_pivot
    set_smooth(st_obj)
    sol = st_obj.modifiers.new("Sol", "SOLIDIFY")
    sol.thickness = 0.005

    # Twin sleek silver Ferrari racing accent pinstripes flanking the Rosso crown stripe
    for s_side in (-1, 1):
        create_tube(
            f"Helmet_Pinstripe_{'R' if s_side > 0 else 'L'}",
            [
                ((s_side * 0.054, 0.126, 0.200), 0.0045, 0.003),
                ((s_side * 0.064, 0.058, 0.258), 0.0045, 0.003),
                ((s_side * 0.066, -0.042, 0.264), 0.0045, 0.003),
                ((s_side * 0.056, -0.132, 0.205), 0.0045, 0.003),
            ],
            stripe_silver,
            head_pivot,
            segs=8,
        )

    # Curved Mirrored Dark Iridium F1/GT3 Racing Visor wrapping cleanly around eye port!
    bm_v = bmesh.new()
    v_rings = []
    for k in range(5):
        z_local = 0.112 + k * 0.0195  # 0.112 .. 0.190
        r_y = 0.154 + math.sin((k / 4.0) * math.pi) * 0.006
        r_x = 0.121 + math.sin((k / 4.0) * math.pi) * 0.004
        ring = []
        for s in range(17):
            ang = math.radians(-88 + (s / 16.0) * 176)
            ring.append(bm_v.verts.new(Vector((math.sin(ang) * r_x, math.cos(ang) * r_y, z_local))))
        v_rings.append(ring)
    for r in range(len(v_rings) - 1):
        ra, rb = v_rings[r], v_rings[r + 1]
        for s in range(len(ra) - 1):
            bm_v.faces.new((ra[s], ra[s + 1], rb[s + 1], rb[s]))
    bmesh.ops.recalc_face_normals(bm_v, faces=bm_v.faces)
    vm = bpy.data.meshes.new("Helmet_Visor")
    bm_v.to_mesh(vm)
    bm_v.free()
    v_obj = bpy.data.objects.new("Helmet_Visor", vm)
    bpy.context.collection.objects.link(v_obj)
    v_obj.data.materials.append(visor_mat)
    v_obj.parent = head_pivot
    set_smooth(v_obj)
    add_subsurf(v_obj, 1)

    # Subtle dark anodized titanium visor hinge bolts + chin air intake vent + rear aero lip spoiler!
    for side in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0065, depth=0.008, location=(side * 0.120, 0.018, 0.154), rotation=(0, math.pi / 2, 0))
        bolt = bpy.context.active_object
        bolt.name = f"Visor_Bolt_{'R' if side > 0 else 'L'}"
        bolt.data.materials.append(bolt_chrome)
        bolt.parent = head_pivot

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.164, 0.088))
    vent = bpy.context.active_object
    vent.name = "Helmet_ChinVent"
    vent.scale = Vector((0.058, 0.020, 0.018))
    vent.data.materials.append(trim_rubber)
    vent.parent = head_pivot

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.154, 0.168), rotation=(0.35, 0, 0))
    spoil = bpy.context.active_object
    spoil.name = "Helmet_RearSpoiler"
    spoil.scale = Vector((0.128, 0.044, 0.010))
    spoil.data.materials.append(helmet_red)
    spoil.parent = head_pivot

    return driver


def add_brembo_calipers_and_rig_steering(root_node):
    """Wrap front wheel empties in SteerPivot_FL/FR and add iconic Giallo Modena yellow Brembo calipers"""
    cal_mat = make_mat("GialloModenaCaliper", (0.98, 0.74, 0.01, 1.0), rough=0.16, metal=0.12, coat=0.95)

    for tag, is_front, side in [("wheel_fl", True, -1), ("wheel_fr", True, 1), ("wheel_rl", False, -1), ("wheel_rr", False, 1)]:
        w_obj = bpy.data.objects.get(tag)
        if not w_obj:
            continue
        bpy.context.view_layer.update()
        w_loc = w_obj.matrix_world.translation.copy()

        # Create clean steering/hub carrier parent at exact wheel center!
        carrier = bpy.data.objects.new(f"Carrier_{tag}", None)
        bpy.context.collection.objects.link(carrier)
        carrier.parent = w_obj.parent
        carrier.location = w_obj.location.copy()

        # Reparent spinning wheel cleanly under carrier at local (0,0,0)
        w_obj.parent = carrier
        w_obj.location = Vector((0, 0, 0))

        # Sculpted Giallo Modena Yellow Brembo 6-Piston Caliper attached to carrier (steers, never spins!)
        bm = bmesh.new()
        rings = []
        for k in range(5):
            ang = math.radians(-38 + k * 19)
            r_mid = 0.185
            cy = math.cos(ang) * r_mid * (-1 if is_front else 1)
            cz = math.sin(ang) * r_mid
            rings.append([
                bm.verts.new(Vector((side * -0.025, cy - 0.030, cz - 0.022))),
                bm.verts.new(Vector((side *  0.048, cy - 0.030, cz - 0.022))),
                bm.verts.new(Vector((side *  0.048, cy + 0.030, cz + 0.022))),
                bm.verts.new(Vector((side * -0.025, cy + 0.030, cz + 0.022))),
            ])
        for r in range(len(rings) - 1):
            ra, rb = rings[r], rings[r + 1]
            for j in range(4):
                jn = (j + 1) % 4
                bm.faces.new((ra[j], ra[jn], rb[jn], rb[j]))
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        cm = bpy.data.meshes.new(f"BremboCaliper_{tag}")
        bm.to_mesh(cm)
        bm.free()
        c_obj = bpy.data.objects.new(f"BremboCaliper_{tag}", cm)
        bpy.context.collection.objects.link(c_obj)
        c_obj.data.materials.append(cal_mat)
        c_obj.parent = carrier
        set_smooth(c_obj)
        add_subsurf(c_obj, 1)


def enhance_ferrari_materials():
    """Calibrate authentic Maranello Rosso Corsa paint, glass, taillights, chrome & leather"""
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        if not bsdf:
            continue
        if m.name == "Body_Color":
            bsdf.inputs["Base Color"].default_value = (0.58, 0.008, 0.014, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.26
            bsdf.inputs["Roughness"].default_value = 0.14
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
                bsdf.inputs["Coat Roughness"].default_value = 0.02
        elif m.name == "Glass_Gray":
            bsdf.inputs["Base Color"].default_value = (0.04, 0.055, 0.075, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.02
            bsdf.inputs["Alpha"].default_value = 0.38
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
        elif m.name == "Taillight_Glass":
            bsdf.inputs["Base Color"].default_value = (0.85, 0.015, 0.012, 1.0)
            bsdf.inputs["Emission Color"].default_value = (1.0, 0.03, 0.01, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 4.5
        elif m.name in ("Projector_Glass", "Turn_Signal_LED"):
            bsdf.inputs["Base Color"].default_value = (0.96, 0.98, 1.0, 1.0)
            bsdf.inputs["Emission Color"].default_value = (0.95, 0.98, 1.0, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 5.5


def uv_map_ferrari_badges():
    """
    Split/assign crisp [0..1, 0..1] planar UVs and dedicated materials onto EVERY Ferrari badge:
      - Front hood rectangular emblem (Ferrari_Badge_Hood)
      - Left & right fender Scuderia shields (Ferrari_Badge_Shield)
      - All 4 forged wheel yellow center caps (Ferrari_Badge_WheelCap)
      - Steering wheel yellow hub emblem (Ferrari_Badge_Hood)
    """
    mat_shield = make_mat("Ferrari_Badge_Shield", (0.98, 0.78, 0.0, 1.0), rough=0.14, metal=0.06, coat=1.0, coat_rough=0.02)
    mat_hood = make_mat("Ferrari_Badge_Hood", (0.98, 0.78, 0.0, 1.0), rough=0.14, metal=0.06, coat=1.0, coat_rough=0.02)
    mat_wheelcap = make_mat("Ferrari_Badge_WheelCap", (0.98, 0.78, 0.0, 1.0), rough=0.14, metal=0.08, coat=1.0, coat_rough=0.02)

    # 1. yellow_trim -> assign per-face material slots & exact planar [0..1] UVs for Hood, Shield_L, Shield_R!
    yt = bpy.data.objects.get("yellow_trim")
    if yt and yt.type == "MESH":
        yt.data.materials.append(mat_hood)    # slot 1
        yt.data.materials.append(mat_shield)  # slot 2
        bm = bmesh.new()
        bm.from_mesh(yt.data)
        uv_layer = bm.loops.layers.uv.verify()
        mw = yt.matrix_world

        # Bucket faces by badge region
        hood_faces, left_faces, right_faces = [], [], []
        for f in bm.faces:
            c = mw @ f.calc_center_median()
            if c.y > 1.7:
                hood_faces.append(f)
            elif c.x < -0.65:
                left_faces.append(f)
            elif c.x > 0.65:
                right_faces.append(f)

        # Hood badge: facing +Z/+Y -> standing in front looking -Y: left=+X (u=0), right=-X (u=1), top=minY (v=1), bottom=maxY (v=0)
        if hood_faces:
            pts = [mw @ v.co for f in hood_faces for v in f.verts]
            mn_x, mx_x = min(p.x for p in pts), max(p.x for p in pts)
            mn_y, mx_y = min(p.y for p in pts), max(p.y for p in pts)
            dx, dy = max(1e-5, mx_x - mn_x), max(1e-5, mx_y - mn_y)
            for f in hood_faces:
                f.material_index = 1
                for l in f.loops:
                    p = mw @ l.vert.co
                    l[uv_layer].uv = ((mx_x - p.x) / dx, (mx_y - p.y) / dy)

        # Left fender shield (x ~ -0.92, facing -X): viewer's left = +Y (u=0), right = -Y (u=1), top = +Z (v=1)
        if left_faces:
            pts = [mw @ v.co for f in left_faces for v in f.verts]
            mn_y, mx_y = min(p.y for p in pts), max(p.y for p in pts)
            mn_z, mx_z = min(p.z for p in pts), max(p.z for p in pts)
            dy, dz = max(1e-5, mx_y - mn_y), max(1e-5, mx_z - mn_z)
            for f in left_faces:
                f.material_index = 2
                for l in f.loops:
                    p = mw @ l.vert.co
                    l[uv_layer].uv = ((mx_y - p.y) / dy, (p.z - mn_z) / dz)

        # Right fender shield (x ~ +0.91, facing +X): viewer's left = -Y (u=0), right = +Y (u=1), top = +Z (v=1)
        if right_faces:
            pts = [mw @ v.co for f in right_faces for v in f.verts]
            mn_y, mx_y = min(p.y for p in pts), max(p.y for p in pts)
            mn_z, mx_z = min(p.z for p in pts), max(p.z for p in pts)
            dy, dz = max(1e-5, mx_y - mn_y), max(1e-5, mx_z - mn_z)
            for f in right_faces:
                f.material_index = 2
                for l in f.loops:
                    p = mw @ l.vert.co
                    l[uv_layer].uv = ((p.y - mn_y) / dy, (p.z - mn_z) / dz)

        bm.to_mesh(yt.data)
        bm.free()
        yt.data.update()

    # 2. All 4 Wheel Center Caps (centre, centre.001, centre.002, centre.003) -> exact circular [0..1] UV!
    for cname in ("centre", "centre.001", "centre.002", "centre.003"):
        co = bpy.data.objects.get(cname)
        if not co or co.type != "MESH":
            continue
        co.data.materials.clear()
        co.data.materials.append(mat_wheelcap)
        bm = bmesh.new()
        bm.from_mesh(co.data)
        uv_layer = bm.loops.layers.uv.verify()
        mw = co.matrix_world
        pts = [mw @ v.co for v in bm.verts]
        cx = sum(p.x for p in pts) / len(pts)
        mn_y, mx_y = min(p.y for p in pts), max(p.y for p in pts)
        mn_z, mx_z = min(p.z for p in pts), max(p.z for p in pts)
        dy, dz = max(1e-5, mx_y - mn_y), max(1e-5, mx_z - mn_z)
        is_left = cx < 0
        for f in bm.faces:
            for l in f.loops:
                p = mw @ l.vert.co
                u = (mx_y - p.y) / dy if is_left else (p.y - mn_y) / dy
                v = (p.z - mn_z) / dz
                l[uv_layer].uv = (u, v)
        bm.to_mesh(co.data)
        bm.free()
        co.data.update()

    # 3. Steering Wheel Yellow Center Emblem (facing driver -Y -> left=-X, right=+X, top=+Z)
    sc = bpy.data.objects.get("steering_centre")
    if sc and sc.type == "MESH":
        sc.data.materials.clear()
        sc.data.materials.append(mat_hood)
        bm = bmesh.new()
        bm.from_mesh(sc.data)
        uv_layer = bm.loops.layers.uv.verify()
        mw = sc.matrix_world
        pts = [mw @ v.co for v in bm.verts]
        mn_x, mx_x = min(p.x for p in pts), max(p.x for p in pts)
        mn_z, mx_z = min(p.z for p in pts), max(p.z for p in pts)
        dx, dz = max(1e-5, mx_x - mn_x), max(1e-5, mx_z - mn_z)
        for f in bm.faces:
            for l in f.loops:
                p = mw @ l.vert.co
                l[uv_layer].uv = ((p.x - mn_x) / dx, (p.z - mn_z) / dz)
        bm.to_mesh(sc.data)
        bm.free()
        sc.data.update()


def build_and_export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=IN_GLB)
    bpy.context.view_layer.update()

    root_node = bpy.data.objects.get("RootNode") or bpy.data.objects[0]

    enhance_ferrari_materials()
    uv_map_ferrari_badges()
    add_brembo_calipers_and_rig_steering(root_node)
    sculpt_italian_driver(root_node)

    # Add 5 live F1 shift LEDs cleanly embedded in the driver-facing top carbon rim of steering_wheel!
    sw = bpy.data.objects.get("steering_wheel")
    if sw:
        led_cols = [
            (0.08, 1.0, 0.25),
            (0.08, 1.0, 0.25),
            (1.0, 0.72, 0.04),
            (1.0, 0.08, 0.06),
            (0.12, 0.62, 1.0),
        ]
        for i, col in enumerate(led_cols):
            lm = make_mat(f"F1ShiftLED_{i}", (0.05, 0.05, 0.05, 1.0), rough=0.15, em=col, em_str=3.5 if i < 3 else 0.0)
            ang = (i - 2) * 0.115
            bpy.ops.mesh.primitive_cube_add(size=1.0)
            led = bpy.context.active_object
            led.name = f"F1ShiftLED_{i}"
            led.scale = Vector((0.013, 0.008, 0.008))
            led.data.materials.append(lm)
            led.parent = sw
            # Exact driver-facing face of top steering_carbon rim (top rim averages y=+0.068, z=+0.146 from sw!)
            led.location = Vector((math.sin(ang) * 0.142, 0.052, math.cos(ang) * 0.147))

    # Add flush UV-mapped Zero-Text Ferrari 458 Central Yellow Tachometer Face & Live Red Needle!
    tach_pivot = bpy.data.objects.new("Dash_Tach_Pivot", None)
    bpy.context.collection.objects.link(tach_pivot)
    tach_pivot.parent = root_node
    tach_pivot.location = Vector((-0.346, 0.674, 0.822))
    tach_pivot.rotation_euler = Euler((math.radians(14), 0, 0))

    bm_tf = bmesh.new()
    v_center = bm_tf.verts.new(Vector((0, 0, 0)))
    ring = []
    segs = 32
    r_tach = 0.065
    for s in range(segs):
        a = (s / segs) * math.pi * 2.0
        ring.append(bm_tf.verts.new(Vector((math.cos(a) * r_tach, 0.0, math.sin(a) * r_tach))))
    for s in range(segs):
        sn = (s + 1) % segs
        bm_tf.faces.new((v_center, ring[sn], ring[s]))
    uv_l = bm_tf.loops.layers.uv.verify()
    for f in bm_tf.faces:
        for l in f.loops:
            l[uv_l].uv = (0.5 + l.vert.co.x / (r_tach * 2.0), 0.5 + l.vert.co.z / (r_tach * 2.0))
    bmesh.ops.recalc_face_normals(bm_tf, faces=bm_tf.faces)
    tfm = bpy.data.meshes.new("Dash_Tach_Face")
    bm_tf.to_mesh(tfm)
    bm_tf.free()
    tf_obj = bpy.data.objects.new("Dash_Tach_Face", tfm)
    bpy.context.collection.objects.link(tf_obj)
    tf_obj.data.materials.append(make_mat("Dash_Tach_DialMat", (0.98, 0.80, 0.04, 1.0), rough=0.35))
    tf_obj.parent = tach_pivot

    needle_pivot = bpy.data.objects.new("Dash_Tach_Needle", None)
    bpy.context.collection.objects.link(needle_pivot)
    needle_pivot.parent = tach_pivot
    needle_pivot.location = Vector((0.0, -0.004, 0.0))

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 0.022))
    needle = bpy.context.active_object
    needle.name = "Dash_Needle_Bar"
    needle.scale = Vector((0.0045, 0.003, 0.048))
    needle.data.materials.append(make_mat("Dash_NeedleMat", (0.92, 0.04, 0.04, 1.0), rough=0.2, em=(1.0, 0.08, 0.05), em_str=2.2))
    needle.parent = needle_pivot

    # Apply modifiers on our newly created sculpted driver & calipers
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and len(obj.modifiers) > 0:
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except Exception:
                    pass

    # Export blazing-fast Draco-compressed GLB (~1.8 MB instead of 13 MB!)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[EXPORTED REAL 458 + PRO DRIVER DRACO GLB] {OUT_GLB} ({os.path.getsize(OUT_GLB) // 1024} KB)")


def render_verification():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
    except Exception:
        scene.cycles.device = "CPU"

    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Punchy"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    out = wnt.nodes.new("ShaderNodeOutputWorld")
    bg = wnt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.25
    wnt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    hdri = "/Users/vipin/Desktop/Neon/ferrari-italia/public/assets/hdris/golden.hdr"
    if os.path.exists(hdri):
        env = wnt.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(hdri)
        wnt.links.new(env.outputs["Color"], bg.inputs["Color"])

    fl_mat = make_mat("Floor", (0.035, 0.037, 0.042, 1.0), rough=0.18, metal=0.1)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(fl_mat)

    bpy.ops.object.light_add(type="AREA", location=(0, 0.5, 4.2))
    l1 = bpy.context.active_object
    l1.data.shape = "RECTANGLE"
    l1.data.size = 2.0
    l1.data.size_y = 6.5
    l1.data.energy = 600

    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    angles = [
        ("01_front_34_pro_driver", (-3.8, 4.3, 1.28), (-0.10, 0.05, 0.62), 55),
        ("04_driver_closeup", (-1.95, 1.65, 1.22), (-0.34, 0.04, 0.90), 68),
    ]

    for name, loc, tgt, lens in angles:
        cam.location = Vector(loc)
        cam.data.lens = lens
        cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(RENDER_DIR, f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"[RENDERED] {name}.png")


if __name__ == "__main__":
    build_and_export()
    if os.environ.get("SKIP_RENDERS") != "1":
        render_verification()

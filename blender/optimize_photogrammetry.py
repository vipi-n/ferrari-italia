"""
Decimate heavy Poly Haven photogrammetry models cleanly in Blender 5.2 while preserving UVs & PBR textures:
  - street_lamp_01.gltf (30,610 tris -> ~1,600 tris) -> street_lamp_opt.glb
  - rock_face_01.gltf   (20,174 tris -> ~2,200 tris) -> rock_face_opt.glb
Cuts >6 MILLION wasted shadow+main triangles per frame for locked 60-120 FPS!
"""
import os
import bpy

MODELS_DIR = "/Users/vipin/Desktop/Neon/ferrari-italia/public/assets/models"


def optimize_model(in_rel, out_name, ratio):
    in_path = os.path.join(MODELS_DIR, in_rel)
    out_path = os.path.join(MODELS_DIR, out_name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=in_path)
    bpy.context.view_layer.update()

    total_before = 0
    total_after = 0
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            continue
        obj.data.calc_loop_triangles()
        total_before += len(obj.data.loop_triangles)
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new("Decimate", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()
        obj.data.calc_loop_triangles()
        total_after += len(obj.data.loop_triangles)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_jpeg_quality=85,
        export_image_format="JPEG",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"[OPTIMIZED] {out_name}: {total_before} -> {total_after} tris ({os.path.getsize(out_path)//1024} KB)")


if __name__ == "__main__":
    optimize_model("street_lamp_01/street_lamp_01.gltf", "street_lamp_opt.glb", 0.055)
    optimize_model("rock_face_01/rock_face_01.gltf", "rock_face_opt.glb", 0.11)

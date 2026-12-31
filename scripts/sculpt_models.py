"""Build stylized hero and foe meshes for Vex & Bram and export GLB parts."""
import math
import os
import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "models")
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def skin_mesh(name, joints, edges, radii, subdiv=2):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(joints, edges, [])
    mesh.update()
    mesh.name = name
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mod = obj.modifiers.new("Skin", "SKIN")
    mod.use_smooth_shade = True
    skin = mesh.skin_vertices[0].data
    for i, radius in enumerate(radii):
        skin[i].radius = (radius, radius)
        if i == 0:
            skin[i].use_root = True
    sub = obj.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = subdiv
    sub.render_levels = subdiv
    bpy.ops.object.modifier_apply(modifier="Skin")
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    bpy.ops.object.shade_smooth()
    obj.select_set(False)
    return obj


def sphere(name, loc, scale, segs=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=max(8, segs // 2), location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    return obj


def cone(name, loc, scale, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=10, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    return obj


def box(name, loc, scale, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    return obj


def join(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name
    objects[0].data.name = name
    return objects[0]


def export_selected(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
    )


def vex():
    reset()
    torso = skin_mesh(
        "torso",
        [
            (0, 0, 8.2),
            (0, 0.2, 12.4),
            (0, 0.15, 16.6),
            (0, 0.05, 20.4),
            (0, 0.0, 23.6),
            (0, 0.1, 26.2),
        ],
        [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5)],
        [2.15, 2.35, 2.05, 2.45, 2.7, 1.35],
        2,
    )
    head = skin_mesh(
        "head",
        [(0, 0.2, 28.6), (0, 0.35, 31.4), (0, 0.15, 34.2), (0, -0.1, 36.0)],
        [(0, 1), (1, 2), (2, 3)],
        [1.15, 2.55, 2.35, 1.15],
        2,
    )
    jaw = sphere("jaw", (0, 1.55, 30.4), (1.35, 1.55, 1.15), 14)
    nose = sphere("nose", (0, 2.55, 31.7), (0.38, 0.72, 0.42), 10)
    head = join("head", [head, jaw, nose])
    hair_bits = [
        cone("h1", (-0.2, -0.4, 38.6), (1.15, 1.15, 3.4), (0.15, 0, 0.18)),
        cone("h2", (-2.3, -0.2, 35.4), (0.7, 0.7, 2.6), (0.1, 0, 0.7)),
        cone("h3", (2.15, -0.3, 35.5), (0.65, 0.65, 2.4), (0.1, 0, -0.65)),
        cone("h4", (0.1, -2.4, 33.8), (1.05, 0.85, 3.1), (0.85, 0, 0)),
        cone("h5", (0.0, -2.7, 29.6), (0.7, 0.55, 2.8), (1.15, 0, 0)),
        cone("h6", (1.3, 0.9, 36.2), (0.45, 0.4, 1.8), (-0.55, 0, -0.2)),
    ]
    hair = join("hair", hair_bits)
    arm = skin_mesh(
        "arm",
        [(0, 0, 0), (0, 0.1, -3.4), (0, 0.15, -6.6), (0, 0.2, -8.6)],
        [(0, 1), (1, 2), (2, 3)],
        [1.15, 0.95, 0.82, 0.95],
        2,
    )
    leg = skin_mesh(
        "leg",
        [(0, 0, 0), (0, 0.05, -3.6), (0, 0.1, -7.2), (0, 0.35, -9.4)],
        [(0, 1), (1, 2), (2, 3)],
        [1.2, 1.05, 0.95, 1.15],
        2,
    )
    boot = skin_mesh(
        "boot",
        [(0, 0.1, 0), (0, 0.7, -1.3), (0, 1.5, -1.7)],
        [(0, 1), (1, 2)],
        [1.15, 1.05, 0.7],
        1,
    )
    pauldron = sphere("pauldron", (0, 0, 0), (1.7, 1.35, 1.55), 14)
    export_selected(os.path.join(OUT, "vex.glb"), [torso, head, hair, arm, leg, boot, pauldron])


def bram():
    reset()
    torso = skin_mesh(
        "torso",
        [
            (0, 0, 7.6),
            (0, 0.15, 11.2),
            (0, 0.1, 14.8),
            (0, 0.05, 18.2),
            (0, 0.0, 21.4),
            (0, 0.05, 24.0),
        ],
        [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5)],
        [4.6, 5.1, 4.8, 5.4, 5.8, 2.4],
        2,
    )
    back = box("back", (0, -3.6, 15.4), (4.6, 0.7, 5.4))
    torso = join("torso", [torso, back])
    helm = skin_mesh(
        "helm",
        [(0, 0, 29.2), (0, 0.1, 32.0), (0, 0, 34.8), (0, -0.1, 36.6)],
        [(0, 1), (1, 2), (2, 3)],
        [3.3, 3.6, 3.1, 1.4],
        2,
    )
    brim = box("brim", (0, 2.6, 32.4), (4.4, 1.3, 0.45))
    crest = box("crest", (0, -0.2, 38.4), (0.45, 2.6, 2.2))
    helm = join("helm", [helm, brim, crest])
    arm = skin_mesh(
        "arm",
        [(0, 0, 0), (0, 0.1, -3.2), (0, 0.1, -6.4), (0, 0.15, -8.4)],
        [(0, 1), (1, 2), (2, 3)],
        [2.15, 1.85, 1.7, 1.85],
        2,
    )
    leg = skin_mesh(
        "leg",
        [(0, 0, 0), (0, 0.05, -3.4), (0, 0.1, -6.8), (0, 0.3, -9.0)],
        [(0, 1), (1, 2), (2, 3)],
        [2.35, 2.05, 1.9, 2.15],
        2,
    )
    boot = skin_mesh(
        "boot",
        [(0, 0.1, 0), (0, 0.8, -1.4), (0, 1.7, -1.8)],
        [(0, 1), (1, 2)],
        [2.05, 1.85, 1.15],
        1,
    )
    pauldron = sphere("pauldron", (0, 0, 0), (3.3, 2.4, 2.8), 14)
    cape = box("cape", (0, 0, 0), (6.4, 0.28, 8.2))
    cape.name = "cape"
    cape.data.name = "cape"
    # taper the cape by moving bottom verts
    mesh = cape.data
    for v in mesh.vertices:
        if v.co.z < 0:
            v.co.x *= 1.18
            v.co.y *= 1.4
    mesh.update()
    export_selected(os.path.join(OUT, "bram.glb"), [torso, helm, arm, leg, boot, pauldron, cape])


def foe(name, joints, edges, radii, extras):
    reset()
    body = skin_mesh("body", joints, edges, radii, 2)
    parts = [body]
    for extra in extras:
        parts.append(extra())
    export_selected(os.path.join(OUT, f"{name}.glb"), parts)


def foes():
    foe(
        "ashWretch",
        [
            (0, 0.2, 3.2),
            (0.3, 1.0, 8.4),
            (0.7, 2.2, 13.6),
            (1.1, 2.8, 18.2),
            (1.3, 2.0, 22.4),
            (-4.6, 1.4, 12.2),
            (-6.4, 2.2, 7.4),
            (5.2, 1.6, 12.0),
            (7.2, 2.6, 7.2),
            (-2.2, 0.2, 1.2),
            (2.6, 0.3, 1.1),
        ],
        [(0, 1), (1, 2), (2, 3), (3, 4), (2, 5), (5, 6), (2, 7), (7, 8), (0, 9), (0, 10)],
        [2.6, 3.4, 3.6, 3.2, 2.5, 1.3, 1.1, 1.3, 1.1, 1.4, 1.4],
        [
            lambda: cone("hornL", (-2.4, 0.6, 25.6), (0.65, 0.65, 3.8), (0.35, 0, 0.65)),
            lambda: cone("hornR", (3.8, 0.4, 25.0), (0.65, 0.65, 3.6), (0.35, 0, -0.7)),
        ],
    )
    foe(
        "kilnSpitter",
        [
            (0, 0, 3.4),
            (0, 0.2, 8.6),
            (0, 0.3, 13.8),
            (0, 0.2, 18.6),
            (0, 0.5, 22.4),
            (-4.8, 0.2, 8.2),
            (4.8, 0.2, 8.2),
            (-3.4, 0.1, 2.2),
            (3.4, 0.1, 2.2),
        ],
        [(0, 1), (1, 2), (2, 3), (3, 4), (1, 5), (1, 6), (0, 7), (0, 8)],
        [4.6, 6.2, 5.6, 4.4, 3.0, 1.8, 1.8, 1.7, 1.7],
        [lambda: cone("snout", (0, 6.2, 19.6), (1.2, 1.2, 4.0), (1.35, 0, 0))],
    )
    foe(
        "armored",
        [
            (0, 0, 4.2),
            (0, 0.1, 10.4),
            (0, 0.05, 16.2),
            (0, 0, 21.4),
            (0, 0.1, 25.6),
            (-4.4, 0.1, 16.4),
            (-5.2, 0.2, 10.2),
            (4.4, 0.1, 16.4),
            (5.2, 0.2, 10.2),
            (-2.4, 0.1, 2.0),
            (2.4, 0.1, 2.0),
        ],
        [(0, 1), (1, 2), (2, 3), (3, 4), (2, 5), (5, 6), (2, 7), (7, 8), (0, 9), (0, 10)],
        [3.4, 4.2, 4.4, 3.6, 2.6, 1.7, 1.5, 1.7, 1.5, 1.8, 1.8],
        [],
    )
    foe(
        "wisp",
        [
            (0, 0, 5.2),
            (0, 0.1, 11.4),
            (0, 0, 17.6),
            (0, 0.05, 23.4),
            (0, 0, 28.2),
            (-3.6, 0.2, 16.4),
            (3.6, 0.2, 16.4),
            (-1.8, 0, 2.4),
            (1.8, 0, 2.4),
        ],
        [(0, 1), (1, 2), (2, 3), (3, 4), (2, 5), (2, 6), (0, 7), (0, 8)],
        [1.8, 2.5, 2.6, 2.4, 1.7, 1.1, 1.1, 1.2, 1.2],
        [],
    )
    foe(
        "boss",
        [
            (0, 0, 5.4),
            (0, 0.2, 11.6),
            (0, 0.1, 17.8),
            (0, 0, 23.6),
            (0, 0.1, 28.4),
            (-8.4, 0.2, 17.2),
            (-10.2, 0.3, 9.4),
            (8.4, 0.2, 17.2),
            (10.2, 0.3, 9.4),
            (-4.6, 0.1, 2.4),
            (4.6, 0.1, 2.4),
        ],
        [(0, 1), (1, 2), (2, 3), (3, 4), (2, 5), (5, 6), (2, 7), (7, 8), (0, 9), (0, 10)],
        [7.2, 9.4, 9.8, 8.2, 5.4, 3.2, 2.8, 3.2, 2.8, 3.4, 3.4],
        [],
    )


if __name__ == "__main__":
    vex()
    bram()
    foes()
    print("exported", OUT)

"""
NetWorld: Realistic Sculpted Human Avatar Generator v2 (Blender 5.3)
====================================================================
Seamless anatomical proportions (~1.78m, 7.5 heads tall) with:
- Zero pinched joint eggs (high-segment open-ended lofted limbs + flush knee/elbow/shoulder joints)
- Flush tailored jacket lapels & crisp visible V-neck shirt collar
- Sleek minimalist leather sneakers with contoured soles (zero overhang)
- Calm realistic almond eyes with upper eyelids, sculpted jawline, nose & layered hair
- Named anatomical pivot hierarchy for natural 60 FPS joint animation
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "client", "public", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.55, metallic=0.0, coat=0.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if coat > 0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    return m


def make_pivot(name, loc=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = loc
    bpy.context.collection.objects.link(emp)
    if parent:
        emp.parent = parent
    return emp


def loft_tube(name, slices, segs=24, mat=None, parent=None, cap_bottom=False, cap_top=False, local_origin=(0, 0, 0)):
    """High-segment smooth lofted tube WITHOUT Catmull-Clark cap pinching!"""
    bm = bmesh.new()
    rings = []
    ox, oy, oz = local_origin
    for sl in slices:
        cx, cy, cz, rx, ry = sl[0], sl[1], sl[2], sl[3], sl[4]
        ring_v = []
        for i in range(segs):
            a = (i / segs) * 2.0 * math.pi
            x = cx + math.cos(a) * rx - ox
            y = cy + math.sin(a) * ry - oy
            z = cz - oz
            ring_v.append(bm.verts.new((x, y, z)))
        rings.append(ring_v)

    for r in range(len(rings) - 1):
        r0, r1 = rings[r], rings[r + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    if cap_bottom:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top:
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    if mat:
        obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def add_ellipsoid(name, radius, scale, loc, rot=(0, 0, 0), segs=20, rings=14, mat=None, parent=None, pinch_jaw=False):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if pinch_jaw:
            nz = z / radius
            if nz < -0.10:
                t = min(1.0, (-0.10 - nz) / 0.90)
                x *= 1.0 - 0.34 * t
                if y < 0:
                    y *= 1.0 + 0.04 * t
                    y -= 0.010 * t
                else:
                    y *= 1.0 - 0.34 * t
            if -0.1 < nz < 0.32 and y < -0.35 * radius:
                y *= 0.94
        v.co = Vector((x * scale[0], y * scale[1], z * scale[2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_box(name, sx, sy, sz, loc, rot=(0, 0, 0), mat=None, parent=None, bev=0.008, segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    if mat:
        obj.data.materials.append(mat)
    if bev > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bev
        mod.segments = segs
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_human_avatar():
    clear_scene()

    m_skin = make_mat("Skin", (0.76, 0.56, 0.43), roughness=0.52)
    m_hair = make_mat("Hair", (0.12, 0.085, 0.065), roughness=0.68, metallic=0.04)
    m_eye_white = make_mat("EyeWhite", (0.91, 0.90, 0.88), roughness=0.16, coat=0.5)
    m_iris = make_mat("EyeIris", (0.14, 0.095, 0.07), roughness=0.08, coat=0.8)
    m_lips = make_mat("Lips", (0.58, 0.36, 0.32), roughness=0.46)
    m_jacket = make_mat("Jacket", (0.16, 0.21, 0.27), roughness=0.86)
    m_shirt = make_mat("Shirt", (0.92, 0.91, 0.88), roughness=0.78)
    m_trousers = make_mat("Trousers", (0.11, 0.13, 0.16), roughness=0.88)
    m_belt = make_mat("Belt", (0.15, 0.095, 0.06), roughness=0.42)
    m_buckle = make_mat("Buckle", (0.74, 0.62, 0.42), roughness=0.25, metallic=0.92)
    m_shoes = make_mat("Shoes", (0.18, 0.12, 0.085), roughness=0.38, coat=0.22)
    m_sole = make_mat("Sole", (0.86, 0.84, 0.80), roughness=0.66)

    root = make_pivot("AvatarRoot", (0, 0, 0))
    hips = make_pivot("Hips", (0, 0, 0.96), parent=root)

    # --- Pelvis & Trousers Top ---
    loft_tube(
        "PelvisMesh",
        [
            (0, 0.008, 0.82, 0.162, 0.106),
            (0, 0.008, 0.90, 0.172, 0.116),
            (0, 0.004, 0.98, 0.166, 0.110),
            (0, 0.000, 1.03, 0.158, 0.104),
        ],
        segs=28, mat=m_trousers, parent=hips, cap_bottom=True, cap_top=True, local_origin=(0, 0, 0.96)
    )
    # Leather belt + crisp brass buckle
    loft_tube(
        "BeltMesh",
        [(0, 0.002, 0.988, 0.167, 0.112), (0, 0.002, 1.022, 0.163, 0.108)],
        segs=28, mat=m_belt, parent=hips, cap_bottom=False, cap_top=False, local_origin=(0, 0, 0.96)
    )
    add_box("BeltBuckle", 0.044, 0.016, 0.036, (0, -0.108, 0.045), mat=m_buckle, parent=hips, bev=0.004)

    # --- Spine & Tailored Jacket Torso (smooth broad shoulder slope, NO ball pads!) ---
    spine = make_pivot("Spine", (0, 0, 0.06), parent=hips)  # world z = 1.02
    loft_tube(
        "TorsoJacket",
        [
            (0, 0.008, 0.91, 0.170, 0.112),
            (0, 0.006, 0.99, 0.164, 0.108),
            (0, 0.002, 1.10, 0.158, 0.106),
            (0, 0.000, 1.24, 0.180, 0.116),
            (0, -0.002, 1.36, 0.212, 0.120),
            (0, 0.000, 1.43, 0.222, 0.108),  # broad natural tailored shoulder line
            (0, 0.002, 1.47, 0.182, 0.094),  # smooth trapezius slope
            (0, 0.002, 1.495, 0.112, 0.078), # collar neckline
        ],
        segs=28, mat=m_jacket, parent=spine, cap_bottom=True, cap_top=True, local_origin=(0, 0, 1.02)
    )

    # Crisp clean white V-neck shirt panel standing proud in front of chest (ZERO clipping!)
    bm = bmesh.new()
    # Flat clean curved V-panel sitting at y=-0.123..-0.104 relative to world center (spine z=1.02)
    verts_front = [
        bm.verts.new((-0.078, -0.105, 0.468)),  # top-left collar
        bm.verts.new((0.078, -0.105, 0.468)),   # top-right collar
        bm.verts.new((0.056, -0.122, 0.340)),   # mid-right
        bm.verts.new((0.000, -0.125, 0.215)),   # V-point bottom
        bm.verts.new((-0.056, -0.122, 0.340)),  # mid-left
    ]
    bm.faces.new(verts_front)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.014)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    shirt_mesh = bpy.data.meshes.new("InnerShirt")
    bm.to_mesh(shirt_mesh)
    bm.free()
    shirt_obj = bpy.data.objects.new("InnerShirt", shirt_mesh)
    shirt_obj.parent = spine
    bpy.context.collection.objects.link(shirt_obj)
    shirt_obj.data.materials.append(m_shirt)
    for p in shirt_obj.data.polygons:
        p.use_smooth = True

    # Subtle shirt collar band wrapping the neck
    loft_tube(
        "ShirtCollar",
        [(0, 0.002, 1.47, 0.068, 0.064), (0, -0.002, 1.505, 0.062, 0.060)],
        segs=20, mat=m_shirt, parent=spine, local_origin=(0, 0, 1.02)
    )

    # Flush angled jacket lapels hugging the V-shirt cleanly
    for side in (-1, 1):
        tag = "L" if side > 0 else "R"
        add_box(
            f"Lapel_{tag}",
            0.044, 0.016, 0.265,
            (side * 0.062, -0.118, 0.342),
            rot=(-0.03, side * 0.22, side * 0.24),
            mat=m_jacket, parent=spine, bev=0.005
        )
    # Single subtle center blazer button below the V-point
    add_ellipsoid("Button", 0.011, (1.0, 0.45, 1.0), (0, -0.116, 0.165), mat=m_buckle, parent=spine)

    # --- Neck & Calm Realistic Sculpted Head ---
    neck_pivot = make_pivot("Neck", (0, -0.002, 0.46), parent=spine)  # world z = 1.48
    loft_tube(
        "NeckMesh",
        [
            (0, 0.002, 1.46, 0.060, 0.056),
            (0, -0.002, 1.52, 0.051, 0.049),
            (0, -0.005, 1.57, 0.054, 0.052),
        ],
        segs=20, mat=m_skin, parent=neck_pivot, local_origin=(0, -0.002, 1.48)
    )

    head_pivot = make_pivot("Head", (0, -0.006, 0.08), parent=neck_pivot)  # world z = 1.56
    add_ellipsoid(
        "HeadMesh", 0.104, (0.85, 0.96, 1.14), (0, 0.002, 0.105),
        segs=28, rings=20, mat=m_skin, parent=head_pivot, pinch_jaw=True
    )
    for side in (-1, 1):
        add_ellipsoid(
            f"Ear_{'L' if side > 0 else 'R'}", 0.022, (0.42, 0.68, 1.12),
            (side * 0.086, 0.012, 0.100), rot=(0.08, 0, side * 0.12),
            segs=12, rings=8, mat=m_skin, parent=head_pivot
        )

    # Subtle sculpted nose bridge & tip
    loft_tube(
        "NoseMesh",
        [
            (0, -0.092, 0.122, 0.010, 0.010),
            (0, -0.102, 0.098, 0.012, 0.011),
            (0, -0.109, 0.082, 0.015, 0.012),
            (0, -0.098, 0.074, 0.013, 0.009),
        ],
        segs=12, mat=m_skin, parent=head_pivot, cap_top=True, cap_bottom=True
    )

    # Natural subtle mouth
    add_ellipsoid("UpperLip", 0.013, (1.45, 0.45, 0.30), (0, -0.093, 0.049), segs=12, rings=8, mat=m_lips, parent=head_pivot)
    add_ellipsoid("LowerLip", 0.012, (1.35, 0.48, 0.32), (0, -0.092, 0.042), segs=12, rings=8, mat=m_lips, parent=head_pivot)

    # Calm realistic almond eyes (smaller sclera + dark iris + subtle upper eyelids + relaxed brows)
    for side in (-1, 1):
        tag = "L" if side > 0 else "R"
        ex = side * 0.032
        add_ellipsoid(f"Eye_{tag}", 0.0105, (1.25, 0.72, 0.68), (ex, -0.086, 0.112), segs=14, rings=10, mat=m_eye_white, parent=head_pivot)
        add_ellipsoid(f"Iris_{tag}", 0.0056, (1.0, 0.45, 1.0), (ex, -0.093, 0.112), segs=12, rings=8, mat=m_iris, parent=head_pivot)
        # Upper eyelid removes surprised look
        add_box(f"Eyelid_{tag}", 0.026, 0.010, 0.006, (ex, -0.090, 0.118), rot=(0, 0, -side * 0.08), mat=m_skin, parent=head_pivot, bev=0.002)
        add_box(f"Brow_{tag}", 0.030, 0.009, 0.0055, (ex, -0.092, 0.132), rot=(0, side * 0.08, -side * 0.10), mat=m_hair, parent=head_pivot, bev=0.002)

    # Layered natural textured modern crop hair
    hair_parts = [
        ((0.0, 0.016, 0.155), (0.97, 1.06, 0.80), 0.102, (0.08, 0, 0)),
        ((0.0, 0.044, 0.108), (0.91, 0.86, 0.88), 0.094, (-0.12, 0, 0)),
        ((-0.026, -0.042, 0.192), (0.90, 0.84, 0.42), 0.070, (-0.28, -0.15, 0.18)),
        ((0.032, -0.040, 0.188), (0.80, 0.78, 0.38), 0.062, (-0.24, 0.18, -0.22)),
        ((-0.080, 0.010, 0.130), (0.32, 0.80, 0.70), 0.064, (0, 0.08, 0.08)),
        ((0.080, 0.010, 0.130), (0.32, 0.80, 0.70), 0.064, (0, -0.08, -0.08)),
    ]
    for i, (loc, sc, rad, rot) in enumerate(hair_parts):
        add_ellipsoid(f"Hair_{i}", rad, sc, loc, rot=rot, segs=18, rings=12, mat=m_hair, parent=head_pivot)

    # --- Seamless Tailored Arms (UpperArm -> Elbow sphere -> Forearm -> Sculpted Hand) ---
    for side in (-1, 1):
        tag = "L" if side > 0 else "R"
        sx = side * 0.214
        ua = make_pivot(f"UpperArm_{tag}", (sx, 0.0, 0.405), parent=spine)  # world z = 1.425
        # Smooth seamless shoulder transition tucked inside jacket width
        add_ellipsoid(f"ShoulderJoint_{tag}", 0.056, (1.0, 1.0, 1.0), (0, 0, 0), segs=16, rings=12, mat=m_jacket, parent=ua)
        loft_tube(
            f"UpperArmMesh_{tag}",
            [
                (sx, 0.0, 1.425, 0.056, 0.056),
                (sx + side * 0.008, 0.0, 1.29, 0.052, 0.052),
                (sx + side * 0.012, 0.002, 1.145, 0.048, 0.048),
            ],
            segs=22, mat=m_jacket, parent=ua, local_origin=(sx, 0.0, 1.425)
        )

        fa = make_pivot(f"Forearm_{tag}", (side * 0.012, 0.002, -0.275), parent=ua)  # elbow world z=1.15
        # Flush elbow joint matching exact sleeve radius (zero gap or pinch!)
        add_ellipsoid(f"ElbowJoint_{tag}", 0.0475, (1.0, 1.0, 1.0), (0, 0, 0), segs=16, rings=12, mat=m_jacket, parent=fa)
        loft_tube(
            f"ForearmMesh_{tag}",
            [
                (sx + side * 0.012, 0.002, 1.155, 0.048, 0.047),
                (sx + side * 0.016, -0.004, 1.03, 0.042, 0.041),
                (sx + side * 0.018, -0.010, 0.905, 0.036, 0.033),
            ],
            segs=22, mat=m_jacket, parent=fa, local_origin=(sx + side * 0.012, 0.002, 1.15)
        )
        # Subtle shirt cuff peeking cleanly out
        loft_tube(
            f"Cuff_{tag}",
            [(sx + side * 0.018, -0.010, 0.908, 0.034, 0.030), (sx + side * 0.018, -0.012, 0.884, 0.031, 0.027)],
            segs=18, mat=m_shirt, parent=fa, local_origin=(sx + side * 0.012, 0.002, 1.15)
        )
        # Sculpted hand
        add_ellipsoid(f"Palm_{tag}", 0.032, (0.70, 0.98, 1.32), (side * 0.006, -0.014, -0.302), segs=14, rings=10, mat=m_skin, parent=fa)
        add_ellipsoid(f"Thumb_{tag}", 0.012, (0.75, 0.80, 1.75), (side * -0.011, -0.036, -0.292), rot=(0.45, side * -0.22, 0), segs=10, rings=8, mat=m_skin, parent=fa)
        add_box(f"Fingers_{tag}", 0.030, 0.052, 0.054, (side * 0.007, -0.016, -0.348), mat=m_skin, parent=fa, bev=0.011)

    # --- Seamless Tailored Trousers (Thigh -> Knee sphere -> Shin -> Contoured Sneaker) ---
    for side in (-1, 1):
        tag = "L" if side > 0 else "R"
        tx = side * 0.092
        thigh = make_pivot(f"Thigh_{tag}", (tx, 0.0, -0.03), parent=hips)  # world z = 0.93
        add_ellipsoid(f"HipJoint_{tag}", 0.082, (1.0, 1.0, 1.0), (0, 0, 0), segs=16, rings=12, mat=m_trousers, parent=thigh)
        loft_tube(
            f"ThighMesh_{tag}",
            [
                (tx, 0.004, 0.94, 0.086, 0.092),
                (tx, 0.002, 0.72, 0.076, 0.082),
                (tx, 0.000, 0.50, 0.065, 0.068),
            ],
            segs=24, mat=m_trousers, parent=thigh, local_origin=(tx, 0.0, 0.93)
        )

        shin = make_pivot(f"Shin_{tag}", (0.0, 0.0, -0.43), parent=thigh)  # knee world z=0.50
        # Seamless knee matching exact trouser diameter (zero pinch!)
        add_ellipsoid(f"KneeJoint_{tag}", 0.065, (1.0, 1.03, 1.0), (0, 0, 0), segs=18, rings=12, mat=m_trousers, parent=shin)
        loft_tube(
            f"ShinMesh_{tag}",
            [
                (tx, 0.000, 0.505, 0.065, 0.068),
                (tx, 0.008, 0.34, 0.059, 0.065),
                (tx, 0.004, 0.14, 0.049, 0.053),
                (tx, 0.002, 0.082, 0.046, 0.049),
            ],
            segs=24, mat=m_trousers, parent=shin, local_origin=(tx, 0.0, 0.50)
        )

        # Ankle & sleek contoured leather sneaker (matching oval sole, ZERO oversized slab!)
        foot = make_pivot(f"Foot_{tag}", (0.0, 0.0, -0.42), parent=shin)  # ankle world z=0.08
        loft_tube(
            f"ShoeUpper_{tag}",
            [
                (tx, 0.002, 0.088, 0.045, 0.050),
                (tx, -0.022, 0.062, 0.049, 0.086),
                (tx, -0.050, 0.028, 0.050, 0.122),
            ],
            segs=22, mat=m_shoes, parent=foot, cap_top=True, cap_bottom=True, local_origin=(tx, 0.0, 0.08)
        )
        # Contoured oval rubber cupsole hugging the exact shoe upper footprint
        loft_tube(
            f"ShoeSole_{tag}",
            [
                (tx, -0.050, 0.002, 0.051, 0.124),
                (tx, -0.050, 0.028, 0.052, 0.125),
            ],
            segs=22, mat=m_sole, parent=foot, cap_bottom=True, cap_top=True, local_origin=(tx, 0.0, 0.08)
        )

    out_path = os.path.join(OUT_DIR, "human_avatar.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    print(f"[AVATAR v2] Exported human_avatar.glb ({os.path.getsize(out_path)/1024:.1f} KB)")


if __name__ == "__main__":
    build_human_avatar()

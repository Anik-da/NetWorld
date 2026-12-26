"""
NetWorld Original Modular 3D Asset Generator (Blender 5.x)
==========================================================
Generates an original, architecturally cohesive set of modern civic/campus
3D assets inspired by warm architectural minimalism: pale limestone/concrete,
warm fluted oak timber, brushed anodized bronze/graphite metal, tinted glass,
linen/boucle upholstery, and lush botanical foliage.

Run headless:
    blender --background --python blender/generate_assets.py
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "client", "public", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Material Helpers
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, base_color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0, transmission=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1.0 and hasattr(mat, "blend_method"):
        try:
            mat.blend_method = "BLEND"
        except Exception:
            pass
    if transmission > 0.0 and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    elif transmission > 0.0 and "Transmission" in bsdf.inputs:
        bsdf.inputs["Transmission"].default_value = transmission
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_bevel(obj, width=0.03, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    return obj


def shade_smooth(obj):
    if obj.type != "MESH":
        return
    for poly in obj.data.polygons:
        poly.use_smooth = True


def create_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.02, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    scale_m = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.transform(bm, matrix=scale_m, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=segments)
    return obj


def create_cyl(name, radius_bottom, radius_top, height, loc=(0, 0, 0), rot=(0, 0, 0), verts=20, mat=None, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=verts,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=height,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        shade_smooth(obj)
    return obj


def create_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), segs=16, rings=10, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((*scale, 1.0)), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    shade_smooth(obj)
    return obj


def create_arch(name, outer_r, inner_r, depth, segments=28, mat=None, loc=(0, 0, 0)):
    """Half-cylinder architectural arch standing upright in X-Z plane (extruded along Y)."""
    bm = bmesh.new()
    for i in range(segments + 1):
        a = math.pi * (i / segments)
        ca, sa = math.cos(a), math.sin(a)
        for r in (inner_r, outer_r):
            for y in (-depth / 2.0, depth / 2.0):
                bm.verts.new((ca * r, y, sa * r))
    bm.verts.ensure_lookup_table()
    # 4 verts per ring slice: 0=in,-y; 1=in,+y; 2=out,-y; 3=out,+y
    for i in range(segments):
        b = i * 4
        n = (i + 1) * 4
        bm.faces.new((bm.verts[b + 0], bm.verts[b + 1], bm.verts[n + 1], bm.verts[n + 0]))  # inner
        bm.faces.new((bm.verts[b + 2], bm.verts[n + 2], bm.verts[n + 3], bm.verts[b + 3]))  # outer
        bm.faces.new((bm.verts[b + 0], bm.verts[n + 0], bm.verts[n + 2], bm.verts[b + 2]))  # front -y
        bm.faces.new((bm.verts[b + 1], bm.verts[b + 3], bm.verts[n + 3], bm.verts[n + 1]))  # back +y
    # End caps
    bm.faces.new((bm.verts[0], bm.verts[2], bm.verts[3], bm.verts[1]))
    e = segments * 4
    bm.faces.new((bm.verts[e + 0], bm.verts[e + 1], bm.verts[e + 3], bm.verts[e + 2]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    shade_smooth(obj)
    return obj


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"[EXPORTED] {filename} ({size_kb:.1f} KB)")


def palette():
    return {
        "limestone": make_pbr_mat("Limestone", (0.84, 0.82, 0.78), roughness=0.78, metallic=0.0),
        "concrete_dark": make_pbr_mat("ConcreteDark", (0.20, 0.22, 0.26), roughness=0.72, metallic=0.05),
        "oak": make_pbr_mat("WarmOak", (0.52, 0.35, 0.21), roughness=0.58, metallic=0.0),
        "walnut": make_pbr_mat("DarkWalnut", (0.23, 0.14, 0.09), roughness=0.50, metallic=0.0),
        "bronze": make_pbr_mat("BrushedBronze", (0.64, 0.49, 0.30), roughness=0.30, metallic=0.92),
        "graphite": make_pbr_mat("GraphiteSteel", (0.14, 0.16, 0.19), roughness=0.36, metallic=0.88),
        "glass": make_pbr_mat("ArchitecturalGlass", (0.72, 0.86, 0.94), roughness=0.08, metallic=0.05, alpha=0.45, transmission=0.65),
        "linen": make_pbr_mat("LinenCream", (0.86, 0.83, 0.77), roughness=0.92, metallic=0.0),
        "sage": make_pbr_mat("SageVelvet", (0.28, 0.41, 0.36), roughness=0.85, metallic=0.0),
        "terracotta": make_pbr_mat("Terracotta", (0.66, 0.34, 0.24), roughness=0.80, metallic=0.0),
        "slate_fabric": make_pbr_mat("SlateFabric", (0.18, 0.22, 0.29), roughness=0.88, metallic=0.0),
        "leaf_a": make_pbr_mat("LeafRich", (0.14, 0.34, 0.16), roughness=0.72, metallic=0.0),
        "leaf_b": make_pbr_mat("LeafLight", (0.22, 0.46, 0.20), roughness=0.68, metallic=0.0),
        "bark": make_pbr_mat("Bark", (0.24, 0.18, 0.13), roughness=0.92, metallic=0.0),
        "soil": make_pbr_mat("Soil", (0.16, 0.12, 0.09), roughness=0.96, metallic=0.0),
        "glow_warm": make_pbr_mat("WarmGlow", (1.0, 0.88, 0.66), roughness=0.25, emission=(1.0, 0.82, 0.54), emission_strength=3.5),
        "glow_cyan": make_pbr_mat("CyanAccent", (0.35, 0.78, 0.92), roughness=0.2, emission=(0.24, 0.72, 0.95), emission_strength=2.6),
        "screen_off": make_pbr_mat("ScreenSurface", (0.06, 0.09, 0.14), roughness=0.22, metallic=0.1, emission=(0.08, 0.14, 0.24), emission_strength=0.6),
        "whiteboard": make_pbr_mat("Whiteboard", (0.95, 0.96, 0.97), roughness=0.22, metallic=0.02),
    }


# ---------------------------------------------------------------------------
# 1. Welcome Plaza Archway Pavilion
# ---------------------------------------------------------------------------
def build_plaza_pavilion():
    clear_scene()
    m = palette()
    # Stepped limestone plinth (Blender Z is up: width X, depth Y, height Z)
    create_box("PlinthBase", (13.6, 7.6, 0.28), (0, 0, 0.14), mat=m["concrete_dark"], bevel=0.03)
    create_box("PlinthTop", (12.8, 6.8, 0.22), (0, 0, 0.39), mat=m["limestone"], bevel=0.03)

    # Outer double arches
    for y in (-2.4, 2.4):
        create_arch(f"Arch_{y}", outer_r=5.4, inner_r=4.65, depth=0.75, segments=32, mat=m["limestone"], loc=(0, y, 0.5))
        create_arch(f"ArchTrim_{y}", outer_r=4.68, inner_r=4.55, depth=0.82, segments=32, mat=m["bronze"], loc=(0, y, 0.5))

    # Timber slat canopy connecting arches
    for i in range(-8, 9):
        a = (i / 10.0) * (math.pi * 0.42)
        x = math.sin(a) * 4.98
        z = 0.5 + math.cos(a) * 4.98
        create_box(f"Slat_{i}", (0.18, 5.2, 0.24), (x, 0, z), rot=(0, a, 0), mat=m["oak"], bevel=0.015)

    # Glass skylight center strip
    create_box("Skylight", (2.6, 4.4, 0.08), (0, 0, 5.55), mat=m["glass"], bevel=0.01)

    # Central sculptural light ring
    create_cyl("BeaconBase", 1.25, 1.05, 0.45, (0, 0, 0.72), verts=28, mat=m["concrete_dark"])
    create_cyl("BeaconCore", 0.35, 0.22, 1.6, (0, 0, 1.75), verts=20, mat=m["bronze"])
    create_sphere("BeaconOrb", 0.36, (0, 0, 2.72), segs=20, rings=14, mat=m["glow_cyan"])

    # Corner warm light strips
    for sx in (-4.95, 4.95):
        create_box(f"GlowStrip_{sx}", (0.08, 4.6, 0.08), (sx, 0, 0.56), mat=m["glow_warm"], bevel=0.005)

    export_glb("plaza_pavilion.glb")


# ---------------------------------------------------------------------------
# 2. Architectural Planter
# ---------------------------------------------------------------------------
def build_planter():
    clear_scene()
    m = palette()
    create_box("PlanterShell", (2.6, 1.15, 0.68), (0, 0, 0.34), mat=m["limestone"], bevel=0.04)
    create_box("PlanterRim", (2.7, 1.25, 0.08), (0, 0, 0.68), mat=m["bronze"], bevel=0.02)
    create_box("PlanterSoil", (2.38, 0.96, 0.08), (0, 0, 0.64), mat=m["soil"], bevel=0.0)
    for i, (px, py, s) in enumerate([(-0.75, 0.08, 0.52), (0.0, -0.05, 0.65), (0.78, 0.06, 0.48), (-0.32, 0.18, 0.40), (0.42, -0.18, 0.42)]):
        create_sphere(f"Shrub_{i}", s, (px, py, 0.85 + s * 0.42), scale=(1.1, 0.95, 0.78), segs=12, rings=8, mat=m["leaf_a"] if i % 2 == 0 else m["leaf_b"])
    export_glb("planter.glb")


# ---------------------------------------------------------------------------
# 3. Campus Street Lantern
# ---------------------------------------------------------------------------
def build_lantern():
    clear_scene()
    m = palette()
    create_cyl("Base", 0.24, 0.18, 0.25, (0, 0, 0.125), verts=16, mat=m["concrete_dark"])
    create_cyl("Pole", 0.065, 0.05, 4.1, (0, 0, 2.3), verts=14, mat=m["graphite"])
    create_box("Arm", (0.75, 0.07, 0.07), (0.35, 0, 4.25), mat=m["graphite"], bevel=0.01)
    create_cyl("Cap", 0.26, 0.10, 0.16, (0.68, 0, 4.18), verts=16, mat=m["bronze"])
    create_cyl("Diffuser", 0.14, 0.14, 0.22, (0.68, 0, 4.02), verts=16, mat=m["glow_warm"])
    export_glb("lantern.glb")


# ---------------------------------------------------------------------------
# 4. Modern Lounge Sofa
# ---------------------------------------------------------------------------
def build_lounge_sofa():
    clear_scene()
    m = palette()
    # Timber plinth frame
    create_box("Frame", (2.35, 0.92, 0.16), (0, 0, 0.26), mat=m["walnut"], bevel=0.02)
    for sx in (-1.02, 1.02):
        for sy in (-0.34, 0.34):
            create_cyl(f"Leg_{sx}_{sy}", 0.03, 0.025, 0.19, (sx, sy, 0.095), verts=10, mat=m["bronze"])
    # Seat cushions
    for sx in (-0.54, 0.54):
        create_box(f"Seat_{sx}", (1.06, 0.78, 0.20), (sx, 0.03, 0.44), mat=m["linen"], bevel=0.05, segments=3)
    # Backrest & side arms
    create_box("Back", (2.28, 0.20, 0.56), (0, -0.34, 0.68), mat=m["sage"], bevel=0.05, segments=3)
    for sx in (-1.08, 1.08):
        create_box(f"Arm_{sx}", (0.18, 0.88, 0.40), (sx, 0.0, 0.54), mat=m["sage"], bevel=0.04, segments=3)
    # Accent throw pillows
    create_box("PillowL", (0.38, 0.12, 0.34), (-0.82, -0.17, 0.68), rot=(0.18, 0.08, 0.22), mat=m["terracotta"], bevel=0.04)
    create_box("PillowR", (0.38, 0.12, 0.34), (0.80, -0.17, 0.68), rot=(0.18, -0.06, -0.25), mat=m["slate_fabric"], bevel=0.04)
    export_glb("lounge_sofa.glb")


# ---------------------------------------------------------------------------
# 5. Coffee Table (Oak + Bronze + Glass)
# ---------------------------------------------------------------------------
def build_coffee_table():
    clear_scene()
    m = palette()
    create_cyl("TopGlass", 0.72, 0.72, 0.045, (0, 0, 0.44), verts=32, mat=m["glass"])
    create_cyl("RimBronze", 0.74, 0.74, 0.035, (0, 0, 0.42), verts=32, mat=m["bronze"])
    create_cyl("LowerShelf", 0.50, 0.50, 0.04, (0, 0, 0.16), verts=28, mat=m["oak"])
    for i in range(3):
        a = i * (2 * math.pi / 3)
        create_cyl(f"Leg_{i}", 0.03, 0.03, 0.41, (math.cos(a) * 0.46, math.sin(a) * 0.46, 0.205), verts=10, mat=m["graphite"])
    export_glb("coffee_table.glb")


# ---------------------------------------------------------------------------
# 6. Conference Stage Assembly
# ---------------------------------------------------------------------------
def build_conference_stage():
    clear_scene()
    m = palette()
    # Raised platform
    create_box("Deck", (16.0, 6.4, 0.72), (0, 0, 0.36), mat=m["walnut"], bevel=0.04)
    create_box("DeckTrim", (16.12, 6.52, 0.08), (0, 0, 0.70), mat=m["bronze"], bevel=0.01)
    # Front steps
    create_box("Step1", (4.0, 0.5, 0.36), (0, 3.45, 0.18), mat=m["concrete_dark"], bevel=0.02)
    create_box("StepGlow", (15.6, 0.05, 0.05), (0, 3.22, 0.68), mat=m["glow_cyan"], bevel=0.005)
    # Acoustic timber backdrop wall
    create_box("Backdrop", (15.2, 0.35, 6.8), (0, -2.95, 4.12), mat=m["concrete_dark"], bevel=0.03)
    for i in range(-18, 19):
        if abs(i) < 12:
            continue
        create_box(f"Baffle_{i}", (0.14, 0.18, 6.4), (i * 0.39, -2.70, 4.05), mat=m["oak"], bevel=0.01)
    # Giant screen frame
    create_box("ScreenFrame", (9.6, 0.26, 5.4), (0, -2.62, 4.2), mat=m["graphite"], bevel=0.04)
    create_box("ScreenFace", (9.2, 0.08, 5.0), (0, -2.47, 4.2), mat=m["screen_off"], bevel=0.0)
    # Speaker podium
    create_box("PodiumBase", (0.72, 0.55, 0.08), (-3.8, 1.3, 0.76), mat=m["graphite"], bevel=0.01)
    create_box("PodiumBody", (0.58, 0.42, 1.08), (-3.8, 1.3, 1.34), mat=m["oak"], bevel=0.02)
    create_box("PodiumTop", (0.68, 0.50, 0.06), (-3.8, 1.28, 1.90), rot=(-0.18, 0, 0), mat=m["bronze"], bevel=0.01)
    export_glb("conference_stage.glb")


# ---------------------------------------------------------------------------
# 7. Auditorium / Conference Chair
# ---------------------------------------------------------------------------
def build_chair():
    clear_scene()
    m = palette()
    create_box("Seat", (0.52, 0.48, 0.08), (0, 0.0, 0.46), mat=m["slate_fabric"], bevel=0.025)
    create_box("Back", (0.50, 0.07, 0.46), (0, -0.22, 0.72), rot=(-0.12, 0, 0), mat=m["slate_fabric"], bevel=0.025)
    for sx in (-0.21, 0.21):
        for sy in (-0.19, 0.19):
            create_cyl(f"Leg_{sx}_{sy}", 0.018, 0.018, 0.44, (sx, sy, 0.22), verts=8, mat=m["graphite"])
    export_glb("chair.glb")


# ---------------------------------------------------------------------------
# 8. Innovation Hub Whiteboard
# ---------------------------------------------------------------------------
def build_whiteboard():
    clear_scene()
    m = palette()
    create_box("BoardFrame", (3.8, 0.10, 1.75), (0, 0, 1.65), mat=m["graphite"], bevel=0.02)
    create_box("BoardSurface", (3.62, 0.04, 1.58), (0, 0.045, 1.65), mat=m["whiteboard"], bevel=0.0)
    create_box("MarkerTray", (2.8, 0.14, 0.04), (0, 0.09, 0.76), mat=m["bronze"], bevel=0.01)
    for sx in (-1.75, 1.75):
        create_cyl(f"Post_{sx}", 0.035, 0.035, 2.35, (sx, 0, 1.18), verts=10, mat=m["graphite"])
        create_box(f"Foot_{sx}", (0.09, 0.78, 0.06), (sx, 0, 0.03), mat=m["graphite"], bevel=0.01)
    export_glb("whiteboard.glb")


# ---------------------------------------------------------------------------
# 9. Outdoor Pergola
# ---------------------------------------------------------------------------
def build_pergola():
    clear_scene()
    m = palette()
    for sx in (-3.2, 3.2):
        for sy in (-2.4, 2.4):
            create_box(f"Col_{sx}_{sy}", (0.28, 0.28, 3.6), (sx, sy, 1.8), mat=m["graphite"], bevel=0.02)
            create_box(f"Plinth_{sx}_{sy}", (0.44, 0.44, 0.22), (sx, sy, 0.11), mat=m["limestone"], bevel=0.02)
    # Perimeter beams
    for sy in (-2.4, 2.4):
        create_box(f"BeamX_{sy}", (7.0, 0.22, 0.28), (0, sy, 3.68), mat=m["graphite"], bevel=0.02)
    for sx in (-3.2, 3.2):
        create_box(f"BeamY_{sx}", (0.22, 5.4, 0.28), (sx, 0, 3.68), mat=m["graphite"], bevel=0.02)
    # Warm timber rafters
    for i in range(-8, 9):
        create_box(f"Rafter_{i}", (0.12, 5.3, 0.18), (i * 0.39, 0, 3.88), mat=m["oak"], bevel=0.01)
    export_glb("pergola.glb")


# ---------------------------------------------------------------------------
# 10. Stylized-Realistic Broadleaf Tree
# ---------------------------------------------------------------------------
def build_tree():
    clear_scene()
    m = palette()
    # Slightly tapered natural trunk + 3 upper branches
    create_cyl("Trunk", 0.34, 0.20, 3.2, (0, 0, 1.6), verts=12, mat=m["bark"])
    create_cyl("Branch1", 0.13, 0.06, 1.8, (0.55, 0.2, 3.4), rot=(0.25, 0.55, 0), verts=8, mat=m["bark"])
    create_cyl("Branch2", 0.12, 0.05, 1.6, (-0.52, -0.25, 3.3), rot=(-0.2, -0.58, 0), verts=8, mat=m["bark"])
    create_cyl("Branch3", 0.11, 0.05, 1.5, (0.1, -0.48, 3.5), rot=(-0.48, 0.1, 0), verts=8, mat=m["bark"])
    # Layered organic canopy clusters
    clusters = [
        ((0.0, 0.0, 4.9), 1.65, (1.15, 1.05, 0.85), m["leaf_a"]),
        ((1.15, 0.35, 4.3), 1.22, (1.05, 0.95, 0.78), m["leaf_b"]),
        ((-1.10, -0.30, 4.2), 1.18, (1.05, 0.95, 0.82), m["leaf_a"]),
        ((0.18, -1.05, 4.45), 1.05, (0.95, 1.05, 0.76), m["leaf_b"]),
        ((-0.25, 0.95, 4.55), 1.08, (1.05, 0.95, 0.80), m["leaf_a"]),
        ((0.30, 0.10, 5.75), 1.02, (1.0, 1.0, 0.72), m["leaf_b"]),
    ]
    for idx, (loc, rad, sc, mat) in enumerate(clusters):
        create_sphere(f"Canopy_{idx}", rad, loc, scale=sc, segs=14, rings=9, mat=mat)
    export_glb("tree.glb")


# ---------------------------------------------------------------------------
# 11. Park / Plaza Bench
# ---------------------------------------------------------------------------
def build_bench():
    clear_scene()
    m = palette()
    for sx in (-0.82, 0.82):
        create_box(f"Support_{sx}", (0.14, 0.56, 0.44), (sx, 0, 0.22), mat=m["limestone"], bevel=0.02)
    for i in range(4):
        create_box(f"Slat_{i}", (2.25, 0.11, 0.05), (0, -0.20 + i * 0.13, 0.47), mat=m["oak"], bevel=0.01)
    create_box("BackSlat1", (2.25, 0.05, 0.14), (0, -0.28, 0.72), rot=(-0.15, 0, 0), mat=m["oak"], bevel=0.01)
    create_box("BackSlat2", (2.25, 0.05, 0.14), (0, -0.31, 0.90), rot=(-0.15, 0, 0), mat=m["oak"], bevel=0.01)
    export_glb("bench.glb")


# ---------------------------------------------------------------------------
# 12. Collaboration Pod / Meeting Table
# ---------------------------------------------------------------------------
def build_collab_table():
    clear_scene()
    m = palette()
    create_box("TableTop", (3.2, 1.35, 0.08), (0, 0, 0.76), mat=m["oak"], bevel=0.025)
    create_box("PowerStrip", (0.85, 0.16, 0.03), (0, 0, 0.795), mat=m["graphite"], bevel=0.005)
    for sx in (-1.2, 1.2):
        create_box(f"LegFrame_{sx}", (0.10, 0.95, 0.72), (sx, 0, 0.36), mat=m["graphite"], bevel=0.015)
    export_glb("collab_table.glb")


if __name__ == "__main__":
    print(f"Generating NetWorld modular GLB assets into: {OUT_DIR}")
    build_plaza_pavilion()
    build_planter()
    build_lantern()
    build_lounge_sofa()
    build_coffee_table()
    build_conference_stage()
    build_chair()
    build_whiteboard()
    build_pergola()
    build_tree()
    build_bench()
    build_collab_table()
    print("All 12 NetWorld GLB assets exported successfully!")

"""
NetWorld: THE SOLARIUM — Coastal Architectural Conservatory Asset Suite (Blender 5.3)
====================================================================================
Original luxury civic architecture:
- Warm travertine limestone & board-formed concrete
- Fluted smoked cedar & warm oak soffits
- Brushed architectural champagne bronze & dark anodized steel
- Low-iron coastal glass balustrades & skylights
- Sculpted botanical olive/cypress trees with curved organic limbs
- Boucle linen sofas, fire-table conversation rings, tiered amphitheater, bollards
"""

import os
import math
import random
import bpy
import bmesh
from mathutils import Matrix, Euler, Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "client", "public", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, alpha=1.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def pal():
    return {
        "travertine": mat("Travertine", (0.76, 0.71, 0.64), roughness=0.76, metallic=0.0),
        "stone_dark": mat("BasaltStone", (0.16, 0.17, 0.19), roughness=0.72, metallic=0.05),
        "concrete": mat("WarmConcrete", (0.48, 0.46, 0.43), roughness=0.82, metallic=0.0),
        "cedar": mat("SmokedCedar", (0.42, 0.25, 0.14), roughness=0.60, metallic=0.0),
        "walnut": mat("Walnut", (0.19, 0.11, 0.07), roughness=0.46, metallic=0.0),
        "bronze": mat("ChampagneBronze", (0.68, 0.54, 0.34), roughness=0.28, metallic=0.92),
        "steel": mat("AnodizedSteel", (0.11, 0.12, 0.14), roughness=0.34, metallic=0.90),
        "glass": mat("GlassBalustrade", (0.62, 0.80, 0.88), roughness=0.08, metallic=0.1, alpha=0.32),
        "boucle": mat("BoucleIvory", (0.82, 0.79, 0.73), roughness=0.92, metallic=0.0),
        "moss": mat("MossVelvet", (0.22, 0.31, 0.25), roughness=0.88, metallic=0.0),
        "charcoal_fab": mat("CharcoalFabric", (0.14, 0.16, 0.19), roughness=0.90, metallic=0.0),
        "rust": mat("TerracottaVelvet", (0.56, 0.25, 0.17), roughness=0.84, metallic=0.0),
        "olive_a": mat("OliveLeafA", (0.16, 0.29, 0.15), roughness=0.72, metallic=0.0),
        "olive_b": mat("OliveLeafB", (0.25, 0.38, 0.20), roughness=0.68, metallic=0.0),
        "olive_c": mat("OliveLeafC", (0.31, 0.41, 0.26), roughness=0.70, metallic=0.0),
        "bark": mat("OliveBark", (0.22, 0.18, 0.14), roughness=0.94, metallic=0.0),
        "soil": mat("DarkSoil", (0.13, 0.10, 0.08), roughness=0.96, metallic=0.0),
        "ember": mat("FireEmber", (1.0, 0.56, 0.18), roughness=0.2, emission=(1.0, 0.50, 0.14), emission_strength=6.0),
        "warm_led": mat("WarmLED", (1.0, 0.83, 0.58), roughness=0.25, emission=(1.0, 0.78, 0.48), emission_strength=4.0),
        "water_dark": mat("PoolWater", (0.10, 0.30, 0.36), roughness=0.06, metallic=0.65, alpha=0.82),
        "screen_bg": mat("ScreenFace", (0.04, 0.06, 0.09), roughness=0.2, metallic=0.1, emission=(0.05, 0.08, 0.12), emission_strength=0.4),
        "board": mat("StudioBoard", (0.93, 0.93, 0.91), roughness=0.24, metallic=0.0),
    }


def smooth(obj):
    if obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = True


def bevel(obj, w=0.025, segs=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = w
    mod.segments = segs
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)


def box(name, sx, sy, sz, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bev=0.02, segs=2):
    """Blender Z-up box: sx = X width, sy = Y depth, sz = Z height."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = loc
    o.rotation_euler = rot
    bpy.context.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    if bev > 0:
        bevel(o, bev, segs)
    return o


def cyl(name, r1, r2, h, loc=(0, 0, 0), segs=24, m=None, rot=(0, 0, 0), sm=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = loc
    o.rotation_euler = rot
    bpy.context.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    if sm:
        smooth(o)
    return o


def ring(name, outer_r, inner_r, h, segs=48, loc=(0, 0, 0), m=None):
    bm = bmesh.new()
    for i in range(segs):
        a = (i / segs) * 2 * math.pi
        ca, sa = math.cos(a), math.sin(a)
        for r in (inner_r, outer_r):
            for z in (-h / 2.0, h / 2.0):
                bm.verts.new((ca * r, sa * r, z))
    bm.verts.ensure_lookup_table()
    for i in range(segs):
        b = i * 4
        n = ((i + 1) % segs) * 4
        bm.faces.new((bm.verts[b + 0], bm.verts[b + 1], bm.verts[n + 1], bm.verts[n + 0]))
        bm.faces.new((bm.verts[b + 2], bm.verts[n + 2], bm.verts[n + 3], bm.verts[b + 3]))
        bm.faces.new((bm.verts[b + 0], bm.verts[n + 0], bm.verts[n + 2], bm.verts[b + 2]))
        bm.faces.new((bm.verts[b + 1], bm.verts[b + 3], bm.verts[n + 3], bm.verts[n + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = loc
    bpy.context.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    smooth(o)
    return o


def blob(name, r, loc=(0, 0, 0), scale=(1, 1, 1), segs=12, rings=8, m=None, seed=0):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    for v in bm.verts:
        n = 0.84 + rng.random() * 0.30
        v.co.x *= scale[0] * n
        v.co.y *= scale[1] * n
        v.co.z *= scale[2] * (0.88 + rng.random() * 0.24)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    o.location = loc
    bpy.context.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    smooth(o)
    return o


def export(name):
    p = os.path.join(OUT_DIR, name)
    bpy.ops.export_scene.gltf(
        filepath=p,
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=True,
    )
    print(f"[SOLARIUM] {name} ({os.path.getsize(p)/1024:.1f} KB)")


# 1. Solarium Atrium Rotunda (Welcome Plaza Hero — Circular Open-Air Colonnade!)
def build_rotunda():
    clear()
    m = pal()
    # Stepped circular travertine podium
    ring("OuterStep", 11.2, 6.2, 0.28, 64, (0, 0, 0.14), m["stone_dark"])
    ring("TopWalk", 10.6, 5.2, 0.22, 64, (0, 0, 0.39), m["travertine"])
    ring("PoolRim", 5.35, 4.75, 0.42, 64, (0, 0, 0.56), m["travertine"])
    ring("PoolBronze", 5.42, 5.28, 0.08, 64, (0, 0, 0.78), m["bronze"])
    # Pool dark basin + water disc
    cyl("PoolBasin", 4.76, 4.76, 0.12, (0, 0, 0.32), 48, m["stone_dark"])
    # Central bronze water monolith / sculpture
    cyl("MonoBase", 1.15, 0.90, 0.52, (0, 0, 0.62), 32, m["stone_dark"])
    ring("HaloRing", 1.65, 1.48, 0.12, 48, (0, 0, 2.35), m["bronze"])
    bpy.context.collection.objects["HaloRing"].rotation_euler = (math.radians(78), 0, math.radians(24))
    cyl("Spire", 0.28, 0.10, 2.9, (0, 0, 2.15), 24, m["bronze"])
    ring("HaloLED", 1.50, 1.44, 0.06, 48, (0, 0, 2.35), m["warm_led"])
    bpy.context.collection.objects["HaloLED"].rotation_euler = (math.radians(78), 0, math.radians(24))

    # 12 slender architectural colonnade columns (leaving wide open vistas!)
    for i in range(12):
        # Leave wider dramatic entrance openings at front/back
        if i in (3, 9):
            continue
        a = (i / 12.0) * 2 * math.pi
        cx, cy = math.cos(a) * 9.5, math.sin(a) * 9.5
        cyl(f"Col_{i}", 0.24, 0.20, 5.8, (cx, cy, 3.4), 18, m["steel"])
        cyl(f"ColBase_{i}", 0.36, 0.30, 0.26, (cx, cy, 0.63), 18, m["bronze"])

    # Floating circular cantilevered canopy roof with warm cedar soffit + LED ring
    ring("RoofUpper", 11.4, 5.2, 0.34, 64, (0, 0, 6.45), m["stone_dark"])
    ring("RoofSoffit", 11.1, 5.4, 0.14, 64, (0, 0, 6.24), m["cedar"])
    ring("RoofTrimOut", 11.46, 11.28, 0.16, 64, (0, 0, 6.50), m["bronze"])
    ring("RoofTrimIn", 5.38, 5.18, 0.16, 64, (0, 0, 6.50), m["bronze"])
    ring("CoveLight", 5.60, 5.46, 0.06, 64, (0, 0, 6.18), m["warm_led"])
    # Radial cedar louvers across oculus ring
    for i in range(36):
        a = (i / 36.0) * 2 * math.pi
        lx, ly = math.cos(a) * 8.2, math.sin(a) * 8.2
        box(f"Louver_{i}", 5.4, 0.14, 0.22, (lx, ly, 6.32), (0, 0, a), m["cedar"], bev=0.01)

    export("plaza_pavilion.glb")


# 2. Sky Conservatory Canopy (Networking Lounge Hero!)
def build_conservatory():
    clear()
    m = pal()
    # Elevated smoked cedar terrace deck
    box("Deck", 20.0, 14.0, 0.32, (0, 0, 0.16), m=m["stone_dark"], bev=0.03)
    box("DeckWood", 19.6, 13.6, 0.10, (0, 0, 0.37), m=m["cedar"], bev=0.02)
    # Four sculptural steel corner columns + central roof spine
    for sx in (-8.8, 8.8):
        for sy in (-5.8, 5.8):
            cyl(f"Col_{sx}_{sy}", 0.22, 0.18, 4.9, (sx, sy, 2.82), 16, m["steel"])
            cyl(f"ColCap_{sx}_{sy}", 0.30, 0.28, 0.14, (sx, sy, 0.48), 16, m["bronze"])
    # Sweeping cantilevered roof slab + cedar slats + glass skylight
    box("RoofSlab", 21.6, 15.6, 0.36, (0, 0, 5.42), m=m["stone_dark"], bev=0.05)
    box("RoofFascia", 21.74, 15.74, 0.10, (0, 0, 5.56), m=m["bronze"], bev=0.01)
    for i in range(-18, 19):
        box(f"Slat_{i}", 0.16, 14.2, 0.20, (i * 0.56, 0, 5.18), m=m["cedar"], bev=0.01)
    # Rear architectural glass screen wall with bronze mullions
    box("GlassWall", 17.6, 0.08, 4.6, (0, -5.8, 2.75), m=m["glass"], bev=0.0)
    for i in range(-4, 5):
        box(f"Mullion_{i}", 0.10, 0.16, 4.8, (i * 2.2, -5.8, 2.80), m=m["bronze"], bev=0.01)
    # Hanging warm pendant globe lamps
    for px in (-5.5, 0, 5.5):
        for py in (-2.0, 2.0):
            cyl(f"Cord_{px}_{py}", 0.015, 0.015, 1.45, (px, py, 4.45), 8, m["steel"])
            blob(f"Globe_{px}_{py}", 0.22, (px, py, 3.65), (1, 1, 0.92), 14, 10, m["warm_led"])
    export("conservatory.glb")


# 3. Architectural Fire-Pit Table (Networking Lounge focal point!)
def build_coffee_table():
    clear()
    m = pal()
    cyl("Base", 0.92, 1.02, 0.36, (0, 0, 0.18), 36, m["stone_dark"])
    ring("Rim", 1.12, 0.86, 0.10, 40, (0, 0, 0.40), m["travertine"])
    ring("BrassLip", 1.14, 1.08, 0.06, 40, (0, 0, 0.44), m["bronze"])
    cyl("Bowl", 0.56, 0.48, 0.08, (0, 0, 0.38), 28, m["stone_dark"])
    cyl("EmberGlow", 0.34, 0.30, 0.06, (0, 0, 0.43), 20, m["ember"])
    export("coffee_table.glb")


# 4. Curved Luxury Boucle Lounge Sofa
def build_lounge_sofa():
    clear()
    m = pal()
    box("Plinth", 2.6, 0.98, 0.14, (0, 0, 0.20), m=m["walnut"], bev=0.025)
    for sx in (-1.15, 1.15):
        for sy in (-0.36, 0.36):
            cyl(f"Leg_{sx}_{sy}", 0.032, 0.022, 0.14, (sx, sy, 0.07), 10, m["bronze"])
    box("SeatL", 1.24, 0.84, 0.24, (-0.63, 0.03, 0.39), m=m["boucle"], bev=0.06, segs=3)
    box("SeatR", 1.24, 0.84, 0.24, (0.63, 0.03, 0.39), m=m["boucle"], bev=0.06, segs=3)
    box("Back", 2.54, 0.22, 0.56, (0, -0.36, 0.66), m=m["moss"], bev=0.06, segs=3)
    for sx in (-1.22, 1.22):
        box(f"Arm_{sx}", 0.20, 0.94, 0.40, (sx, 0.0, 0.52), m=m["moss"], bev=0.05, segs=3)
    box("PillowL", 0.40, 0.13, 0.36, (-0.90, -0.18, 0.68), (0.20, 0.06, 0.22), m["rust"], bev=0.05)
    box("PillowR", 0.40, 0.13, 0.36, (0.88, -0.18, 0.68), (0.20, -0.06, -0.25), m=m["charcoal_fab"], bev=0.05)
    export("lounge_sofa.glb")


# 5. Cliffside Keynote Stage (Conference Center Hero!)
def build_stage():
    clear()
    m = pal()
    # Curved cantilevered walnut & basalt stage
    box("StageBase", 19.2, 7.6, 0.46, (0, 0, 0.23), m=m["stone_dark"], bev=0.04)
    box("StageDeck", 18.6, 7.2, 0.30, (0, 0, 0.60), m=m["walnut"], bev=0.03)
    box("StageLipLED", 18.4, 0.08, 0.06, (0, 3.60, 0.47), m=m["warm_led"], bev=0.0)
    box("Step1", 5.2, 0.65, 0.36, (0, 4.05, 0.18), m=m["stone_dark"], bev=0.02)
    # Floating wing backdrop walls with warm fluted smoked cedar acoustic fins
    box("BackWall", 17.6, 0.38, 7.4, (0, -3.2, 4.42), m=m["stone_dark"], bev=0.04)
    for i in range(-22, 23):
        if abs(i) < 14:
            continue
        box(f"Fin_{i}", 0.14, 0.26, 7.0, (i * 0.38, -2.92, 4.35), m=m["cedar"], bev=0.012)
    # Subtle bronze frame for live presentation screen
    box("ScreenBezel", 10.6, 0.22, 5.95, (0, -2.92, 4.35), m=m["bronze"], bev=0.02)
    box("ScreenBack", 10.3, 0.10, 5.72, (0, -2.80, 4.35), m=m["screen_bg"], bev=0.0)
    # Overhead stage canopy bar with warm spotlights
    box("LightBar", 18.0, 0.45, 0.28, (0, 2.2, 7.85), m=m["steel"], bev=0.02)
    for sx in (-6.5, -2.5, 2.5, 6.5):
        cyl(f"SideCol_{sx}" if abs(sx) > 6 else f"Spot_{sx}", 0.14, 0.14, 7.2 if abs(sx) > 6 else 0.28,
            (sx * (1.32 if abs(sx) > 6 else 1.0), 2.2, 4.25 if abs(sx) > 6 else 7.62), 14, m["steel"] if abs(sx) > 6 else m["warm_led"])
    # Sculpted speaker podium
    box("PodBase", 0.78, 0.56, 0.08, (-4.6, 1.5, 0.78), m=m["steel"], bev=0.01)
    box("PodBody", 0.58, 0.40, 1.08, (-4.6, 1.5, 1.36), m=m["cedar"], bev=0.02)
    box("PodTop", 0.70, 0.52, 0.06, (-4.6, 1.48, 1.92), (-0.18, 0, 0), m=m["bronze"], bev=0.01)
    export("conference_stage.glb")


# 6. Architectural Chair
def build_chair():
    clear()
    m = pal()
    box("Seat", 0.54, 0.50, 0.09, (0, 0, 0.46), m=m["charcoal_fab"], bev=0.03)
    box("Back", 0.52, 0.08, 0.44, (0, -0.22, 0.72), (-0.14, 0, 0), m=m["charcoal_fab"], bev=0.03)
    for sx in (-0.21, 0.21):
        for sy in (-0.19, 0.19):
            cyl(f"Leg_{sx}_{sy}", 0.018, 0.014, 0.44, (sx, sy, 0.22), 8, m["steel"])
    export("chair.glb")


# 7. Sculpted Organic Olive / Coastal Tree (Multi-branch, layered irregular foliage!)
def build_tree():
    clear()
    m = pal()
    # Slightly curved gnarly organic trunk
    cyl("TrunkLow", 0.34, 0.24, 1.9, (0, 0, 0.95), 12, m["bark"], rot=(0.04, 0.05, 0))
    cyl("TrunkHigh", 0.24, 0.16, 1.7, (0.08, 0.06, 2.65), 10, m["bark"], rot=(-0.06, -0.04, 0))
    branches = [
        ((0.68, 0.26, 3.65), (0.28, 0.62, 0.2), 1.95, 0.12, 0.05),
        ((-0.64, -0.22, 3.55), (-0.24, -0.60, -0.1), 1.85, 0.11, 0.05),
        ((0.15, -0.66, 3.85), (-0.56, 0.14, 0.15), 1.75, 0.10, 0.04),
        ((-0.18, 0.62, 3.95), (0.50, -0.18, -0.2), 1.65, 0.09, 0.04),
    ]
    for i, (loc, rot, h, r1, r2) in enumerate(branches):
        cyl(f"Br_{i}", r1, r2, h, loc, 8, m["bark"], rot=rot)
    # Rich multi-tone irregular olive foliage canopy (NOT smooth spheres!)
    canopies = [
        ((0.0, 0.0, 5.15), 1.65, (1.28, 1.15, 0.62), m["olive_a"], 1),
        ((1.35, 0.45, 4.45), 1.25, (1.25, 1.05, 0.58), m["olive_b"], 2),
        ((-1.28, -0.35, 4.38), 1.22, (1.18, 1.08, 0.60), m["olive_c"], 3),
        ((0.22, -1.25, 4.65), 1.12, (1.10, 1.15, 0.56), m["olive_b"], 4),
        ((-0.30, 1.18, 4.75), 1.14, (1.16, 1.08, 0.58), m["olive_a"], 5),
        ((0.35, 0.12, 5.85), 0.98, (1.12, 1.02, 0.52), m["olive_c"], 6),
        ((-0.85, 0.68, 5.25), 0.86, (1.08, 0.98, 0.50), m["olive_b"], 7),
        ((0.92, -0.72, 5.10), 0.88, (1.06, 1.02, 0.50), m["olive_a"], 8),
    ]
    for i, (loc, r, sc, cm, seed) in enumerate(canopies):
        blob(f"Canopy_{i}", r, loc, sc, 11, 7, cm, seed=seed)
    export("tree.glb")


# 8. Architectural Travertine Planter with Layered Shrubbery
def build_planter():
    clear()
    m = pal()
    box("Shell", 2.8, 1.18, 0.64, (0, 0, 0.32), m=m["travertine"], bev=0.04)
    box("Rim", 2.90, 1.28, 0.07, (0, 0, 0.66), m=m["bronze"], bev=0.015)
    box("Soil", 2.58, 0.98, 0.06, (0, 0, 0.61), m=m["soil"], bev=0.0)
    shrubs = [
        ((-0.85, 0.06, 0.88), 0.48, (1.15, 0.95, 0.72), m["olive_a"], 11),
        ((0.0, -0.04, 0.98), 0.58, (1.12, 1.0, 0.78), m["olive_b"], 12),
        ((0.88, 0.05, 0.86), 0.46, (1.08, 0.92, 0.72), m["olive_c"], 13),
        ((-0.42, -0.18, 0.84), 0.38, (1.0, 0.95, 0.68), m["olive_b"], 14),
        ((0.46, 0.18, 0.86), 0.40, (1.05, 0.9, 0.68), m["olive_a"], 15),
    ]
    for i, (loc, r, sc, sm, seed) in enumerate(shrubs):
        blob(f"Shrub_{i}", r, loc, sc, 10, 7, sm, seed=seed)
    export("planter.glb")


# 9. Architectural Warm Bronze Bollard Lamp (replaces generic tall street poles!)
def build_lantern():
    clear()
    m = pal()
    cyl("Base", 0.20, 0.16, 0.18, (0, 0, 0.09), 16, m["stone_dark"])
    cyl("PostLow", 0.11, 0.11, 0.65, (0, 0, 0.50), 16, m["steel"])
    cyl("Lens", 0.095, 0.095, 0.24, (0, 0, 0.95), 16, m["warm_led"])
    cyl("Cap", 0.125, 0.115, 0.12, (0, 0, 1.13), 16, m["bronze"])
    export("lantern.glb")


# 10. Architectural Timber Bench
def build_bench():
    clear()
    m = pal()
    for sx in (-0.95, 0.95):
        box(f"Leg_{sx}", 0.16, 0.58, 0.42, (sx, 0, 0.21), m=m["travertine"], bev=0.02)
    for i in range(4):
        box(f"Slat_{i}", 2.55, 0.11, 0.055, (0, -0.20 + i * 0.135, 0.45), m=m["cedar"], bev=0.01)
    box("BackBar", 2.55, 0.05, 0.22, (0, -0.29, 0.72), (-0.16, 0, 0), m=m["cedar"], bev=0.015)
    export("bench.glb")


# 11. Innovation Hub Studio Collaboration Table
def build_collab_table():
    clear()
    m = pal()
    box("Top", 3.4, 1.4, 0.08, (0, 0, 0.76), m=m["cedar"], bev=0.025)
    box("Channel", 1.1, 0.16, 0.03, (0, 0, 0.795), m=m["bronze"], bev=0.005)
    for sx in (-1.28, 1.28):
        box(f"Frame_{sx}", 0.10, 0.98, 0.72, (sx, 0, 0.36), m=m["steel"], bev=0.015)
    export("collab_table.glb")


# 12. Studio Glass & Bronze Whiteboard
def build_whiteboard():
    clear()
    m = pal()
    box("Frame", 4.0, 0.10, 1.85, (0, 0, 1.70), m=m["steel"], bev=0.02)
    box("Trim", 4.06, 0.06, 1.91, (0, 0, 1.70), m=m["bronze"], bev=0.01)
    box("Face", 3.82, 0.04, 1.66, (0, 0.045, 1.70), m=m["board"], bev=0.0)
    for sx in (-1.85, 1.85):
        cyl(f"Post_{sx}", 0.035, 0.035, 2.48, (sx, 0, 1.24), 10, m["steel"])
        box(f"Foot_{sx}", 0.10, 0.80, 0.06, (sx, 0, 0.03), m=m["steel"], bev=0.01)
    export("whiteboard.glb")


# 13. Botanical Boardwalk Pergola
def build_pergola():
    clear()
    m = pal()
    for sx in (-3.6, 3.6):
        for sy in (-2.6, 2.6):
            box(f"Plinth_{sx}_{sy}", 0.48, 0.48, 0.24, (sx, sy, 0.12), m=m["travertine"], bev=0.02)
            box(f"Col_{sx}_{sy}", 0.24, 0.24, 3.65, (sx, sy, 2.02), m=m["steel"], bev=0.02)
    for sy in (-2.6, 2.6):
        box(f"BeamX_{sy}", 7.8, 0.22, 0.28, (0, sy, 3.92), m=m["steel"], bev=0.02)
    for sx in (-3.6, 3.6):
        box(f"BeamY_{sx}", 0.22, 5.8, 0.28, (sx, 0, 3.92), m=m["steel"], bev=0.02)
    for i in range(-9, 10):
        box(f"Rafter_{i}", 0.11, 5.7, 0.18, (i * 0.40, 0, 4.10), m=m["cedar"], bev=0.01)
    export("pergola.glb")


if __name__ == "__main__":
    print(f"Building THE SOLARIUM architectural GLB assets -> {OUT_DIR}")
    build_rotunda()
    build_conservatory()
    build_coffee_table()
    build_lounge_sofa()
    build_stage()
    build_chair()
    build_tree()
    build_planter()
    build_lantern()
    build_bench()
    build_collab_table()
    build_whiteboard()
    build_pergola()
    print("All 13 Solarium architectural GLB assets exported!")

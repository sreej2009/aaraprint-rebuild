"""
Standard 11oz ceramic mug — Reference V1 — supplier dimensions/template pending.

Builds the Blender master, the GLB and manifest.json for the Aaraprint mug 3D preview from the
parameters below. Everything is generated: nothing is copied from an existing model.

    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
        --python assets/3d/mugs/standard-11oz/build-standard-11oz-mug.py

The dimensions are a STANDARD REFERENCE 11oz mug (about 95 mm tall, 82 mm across). They are not
Aaraprint's or a supplier's certified blank. When the supplier drawing and print template arrive,
change the parameters here and re-run: the web preview reads the manifest, so its code does not
change.

Conventions
- Modelled in millimetres, written in metres (1 Blender unit = 1 m; glTF is metres, +Y up).
- The mug stands on the origin; the handle points to -X (Blender). After glTF's axis change
  (Blender (x, y, z) -> glTF (x, z, -y)) the front artwork faces +Z with the handle on the
  viewer's left, as on the existing paired mug photos (front = handle left, back = handle right).
- Angles: theta = atan2(y, x) in Blender's XY plane, degrees; the handle is at theta = 180.
"""

import json
import math
import os
import sys

import bmesh
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_ID = "standard-11oz-mug"
MODEL_VERSION = "1.0.0"
BLEND_NAME = f"{MODEL_ID}.blend"
GLB_NAME = f"{MODEL_ID}.glb"

MM = 0.001  # mm -> m

# ---------------------------------------------------------------- Reference dimensions (mm)

BODY_HEIGHT = 95.0  # base to top of rim
R_OUT = 41.0  # outer body radius (82 mm diameter)
WALL = 4.5  # wall thickness at the rim and body
R_IN = R_OUT - WALL
RIM_R = WALL / 2  # rounded rim: a half round over the wall
FLOOR_Z = 7.0  # inside floor height (base thickness)
INNER_FILLET = 6.0  # inside wall -> floor
OUTER_FILLET = 5.0  # outside wall -> foot
FOOT_IN = 31.0  # foot ring inner radius (unglazed ring from FOOT_IN to R_OUT - OUTER_FILLET)
RECESS_R = 29.0  # underside recess radius
RECESS_Z = 1.5  # underside recess depth

# Radial segments: 96 keeps the silhouette smooth at close zoom with smooth shading, and puts a
# vertex every 3.75 degrees so the print-panel edges fall exactly on edge loops.
SEGMENTS = 96
STEP = 360.0 / SEGMENTS

# ---------------------------------------------------------------- Artwork panels (preview mapping)

# The existing Studio artwork canvas for the standard mugs (2700 x 1050 px, 300 DPI). It is only
# the artwork's coordinate system here: the panel below keeps its proportions, it does not claim
# the physical print area is 228.6 x 88.9 mm.
CANVAS_W, CANVAS_H = 2700, 1050

# Front and Back stay separate artwork sides (as in the Studio and its 2D on-product preview): each
# side gets its own panel on its half of the mug, the handle and a strip around it left clear.
HANDLE_CLEAR_SEGMENTS = 5  # each side of the handle centre: 5 x 3.75 = 18.75 deg (~13.4 mm)
OPPOSITE_GAP_SEGMENTS = 1  # each side of the point opposite the handle: 3.75 deg (~2.7 mm)
HANDLE_THETA = 180.0

# ---------------------------------------------------------------- Handle (mm)

# C-shaped handle path in the handle's plane: (distance from the mug axis, height). Ends sit inside
# the wall (between R_IN and R_OUT), so the handle is joined to the body with no gap and nothing
# shows through the inside.
HANDLE_PATH = [
    (39.0, 79.0),
    (47.0, 81.8),
    (58.0, 80.2),
    (66.0, 70.5),
    (68.6, 55.0),
    (66.0, 39.0),
    (57.5, 26.8),
    (47.0, 22.2),
    (39.0, 23.0),
]
HANDLE_HALF_WIDTH = 6.0  # across the handle (along Y): 12 mm
HANDLE_HALF_THICK = 4.25  # in the handle's plane: 8.5 mm
HANDLE_RING_SEGMENTS = 20
HANDLE_SAMPLES = 56
HANDLE_FLARE = 0.4  # cross-section grows by 40 % where it meets the body: a soft join
HANDLE_FLARE_SPAN = 0.14  # share of the path at each end that flares


# ================================================================= helpers


def arc(cx, cz, r, a0, a1, steps):
    """Points on a circle arc from a0 to a1 degrees (inclusive), profile space (r, z)."""
    out = []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        out.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return out


def band_heights():
    """The artwork band: panel arc length / canvas aspect, centred on the straight outer wall."""
    panel_deg = 180.0 - (HANDLE_CLEAR_SEGMENTS + OPPOSITE_GAP_SEGMENTS) * STEP
    arc_mm = math.radians(panel_deg) * R_OUT
    height = arc_mm * CANVAS_H / CANVAS_W
    wall_bottom, wall_top = OUTER_FILLET, BODY_HEIGHT - RIM_R
    centre = (wall_bottom + wall_top) / 2
    return panel_deg, arc_mm, height, centre - height / 2, centre + height / 2


PANEL_DEG, PANEL_ARC_MM, BAND_H, BAND_Z0, BAND_Z1 = band_heights()

# Side panels, theta ranges (degrees, increasing). u runs with theta for both: seen from the side's
# own view, left to right.
FRONT = (HANDLE_THETA + HANDLE_CLEAR_SEGMENTS * STEP, 360.0 - OPPOSITE_GAP_SEGMENTS * STEP)
BACK = (OPPOSITE_GAP_SEGMENTS * STEP, HANDLE_THETA - HANDLE_CLEAR_SEGMENTS * STEP)


def profile():
    """
    The body's half section (r, z) from the inside floor centre, up the inside, over the rim, down
    the outside and under the foot to the underside centre. Each entry: (r, z, region) where region
    names the faces from this point to the next.
    """
    pts = []

    def add(points, region):
        for p in points:
            if pts and abs(pts[-1][0] - p[0]) < 1e-9 and abs(pts[-1][1] - p[1]) < 1e-9:
                pts[-1] = (p[0], p[1], region)
                continue
            pts.append((p[0], p[1], region))

    # Inside floor: a few rings so the floor shades evenly into the fillet.
    add([(0.0, FLOOR_Z), (10.0, FLOOR_Z), (20.0, FLOOR_Z)], "interior")
    add(arc(R_IN - INNER_FILLET, FLOOR_Z + INNER_FILLET, INNER_FILLET, -90, 0, 6), "interior")
    # Inside wall up to the rim (one extra ring so the long wall shades smoothly).
    add([(R_IN, (FLOOR_Z + INNER_FILLET + BODY_HEIGHT - RIM_R) / 2)], "interior")
    add([(R_IN, BODY_HEIGHT - RIM_R)], "rim")
    # Rounded rim, inside to outside over the top.
    add(arc(R_IN + RIM_R, BODY_HEIGHT - RIM_R, RIM_R, 180, 0, 10), "rim")
    # Outside wall down: above the band, the band, below the band.
    pts[-1] = (pts[-1][0], pts[-1][1], "body")
    add([(R_OUT, BAND_Z1)], "band")
    add([(R_OUT, BAND_Z0)], "body")
    add([(R_OUT, OUTER_FILLET)], "body")
    # Foot fillet, foot ring (unglazed look), underside recess.
    add(arc(R_OUT - OUTER_FILLET, OUTER_FILLET, OUTER_FILLET, 0, -90, 6), "body")
    pts[-1] = (pts[-1][0], pts[-1][1], "base")
    add([(FOOT_IN, 0.0)], "base")
    add([(RECESS_R, RECESS_Z)], "base")
    add([(15.0, RECESS_Z), (0.0, RECESS_Z)], "base")
    return pts


def catmull_rom(points, samples):
    """A smooth curve through `points` (2D), `samples` evenly spaced in parameter, ends included."""
    pts = [points[0]] + list(points) + [points[-1]]
    n = len(points) - 1
    out = []
    for i in range(samples):
        t = i / (samples - 1) * n
        seg = min(int(t), n - 1)
        f = t - seg
        p0, p1, p2, p3 = pts[seg], pts[seg + 1], pts[seg + 2], pts[seg + 3]
        f2, f3 = f * f, f * f * f
        out.append(
            tuple(
                0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * f3)
                for c in range(2)
            )
        )
    return out


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


# ================================================================= materials

MATERIALS = {
    # name: (role, base colour (linear RGB), roughness, coat weight, notes)
    "mug_body": ("body", (0.86, 0.86, 0.84), 0.12, 0.35, "Outer glaze outside the artwork panels"),
    "mug_print_front": ("print-front", (0.86, 0.86, 0.84), 0.12, 0.35, "Front artwork panel: the web app sets the artwork texture"),
    "mug_print_back": ("print-back", (0.86, 0.86, 0.84), 0.12, 0.35, "Back artwork panel: the web app sets the artwork texture"),
    "mug_rim": ("rim", (0.86, 0.86, 0.84), 0.12, 0.35, "Rounded rim"),
    "mug_interior": ("interior", (0.86, 0.86, 0.84), 0.10, 0.35, "Inside wall and floor"),
    "mug_handle": ("handle", (0.86, 0.86, 0.84), 0.12, 0.35, "C-shaped handle"),
    "mug_base": ("base", (0.80, 0.79, 0.76), 0.55, 0.0, "Foot ring and underside (unglazed look)"),
}


def make_material(name, colour, roughness, coat):
    mat = bpy.data.materials.new(name)
    try:
        mat.use_nodes = True  # deprecated (always on) in newer Blender; harmless
    except Exception:
        pass
    nodes = mat.node_tree.nodes
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")
        out = next(n for n in nodes if n.type == "OUTPUT_MATERIAL")
        mat.node_tree.links.new(bsdf.outputs[0], out.inputs[0])
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["IOR"].default_value = 1.5
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    mat.diffuse_color = (*colour, 1.0)
    mat.roughness = roughness
    return mat


# ================================================================= body


def build_body(mats):
    prof = profile()
    bm = bmesh.new()
    uv0 = bm.loops.layers.uv.new("print_uv")
    bm.loops.layers.uv.new("material_uv")

    rings = []
    for r, z, _ in prof:
        if r < 1e-6:
            rings.append([bm.verts.new((0.0, 0.0, z * MM))])
            continue
        ring = []
        for k in range(SEGMENTS):
            a = math.radians(k * STEP)
            ring.append(bm.verts.new((r * math.cos(a) * MM, r * math.sin(a) * MM, z * MM)))
        rings.append(ring)

    index = {name: i for i, name in enumerate(MATERIALS)}

    def panel_of(k):
        lo, hi = k * STEP, (k + 1) * STEP
        if FRONT[0] - 1e-6 <= lo and hi <= FRONT[1] + 1e-6:
            return "front", FRONT
        if BACK[0] - 1e-6 <= lo and hi <= BACK[1] + 1e-6:
            return "back", BACK
        return None, None

    band_faces = {"front": 0, "back": 0}
    for j in range(len(prof) - 1):
        region = prof[j][2]
        a, b = rings[j], rings[j + 1]
        for k in range(SEGMENTS):
            k2 = (k + 1) % SEGMENTS
            if len(a) == 1:
                verts = (a[0], b[k], b[k2])
            elif len(b) == 1:
                verts = (a[k], b[0], a[k2])
            else:
                verts = (a[k], b[k], b[k2], a[k2])
            face = bm.faces.new(verts)
            name = {"interior": "mug_interior", "rim": "mug_rim", "body": "mug_body", "base": "mug_base"}.get(region, "mug_body")
            if region == "band":
                side, span = panel_of(k)
                if side:
                    name = f"mug_print_{side}"
                    band_faces[side] += 1
                    for loop in face.loops:
                        x, y, z = loop.vert.co
                        theta = math.degrees(math.atan2(y, x)) % 360.0
                        if theta < span[0] - 1e-4:
                            theta += 360.0
                        u = (theta - span[0]) / (span[1] - span[0])
                        v = (z / MM - BAND_Z0) / (BAND_Z1 - BAND_Z0)
                        loop[uv0].uv = (min(1.0, max(0.0, u)), min(1.0, max(0.0, v)))
            face.material_index = index[name]

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("mug_body")
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    obj = bpy.data.objects.new("mug_body", mesh)
    return obj, band_faces


# ================================================================= handle


def build_handle(mats):
    path = catmull_rom(HANDLE_PATH, HANDLE_SAMPLES)
    # cumulative length for the flare
    lengths = [0.0]
    for i in range(1, len(path)):
        lengths.append(lengths[-1] + math.dist(path[i], path[i - 1]))
    total = lengths[-1]

    bm = bmesh.new()
    bm.loops.layers.uv.new("print_uv")
    bm.loops.layers.uv.new("material_uv")
    rings = []
    for i, (d, z) in enumerate(path):
        p_prev = path[max(0, i - 1)]
        p_next = path[min(len(path) - 1, i + 1)]
        td, tz = p_next[0] - p_prev[0], p_next[1] - p_prev[1]
        tl = math.hypot(td, tz) or 1.0
        td, tz = td / tl, tz / tl
        nd, nz = -tz, td  # in-plane normal
        s = lengths[i] / total
        flare = 1.0 + HANDLE_FLARE * (1.0 - smoothstep(0.0, HANDLE_FLARE_SPAN, min(s, 1.0 - s)))
        ring = []
        for k in range(HANDLE_RING_SEGMENTS):
            a = 2 * math.pi * k / HANDLE_RING_SEGMENTS
            # a slightly squared ellipse: reads as a moulded handle, not a tube
            ca, sa = math.cos(a), math.sin(a)
            e = 2.6
            cx = math.copysign(abs(ca) ** (2 / e), ca)
            sy = math.copysign(abs(sa) ** (2 / e), sa)
            off_n = cx * HANDLE_HALF_THICK * flare
            off_y = sy * HANDLE_HALF_WIDTH * flare
            dd, zz = d + nd * off_n, z + nz * off_n
            # handle at theta = 180: Blender x = -distance
            ring.append(bm.verts.new((-dd * MM, off_y * MM, zz * MM)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(HANDLE_RING_SEGMENTS):
            k2 = (k + 1) % HANDLE_RING_SEGMENTS
            bm.faces.new((a[k], a[k2], b[k2], b[k]))
    # caps sit inside the wall: closed so the handle is a watertight solid
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("mug_handle")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mats[list(MATERIALS).index("mug_handle")])
    return bpy.data.objects.new("mug_handle", mesh)


# ================================================================= UVs


def material_uvs(obj, print_names):
    """material_uv: a non-overlapping unwrap of the whole mesh (future AO / surface detail).
    print_uv on every non-print face copies it, so no face is left at (0, 0)."""
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    obj.data.uv_layers.active = obj.data.uv_layers["material_uv"]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh = obj.data
    pr, mt = mesh.uv_layers["print_uv"].data, mesh.uv_layers["material_uv"].data
    print_idx = {i for i, m in enumerate(mesh.materials) if m.name in print_names}
    for poly in mesh.polygons:
        if poly.material_index in print_idx:
            continue
        for li in poly.loop_indices:
            pr[li].uv = mt[li].uv
    mesh.uv_layers["print_uv"].active_render = True
    mesh.uv_layers.active = mesh.uv_layers["print_uv"]


def shade(obj):
    mesh = obj.data
    mesh.shade_smooth()
    try:
        mesh.set_sharp_from_angle(angle=math.radians(40))
    except Exception:
        pass


# ================================================================= main


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "MILLIMETERS"

    col = bpy.data.collections.new(f"MUG_{MODEL_ID}")
    scene.collection.children.link(col)

    mats = [make_material(name, c, r, coat) for name, (_, c, r, coat, _) in MATERIALS.items()]
    body, band_faces = build_body(mats)
    handle = build_handle(mats)
    root = bpy.data.objects.new(MODEL_ID, None)
    root.empty_display_size = 0.05
    for o in (root, body, handle):
        col.objects.link(o)
    body.parent = root
    handle.parent = root
    root["modelId"] = MODEL_ID
    root["modelVersion"] = MODEL_VERSION
    root["productionStatus"] = "reference-v1"
    root["label"] = "Reference V1 — supplier dimensions/template pending."

    print_names = {"mug_print_front", "mug_print_back"}
    for o in (body, handle):
        material_uvs(o, print_names)
        shade(o)

    bpy.context.view_layer.update()
    blend_path = os.path.join(HERE, BLEND_NAME)
    glb_path = os.path.join(HERE, GLB_NAME)

    # Export the mug only (no cameras, lights or animation); +Y up, metres.
    bpy.ops.object.select_all(action="DESELECT")
    for o in (root, body, handle):
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_extras=True,
        export_animations=False,
    )
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)

    # ------------------------------------------------------------ metrics and manifest
    deps = bpy.context.evaluated_depsgraph_get()
    tris = verts = 0
    xs, ys, zs = [], [], []
    for o in (body, handle):
        ev = o.evaluated_get(deps)
        m = ev.to_mesh()
        m.calc_loop_triangles()
        tris += len(m.loop_triangles)
        verts += len(m.vertices)
        for v in m.vertices:
            xs.append(v.co.x / MM)
            ys.append(v.co.y / MM)
            zs.append(v.co.z / MM)
        ev.to_mesh_clear()

    def gltf_dir(theta_deg):
        a = math.radians(theta_deg)
        # Blender (cos, sin, 0) -> glTF (x, z, -y)
        return [round(math.cos(a), 6), 0.0, round(-math.sin(a), 6)]

    def side(side_id, label, material, span, view):
        centre = (span[0] + span[1]) / 2
        return {
            "sideId": side_id,
            "label": label,
            "material": material,
            "view": view,
            "thetaStartDeg": round(span[0], 4),
            "thetaEndDeg": round(span[1], 4),
            "centreThetaDeg": round(centre, 4),
            "viewDirection": gltf_dir(centre),
            "arcLengthMm": round(PANEL_ARC_MM, 3),
            "heightMm": round(BAND_H, 3),
            "bottomZMm": round(BAND_Z0, 3),
            "topZMm": round(BAND_Z1, 3),
            "aspect": round(PANEL_ARC_MM / BAND_H, 6),
            "uv": {"uvSet": "TEXCOORD_0", "u0": 0, "u1": 1, "v0": 0, "v1": 1},
            "facesInPanel": band_faces[side_id],
        }

    manifest = {
        "schemaVersion": 1,
        "modelId": MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "productionStatus": "reference-v1",
        "supplierCertified": False,
        "label": "Reference V1 — supplier dimensions/template pending.",
        "statusNote": "Standard reference 11oz ceramic mug, not Aaraprint's or a supplier's certified blank. Dimensions, print area and panel layout are V1 references and change when the supplier drawing and print template arrive (docs/research/MUG_PRODUCTION_SPEC.md §11).",
        "referenceCapacity": {"nominalOz": 11, "status": "reference"},
        "nominalDimensionsMm": {
            "bodyHeight": BODY_HEIGHT,
            "bodyOuterDiameter": R_OUT * 2,
            "wallThickness": WALL,
            "innerDiameterAtRim": round(R_IN * 2, 3),
            "rimRoundRadius": RIM_R,
            "insideFloorHeight": FLOOR_Z,
            "footRingInnerDiameter": FOOT_IN * 2,
            "handleHeight": round(max(z for _, z in HANDLE_PATH) - min(z for _, z in HANDLE_PATH) + 2 * HANDLE_HALF_THICK, 2),
            "handleWidth": HANDLE_HALF_WIDTH * 2,
            "handleThickness": HANDLE_HALF_THICK * 2,
            "overallWidthWithHandle": round(max(xs) - min(xs), 2),
            "overallDepth": round(max(ys) - min(ys), 2),
            "overallHeight": round(max(zs) - min(zs), 2),
        },
        "source": {
            "blend": BLEND_NAME,
            "buildScript": os.path.basename(__file__),
            "glb": GLB_NAME,
            "blenderVersion": bpy.app.version_string,
        },
        "glb": {
            "units": "metres",
            "upAxis": "+Y",
            "origin": "centre of the base",
            "handleDirection": [-1.0, 0.0, 0.0],
            "nodes": {"root": MODEL_ID, "body": "mug_body", "handle": "mug_handle"},
        },
        "artworkCanvas": {
            "widthPx": CANVAS_W,
            "heightPx": CANVAS_H,
            "source": "Existing Studio print config for the standard mugs (2700 x 1050 px, 300 DPI, bleed 0, safe zone 60 px).",
            "note": "Used as the artwork's coordinate system and aspect only. The panel size on this model is a preview mapping, not a statement of the physical print area.",
        },
        "printUv": {
            "uvSet": "TEXCOORD_0",
            "mapping": "Each artwork side has its own material and its own 0..1 UV island: u runs around the mug by arc length (left to right as seen facing that side), v from the bottom (0) to the top (1) of the panel. The island's aspect equals the canvas aspect, so artwork is not stretched.",
            "materialUvSet": "TEXCOORD_1 (non-overlapping unwrap of the whole mesh, for future AO or surface detail)",
            "handleClearanceDeg": round(2 * HANDLE_CLEAR_SEGMENTS * STEP, 4),
            "handleClearanceArcMm": round(math.radians(2 * HANDLE_CLEAR_SEGMENTS * STEP) * R_OUT, 3),
            "oppositeGapDeg": round(2 * OPPOSITE_GAP_SEGMENTS * STEP, 4),
        },
        "artworkSides": [
            side("front", "Front", "mug_print_front", FRONT, "handle on the viewer's left"),
            side("back", "Back", "mug_print_back", BACK, "handle on the viewer's right"),
        ],
        "materialRegions": [
            {"material": name, "role": role, "node": "mug_handle" if role == "handle" else "mug_body", "baseColorLinear": list(c), "roughness": r, "clearcoat": coat, "note": note}
            for name, (role, c, r, coat, note) in MATERIALS.items()
        ],
        "metrics": {
            "triangles": tris,
            "vertices": verts,
            "radialSegments": SEGMENTS,
            "glbBytes": os.path.getsize(glb_path),
            "textures": 0,
        },
    }
    with open(os.path.join(HERE, "manifest.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("MUG_BUILD", json.dumps(manifest["metrics"]), json.dumps(manifest["nominalDimensionsMm"]))


main()

"""
Single fold umbrella — Reference V1 — supplier dimensions/template pending.

Builds the Blender master, the GLB and manifest.json for a generic open single-fold umbrella with an
8-panel canopy, 8 ribs, 8 stretchers, rib tips, a straight shaft and a straight handle. Everything
is generated from the parameters below: nothing is copied or imported from an existing umbrella
model, mockup, recovered asset or third-party mesh.

    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
        --python assets/3d/umbrellas/umbrella-single-fold/build-umbrella-single-fold.py

The 27 in (685.8 mm) reference rib and the ~1200 mm open diameter are GENERIC MODELLING
REFERENCES, not Aaraprint supplier dimensions (docs/research/UMBRELLA_3D_AUDIT.md: no physical
umbrella value is known). The panel count (8) is the most-supported default, not a confirmed fact.

Conventions
- Modelled in millimetres, written in metres (1 Blender unit = 1 m; glTF is metres, +Y up).
- The umbrella stands open, shaft vertical. Its origin is on the shaft axis at the vertical centre
  of its bounding box, so it turns about its own centre in a viewer.
- After glTF's axis change (Blender (x, y, z) -> glTF (x, z, -y)) Panel_01 faces +Z (the front) and
  Panel_05 faces -Z (the back). Panels are numbered to the viewer's right seen from outside:
  Panel_k's centre is at glTF azimuth atan2(x, z) = 45 * (k - 1) degrees.
- Canopy profile: z = -D * ((r - R_IN) / (R_TIP - R_IN)) ** K, with D solved so that the arc
  length along the profile from the crown (r = R_IN) to the rib tip (r = R_TIP) is the reference rib.
  "Rib length" is taken as that surface arc length; the supplier's measuring convention is unknown.

Set UMBRELLA_OUT_DIR to write the outputs somewhere else (to compare a rebuild without overwriting).
"""

import json
import math
import os

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("UMBRELLA_OUT_DIR") or HERE
PRODUCT_ID = "umbrella-single-fold"
MODEL_ID = "umbrella-single-fold-reference-v1"
MODEL_VERSION = "1.0.0"
BLEND_NAME = f"{MODEL_ID}.blend"
GLB_NAME = f"{MODEL_ID}.glb"
LABEL = "Reference V1 — supplier dimensions/template pending."

MM = 0.001

# ---------------------------------------------------------------- Reference dimensions (mm)

REF_RIB_IN = 27.0
REF_RIB_MM = 685.8  # 27 in
OPEN_DIAMETER = 1200.0  # rib tip to opposite rib tip, seen from above
PANELS = 8

R_TIP = OPEN_DIAMETER / 2  # rib tips
R_IN = 6.0  # the canopy's crown opening, hidden under the ferrule
K = 1.85  # profile exponent: a rounded crown, curving down more towards the edge (1.6 read as a cone)
SCALLOP = 0.05  # fabric pulled in between ribs, at the hem (share of the radius)
HEM_LIFT = 9.0  # the hem rises this much between rib tips (mm)
FABRIC = 0.8  # canopy shell thickness (mm)

# Frame
SHAFT_R = 5.0  # 10 mm shaft
NOTCH_R, NOTCH_H = 16.0, 24.0  # top notch (hub) under the crown
HUB_R = 13.0  # ribs start here, inside the top notch
RIB_R = 2.0  # 4 mm ribs
RIB_DROP = 3.2  # rib centre below the fabric
STRETCHER_R = 1.7
STRETCHER_AT = 0.42  # stretchers meet the ribs this far along (share of the rib)
STRETCHER_DROP = 170.0  # runner this far below the rib joint
RUNNER_R, RUNNER_H = 12.0, 44.0
TIP_R, TIP_L = 3.0, 15.0  # rib tips
FERRULE_R0, FERRULE_R1, FERRULE_H = 7.5, 5.0, 46.0
SHAFT_LENGTH_BELOW_CROWN = 690.0  # crown to the top of the handle
HANDLE_L = 125.0
HANDLE_R = 15.5  # straight foam grip

# Mesh density (the canopy gets most of it)
NU = 16  # across one panel
NV = 28  # along one panel, crown to hem
RIB_RINGS = 36
TUBE_SIDES = 6


# ================================================================= profile


def profile_z(r, D):
    t = max(0.0, (r - R_IN) / (R_TIP - R_IN))
    return -D * t**K


def arc_length(D, r0=R_IN, r1=R_TIP, n=4000):
    total, prev = 0.0, (r0, profile_z(r0, D))
    for i in range(1, n + 1):
        r = r0 + (r1 - r0) * i / n
        p = (r, profile_z(r, D))
        total += math.dist(p, prev)
        prev = p
    return total


def solve_depth():
    lo, hi = 0.0, 1000.0
    for _ in range(80):
        mid = (lo + hi) / 2
        if arc_length(mid) < REF_RIB_MM:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


DEPTH = solve_depth()


def r_at_arc(s, n=4000):
    """Radius at arc length s from the crown, along the profile."""
    total, prev_r, prev = 0.0, R_IN, (R_IN, profile_z(R_IN, DEPTH))
    for i in range(1, n + 1):
        r = R_IN + (R_TIP - R_IN) * i / n
        p = (r, profile_z(r, DEPTH))
        seg = math.dist(p, prev)
        if total + seg >= s:
            f = (s - total) / seg if seg else 0
            return prev_r + (r - prev_r) * f
        total += seg
        prev_r, prev = r, p
    return R_TIP


# Rows along a panel, even in arc length (so the dense part is where the curvature is).
ROW_R = [r_at_arc(REF_RIB_MM * j / NV) for j in range(NV + 1)]

# ---------------------------------------------------------------- vertical layout and centring

FERRULE_TOP = FERRULE_H - 2.0
HANDLE_BOTTOM = -SHAFT_LENGTH_BELOW_CROWN - HANDLE_L
Z_SHIFT = -(FERRULE_TOP + HANDLE_BOTTOM) / 2  # bounding-box centre to z = 0


def V(x, y, z):
    return Vector((x * MM, y * MM, (z + Z_SHIFT) * MM))


RIB_THETA = [247.5 + 45.0 * k for k in range(PANELS)]  # Rib_k: left edge of Panel_k seen from outside


def canopy_point(theta_deg, r, u):
    """A point on the canopy at rib-row radius r, u across the panel (0 = left rib, 1 = right rib)."""
    t = (r - R_IN) / (R_TIP - R_IN)
    f = 1.0 - SCALLOP * t * math.sin(math.pi * u)
    z = profile_z(r, DEPTH) + HEM_LIFT * math.sin(math.pi * u) * t**8
    a = math.radians(theta_deg)
    return (f * r * math.cos(a), f * r * math.sin(a), z)


def rib_point(theta_deg, r):
    """The rib centre: under the fabric, along the profile's inward normal."""
    eps = 0.5
    dz = (profile_z(r + eps, DEPTH) - profile_z(max(R_IN, r - eps), DEPTH)) / (2 * eps)
    n_r, n_z = -dz, 1.0
    length = math.hypot(n_r, n_z)
    n_r, n_z = n_r / length, n_z / length
    rr, zz = r - n_r * RIB_DROP, profile_z(r, DEPTH) - n_z * RIB_DROP
    a = math.radians(theta_deg)
    return (rr * math.cos(a), rr * math.sin(a), zz)


# ================================================================= materials

MATERIALS = {
    # name: (role, base colour (linear), roughness, metalness, extra)
    "umbrella_canopy_outside": ("canopy-outside", (0.30, 0.30, 0.31), 0.82, 0.0, {"sheen": 0.45}),
    "umbrella_canopy_inside": ("canopy-inside", (0.20, 0.20, 0.21), 0.86, 0.0, {"sheen": 0.25}),
    "umbrella_frame": ("frame-metal", (0.70, 0.71, 0.73), 0.32, 1.0, {}),
    "umbrella_handle": ("handle", (0.025, 0.025, 0.026), 0.78, 0.0, {}),
    "umbrella_tips": ("tips", (0.02, 0.02, 0.02), 0.42, 0.0, {"coat": 0.2}),
}


def make_material(name, colour, roughness, metalness, extra):
    mat = bpy.data.materials.new(name)
    try:
        mat.use_nodes = True  # deprecated (always on) in newer Blender; harmless
    except Exception:
        pass
    bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = mat.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
        out = next(n for n in mat.node_tree.nodes if n.type == "OUTPUT_MATERIAL")
        mat.node_tree.links.new(bsdf.outputs[0], out.inputs[0])
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metalness
    if "sheen" in extra and "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = extra["sheen"]
        bsdf.inputs["Sheen Roughness"].default_value = 0.5
    if "coat" in extra and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = extra["coat"]
        bsdf.inputs["Coat Roughness"].default_value = 0.1
    mat.use_backface_culling = True  # closed or shelled geometry: single-sided in the GLB
    mat.diffuse_color = (*colour, 1.0)
    mat.roughness = roughness
    mat.metallic = metalness
    return mat


# ================================================================= canopy panels


def build_panel(index, mats):
    """Panel_k: one gore between Rib_k and Rib_k+1, with a thin fabric shell (outside / inside)."""
    theta_a = RIB_THETA[index]
    theta_b = theta_a + 45.0
    bm = bmesh.new()
    uv_panel = bm.loops.layers.uv.new("panel_uv")
    uv_atlas = bm.loops.layers.uv.new("canopy_atlas")

    grid = [[canopy_point(theta_a + (theta_b - theta_a) * i / NU, ROW_R[j], i / NU) for i in range(NU + 1)] for j in range(NV + 1)]

    # Flattened, proportion-keeping panel coordinates (mm): along = distance down the centre line
    # from the crown, across = signed distance along each row from the centre line.
    mid = NU // 2
    along = [0.0]
    for j in range(1, NV + 1):
        along.append(along[-1] + math.dist(grid[j][mid], grid[j - 1][mid]))
    centre_length = along[-1]
    flat = []
    for j in range(NV + 1):
        row = [0.0] * (NU + 1)
        for i in range(mid + 1, NU + 1):
            row[i] = row[i - 1] + math.dist(grid[j][i], grid[j][i - 1])
        for i in range(mid - 1, -1, -1):
            row[i] = row[i + 1] - math.dist(grid[j][i], grid[j][i + 1])
        flat.append(row)
    half_width = max(abs(v) for row in flat for v in row)

    verts = [[bm.verts.new(V(*grid[j][i])) for i in range(NU + 1)] for j in range(NV + 1)]
    # Atlas: 4 x 2 cells (Panel_01-04 top row, 05-08 bottom row), one uniform scale for all panels.
    col, row_ = index % 4, index // 4
    atlas_scale = min(0.25 / (2 * half_width / centre_length), 0.5) / centre_length * 0.94
    cell_cx, cell_top = (col + 0.5) * 0.25, 1.0 - row_ * 0.5 - 0.5 * 0.03
    for j in range(NV):
        for i in range(NU):
            # Counter-clockwise seen from outside: the outside normal points up and out.
            quad = (verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i])
            face = bm.faces.new(quad)
            face.material_index = 0
            for loop, (jj, ii) in zip(face.loops, ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))):
                # panel_uv: v = 1 at the crown, 0 at the hem (artwork upright seen from outside);
                # u = 0.5 on the centre line, left to right seen from outside. Same scale both ways.
                loop[uv_panel].uv = (0.5 + flat[jj][ii] / centre_length, 1.0 - along[jj] / centre_length)
                loop[uv_atlas].uv = (cell_cx + flat[jj][ii] * atlas_scale, cell_top - along[jj] * atlas_scale)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Outside must face up/out: check a face in the middle of the panel.
    probe = verts[NV // 2][mid].link_faces[0]
    probe.normal_update()
    c = probe.calc_center_median()
    if probe.normal.dot(Vector((c.x, c.y, 0)).normalized() + Vector((0, 0, 1))) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(f"Panel_{index + 1:02d}")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mats["umbrella_canopy_outside"])
    mesh.materials.append(mats["umbrella_canopy_inside"])
    obj = bpy.data.objects.new(f"Panel_{index + 1:02d}", mesh)
    # The fabric's thickness: the shell inside the outer surface takes the inside material.
    mod = obj.modifiers.new("fabric", "SOLIDIFY")
    mod.thickness = FABRIC * MM
    mod.offset = -1.0
    mod.use_even_offset = True
    mod.material_offset = 1
    mod.material_offset_rim = 1
    info = {"centreLineMm": centre_length, "halfWidthMm": half_width, "hemWidthMm": flat[NV][NU] - flat[NV][0], "atlasCell": [col, row_]}
    return obj, info


# ================================================================= tubes and solids


def tube(name, points, radius, sides, mat, cap_start=True, cap_end=True, radii=None):
    """A tube swept along a polyline (parallel-transport frames), closed at the ends."""
    bm = bmesh.new()
    pts = [Vector(p) for p in points]
    rings = []
    tangent_prev = None
    normal = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if normal is None:
            helper = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            normal = t.cross(helper).normalized()
        else:
            normal = (normal - t * normal.dot(t)).normalized()
        binormal = t.cross(normal)
        rad = radii[i] if radii else radius
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            q = p + (normal * math.cos(a) + binormal * math.sin(a)) * rad
            ring.append(bm.verts.new(V(q.x, q.y, q.z)))
        rings.append(ring)
        tangent_prev = t
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(sides):
            k2 = (k + 1) % sides
            bm.faces.new((a[k], a[k2], b[k2], b[k]))
    if cap_start:
        bm.faces.new(rings[0][::-1])
    if cap_end:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return bpy.data.objects.new(name, mesh)


def lathe(name, profile, segments, mat):
    """A closed solid of revolution about the shaft axis from (r, z) points, top to bottom."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-6:
            rings.append([bm.verts.new(V(0, 0, z))])
            continue
        rings.append([bm.verts.new(V(r * math.cos(2 * math.pi * k / segments), r * math.sin(2 * math.pi * k / segments), z)) for k in range(segments)])
    for j in range(len(rings) - 1):
        a, b = rings[j], rings[j + 1]
        for k in range(segments):
            k2 = (k + 1) % segments
            if len(a) == 1:
                bm.faces.new((a[0], b[k2], b[k]))
            elif len(b) == 1:
                bm.faces.new((a[k], a[k2], b[0]))
            else:
                bm.faces.new((a[k], a[k2], b[k2], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    return bpy.data.objects.new(name, mesh)


def cylinder(name, r, z_top, z_bottom, segments, mat):
    return lathe(name, [(0.0, z_top), (r, z_top), (r, z_bottom), (0.0, z_bottom)], segments, mat)


# ================================================================= build


def shade(obj, angle):
    obj.data.shade_smooth()
    try:
        obj.data.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:
        pass


def collection(name, parent):
    col = bpy.data.collections.new(name)
    parent.children.link(col)
    return col


def empty(name, parent_obj, col):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.05
    col.objects.link(e)
    if parent_obj:
        e.parent = parent_obj
    return e


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "MILLIMETERS"

    mats = {name: make_material(name, c, r, m, extra) for name, (_, c, r, m, extra) in MATERIALS.items()}

    top = collection("Umbrella", scene.collection)
    root = empty(PRODUCT_ID, None, top)
    groups = {name: empty(name, root, top) for name in ("Canopy", "Frame", "Tips", "Handle")}
    root["productId"] = PRODUCT_ID
    root["modelId"] = MODEL_ID
    root["modelVersion"] = MODEL_VERSION
    root["productionStatus"] = "reference-v1"
    root["label"] = LABEL

    def add(obj, group, smooth_angle):
        top.objects.link(obj)
        obj.parent = groups[group]
        shade(obj, smooth_angle)
        return obj

    panels, panel_info = [], []
    for k in range(PANELS):
        obj, info = build_panel(k, mats)
        panels.append(add(obj, "Canopy", 70))
        panel_info.append(info)

    # Shaft from inside the handle to inside the ferrule.
    add(cylinder("Shaft", SHAFT_R, FERRULE_TOP - 10.0, -SHAFT_LENGTH_BELOW_CROWN - 30.0, 16, mats["umbrella_frame"]), "Frame", 40)
    # Top notch (hub) under the crown, and the runner the stretchers meet.
    notch_top = profile_z(R_IN, DEPTH) - FABRIC - 0.5
    add(lathe("TopNotch", [(0.0, notch_top), (NOTCH_R - 2, notch_top), (NOTCH_R, notch_top - 2), (NOTCH_R, notch_top - NOTCH_H + 3), (NOTCH_R - 4, notch_top - NOTCH_H), (0.0, notch_top - NOTCH_H)], 24, mats["umbrella_tips"]), "Frame", 50)

    rib_joint_r = r_at_arc(STRETCHER_AT * REF_RIB_MM)
    runner_z = rib_point(0, rib_joint_r)[2] - STRETCHER_DROP
    add(lathe("Runner", [(0.0, runner_z + RUNNER_H / 2), (RUNNER_R - 3, runner_z + RUNNER_H / 2), (RUNNER_R, runner_z + RUNNER_H / 2 - 4), (RUNNER_R, runner_z - RUNNER_H / 2 + 4), (RUNNER_R - 3, runner_z - RUNNER_H / 2), (0.0, runner_z - RUNNER_H / 2)], 24, mats["umbrella_tips"]), "Frame", 50)

    ribs, stretchers, tips = [], [], []
    for k, theta in enumerate(RIB_THETA):
        rib_r = [HUB_R + (R_TIP - HUB_R) * (i / RIB_RINGS) ** 0.85 for i in range(RIB_RINGS + 1)]
        rib = add(tube(f"Rib_{k + 1:02d}", [rib_point(theta, r) for r in rib_r], RIB_R, TUBE_SIDES, mats["umbrella_frame"]), "Frame", 50)
        ribs.append(rib)
        # Stretcher: runner to the rib joint.
        a = math.radians(theta)
        start = (RUNNER_R * 0.8 * math.cos(a), RUNNER_R * 0.8 * math.sin(a), runner_z)
        end = rib_point(theta, rib_joint_r)
        steps = [tuple(start[c] + (end[c] - start[c]) * i / 3 for c in range(3)) for i in range(4)]
        stretchers.append(add(tube(f"Stretcher_{k + 1:02d}", steps, STRETCHER_R, TUBE_SIDES, mats["umbrella_frame"]), "Frame", 50))
        # Rib tip: a short cap on the rib's end, along its direction, rounded off.
        p1 = Vector(rib_point(theta, R_TIP))
        p0 = Vector(rib_point(theta, R_TIP - 4.0))
        d = (p1 - p0).normalized()
        tip_pts = [p1 - d * 2.0, p1 + d * (TIP_L * 0.55), p1 + d * (TIP_L * 0.85), p1 + d * TIP_L]
        tips.append(add(tube(f"Tip_{k + 1:02d}", [tuple(p) for p in tip_pts], TIP_R, 8, mats["umbrella_tips"], radii=[TIP_R, TIP_R, TIP_R * 0.75, TIP_R * 0.25]), "Tips", 60))

    # Ferrule on top of the crown.
    crown = profile_z(R_IN, DEPTH)
    add(lathe("Ferrule", [(0.0, FERRULE_TOP), (FERRULE_R1 * 0.6, FERRULE_TOP), (FERRULE_R1, FERRULE_TOP - 2.5), (FERRULE_R0, crown + 6.0), (FERRULE_R0 + 3.0, crown + 1.0), (FERRULE_R0 + 2.0, crown - 1.0), (0.0, crown - 1.0)], 20, mats["umbrella_tips"]), "Tips", 50)

    # Handle: a straight foam grip with a collar and an end cap.
    h_top = -SHAFT_LENGTH_BELOW_CROWN
    grip = [
        (0.0, h_top + 12.0),
        (SHAFT_R + 2.0, h_top + 12.0),
        (11.0, h_top + 4.0),
        (12.0, h_top),
        (HANDLE_R - 1.0, h_top - 4.0),
        (HANDLE_R, h_top - 14.0),
        (HANDLE_R + 1.0, h_top - 60.0),
        (HANDLE_R, h_top - 104.0),
        (HANDLE_R - 0.5, h_top - 112.0),
        (HANDLE_R - 2.5, h_top - 119.0),
        (HANDLE_R - 6.0, h_top - HANDLE_L + 1.5),
        (HANDLE_R - 9.0, h_top - HANDLE_L),
        (0.0, h_top - HANDLE_L),
    ]
    add(lathe("Handle", grip, 32, mats["umbrella_handle"]), "Handle", 35)

    bpy.context.view_layer.update()
    glb_path = os.path.join(OUT_DIR, GLB_NAME)
    blend_path = os.path.join(OUT_DIR, BLEND_NAME)

    bpy.ops.object.select_all(action="DESELECT")
    for o in top.objects:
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
    by_group = {}
    lo, hi = Vector((1e9, 1e9, 1e9)), Vector((-1e9, -1e9, -1e9))
    for o in top.objects:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        m = ev.to_mesh()
        m.calc_loop_triangles()
        tris += len(m.loop_triangles)
        verts += len(m.vertices)
        group = o.parent.name
        by_group[group] = by_group.get(group, 0) + len(m.loop_triangles)
        for v in m.vertices:
            w = o.matrix_world @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
        ev.to_mesh_clear()
    size = (hi - lo) / MM

    def gltf_azimuth(theta_deg):
        a = math.radians(theta_deg)
        x, z = math.cos(a), -math.sin(a)
        return round(math.degrees(math.atan2(x, z)), 4) % 360.0

    def panel_entry(k):
        centre = RIB_THETA[k] + 22.5
        info = panel_info[k]
        return {
            "panel": f"Panel_{k + 1:02d}",
            "material": "umbrella_canopy_outside",
            "insideMaterial": "umbrella_canopy_inside",
            "centreAzimuthDeg": gltf_azimuth(centre),
            "betweenRibs": [f"Rib_{k + 1:02d}", f"Rib_{(k + 1) % PANELS + 1:02d}"],
            "centreLineMm": round(info["centreLineMm"], 2),
            "hemWidthMm": round(info["hemWidthMm"], 2),
            "atlasCell": {"column": info["atlasCell"][0], "row": info["atlasCell"][1]},
        }

    manifest = {
        "schemaVersion": 1,
        "productId": PRODUCT_ID,
        "modelId": MODEL_ID,
        "modelVersion": MODEL_VERSION,
        "status": "reference-v1",
        "productionStatus": "reference-v1",
        "supplierCertified": False,
        "supplierTemplateStatus": "pending",
        "label": LABEL,
        "statusNote": "Generic open single-fold umbrella built for the Aaraprint rebuild, not Aaraprint's or a supplier's certified blank. The 27 in rib and ~1200 mm open diameter are generic modelling references; the canopy profile is solved from them. Panel count, canopy depth, rib measuring convention, the print template and Front/Back meaning are all pending supplier confirmation (docs/research/UMBRELLA_3D_AUDIT.md, docs/research/UMBRELLA_3D_V1_REPORT.md).",
        "reference": {
            "ribIn": REF_RIB_IN,
            "ribMm": REF_RIB_MM,
            "ribConvention": "Arc length along the canopy surface from the crown (r = 6 mm) to the rib tip. The supplier's rib-measuring convention is UNKNOWN.",
            "openDiameterMm": OPEN_DIAMETER,
            "openDiameterConvention": "Rib tip to opposite rib tip, seen from above.",
            "panelCount": PANELS,
            "panelCountStatus": "INFERRED: the most-supported default (two underside photos and the original site's display code). Not confirmed by the supplier.",
            "type": "standard single-fold umbrella, straight shaft, straight handle",
        },
        "artworkMapping": {
            "mode": "front-back-reference-panels",
            "status": "reference-v1 modelling assumption, NOT a production print template",
            "front": {"panel": "Panel_01", "surface": "exterior", "centreAzimuthDeg": 0.0},
            "back": {"panel": "Panel_05", "surface": "exterior", "centreAzimuthDeg": 180.0},
            "note": "Front = one exterior canopy panel; Back = the opposite exterior panel. The original Studio labels the umbrella Back 'Inside panel' (UMBRELLA_3D_AUDIT.md §4); this Reference V1 does not model inside printing. No full-canopy wrap, inside printing, supplier panel numbering, bleed, safe zone or seam allowance is assumed. The supplier template replaces this.",
            "notAssumed": ["full-canopy wrap", "inside printing", "supplier panel numbering", "production bleed", "production safe zone", "seam allowance", "printable area"],
        },
        "uv": {
            "panel_uv": "TEXCOORD_0. One island per panel, each in 0..1: v = 1 at the crown, 0 at the hem (artwork upright seen from outside); u = 0.5 on the panel's centre line, increasing to the viewer's right seen from outside. Flattened by distance along the centre line and along each row, one scale for u and v, so a rectangle in UV is a rectangle of the same proportions on the panel. The island is a gore shape (narrow at the crown).",
            "canopy_atlas": "TEXCOORD_1. All 8 panels in one 0..1 space, 4 x 2 cells (Panel_01-04 top row, Panel_05-08 bottom row), one uniform scale for all panels: for a future full-canopy or per-panel template.",
            "panelUvMmPerUnit": round(panel_info[0]["centreLineMm"], 2),
            "inside": "The inside shell carries the same UVs (mirrored seen from inside) with its own material: no artwork reaches it unless a mapping targets umbrella_canopy_inside.",
        },
        "dimensionsMm": {
            "openDiameterAtRibTips": round(2 * R_TIP, 2),
            "boundingWidthX": round(size.x, 2),
            "boundingDepthY": round(size.y, 2),
            "overallHeight": round(size.z, 2),
            "canopyDepth": round(DEPTH, 2),
            "canopyProfile": f"z = -{round(DEPTH, 2)} * ((r - {R_IN}) / {R_TIP - R_IN}) ** {K}",
            "shaftDiameter": SHAFT_R * 2,
            "ribDiameter": RIB_R * 2,
            "stretcherDiameter": STRETCHER_R * 2,
            "handleLength": HANDLE_L,
            "handleDiameter": HANDLE_R * 2,
            "fabricThickness": FABRIC,
        },
        "glb": {
            "file": GLB_NAME,
            "units": "metres",
            "upAxis": "+Y",
            "origin": "on the shaft axis at the vertical centre of the bounding box",
            "frontDirection": [0.0, 0.0, 1.0],
            "hierarchy": {"root": PRODUCT_ID, "groups": ["Canopy", "Frame", "Tips", "Handle"]},
        },
        "source": {"blend": BLEND_NAME, "buildScript": os.path.basename(__file__), "glb": GLB_NAME, "blenderVersion": bpy.app.version_string},
        "panels": [panel_entry(k) for k in range(PANELS)],
        "materialRegions": [
            {"material": name, "role": role, "baseColorLinear": list(c), "roughness": r, "metalness": m, **({"sheen": extra["sheen"]} if "sheen" in extra else {}), **({"clearcoat": extra["coat"]} if "coat" in extra else {})}
            for name, (role, c, r, m, extra) in MATERIALS.items()
        ],
        "counts": {"panels": len(panels), "ribs": len(ribs), "stretchers": len(stretchers), "ribTips": len(tips)},
        "metrics": {"triangles": tris, "vertices": verts, "trianglesByGroup": by_group, "glbBytes": os.path.getsize(glb_path), "materials": len(MATERIALS), "textures": 0},
    }
    with open(os.path.join(OUT_DIR, "manifest.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("UMBRELLA_BUILD", json.dumps(manifest["metrics"]), json.dumps(manifest["dimensionsMm"]))


main()

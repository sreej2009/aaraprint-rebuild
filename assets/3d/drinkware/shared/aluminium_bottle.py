"""
Aluminium water bottle builder (Drinkware V1) — Reference V1 — supplier dimensions/template pending.

One parametric builder for every reference aluminium bottle: the per-size scripts
(aluminium-bottle-500ml/build-aluminium-bottle-500ml.py, aluminium-bottle-1l/build-aluminium-bottle-1l.py)
only hold their reference dimensions and call `build()`. Everything is generated: nothing is copied
from an existing model, mockup or recovered asset.

The dimensions are GENERIC REFERENCES, not Aaraprint's or a supplier's certified blanks. When a
supplier drawing arrives, change that size's parameters and re-run its script: the web preview reads
the manifest, and where the artwork goes is decided by that size's print-mapping.json, not here.

The model carries one print surface: the straight outer wall, with a UV that runs once around the
bottle (u, by angle) and up the wall (v, by height).

Conventions
- Modelled in millimetres, written in metres (1 Blender unit = 1 m; glTF is metres, +Y up).
- The bottle stands on the origin. After glTF's axis change (Blender (x, y, z) -> glTF (x, z, -y)),
  the bottle's front faces +Z.
- Azimuth (used in the manifest and print-mapping.json): the angle around the bottle's axis in glTF
  space, atan2(x, z) in degrees: 0 = facing +Z (the front), 90 = +X, 180 = the back. It increases
  to the viewer's right whichever side the viewer faces. In Blender's XY plane,
  azimuth = theta - 270 where theta = atan2(y, x).

Spec fields (millimetres unless noted)
- model_id, model_version, capacity_ml, capacity_label ("500ml", as in the catalogue), status_note
- r_body, base_fillet, base_ring_r, base_dome, wall_top, shoulder_top, shoulder_ctrl (rise above the
  wall top, drop below the shoulder top), r_neck, bead_r, bead_z (bottom, top), neck_top,
  wall_thickness, print_rings (heights of extra rings on the straight wall)
- cap_r, cap_z (bottom, top), cap_edge, cap_ribs, cap_rib_depth
- loop_centre_z, loop_half_w, loop_half_h, loop_tube_in_plane, loop_tube_depth, loop_samples, loop_ring
- segments, cap_segments, uv_seam_azimuth (degrees)
"""

import json
import math
import os

import bmesh
import bpy

MM = 0.001  # mm -> m

MATERIALS = {
    # name: (role, base colour (linear RGB), roughness, metalness, coat weight, notes)
    "bottle_body": ("body", (0.90, 0.90, 0.89), 0.34, 0.25, 0.5, "Coated aluminium outside the print surface: shoulder and base edge"),
    "bottle_print": ("print-wall", (0.90, 0.90, 0.89), 0.34, 0.25, 0.5, "Straight outer wall: the web app lays the Front and Back artwork over the body colour here (print-mapping.json)"),
    "bottle_base": ("base", (0.86, 0.86, 0.85), 0.55, 0.25, 0.0, "Underside"),
    "bottle_neck": ("neck", (0.78, 0.79, 0.80), 0.28, 1.0, 0.0, "Bare aluminium neck and bead (not coloured)"),
    "bottle_cap": ("cap", (0.02, 0.02, 0.02), 0.5, 0.0, 0.15, "Screw cap and carry loop (moulded plastic)"),
}


# ================================================================= helpers


def arc(cx, cz, r, a0, a1, steps):
    """Points on a circle arc from a0 to a1 degrees (inclusive), profile space (r, z)."""
    out = []
    for i in range(steps + 1):
        a = math.radians(a0 + (a1 - a0) * i / steps)
        out.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return out


def bezier(p0, p1, p2, p3, steps):
    out = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1 - t
        out.append(tuple(mt**3 * p0[c] + 3 * mt * mt * t * p1[c] + 3 * mt * t * t * p2[c] + t**3 * p3[c] for c in range(2)))
    return out


def azimuth_of_theta(theta_deg):
    return (theta_deg - 270.0 + 180.0) % 360.0 - 180.0


def body_profile(S):
    """
    The body's outer half section (r, z), from the underside centre, out under the base, up the
    wall, over the shoulder and up the neck to its (hidden) top. Each entry: (r, z, region) where
    region names the faces from this point to the next.
    """
    pts = []

    def add(points, region):
        for p in points:
            if pts and abs(pts[-1][0] - p[0]) < 1e-9 and abs(pts[-1][1] - p[1]) < 1e-9:
                pts[-1] = (p[0], p[1], region)
                continue
            pts.append((p[0], p[1], region))

    # Underside: a shallow dome from the centre down to the standing ring.
    add([(0.0, S.base_dome), (9.0, S.base_dome * 0.86), (18.0, S.base_dome * 0.5), (S.base_ring_r, 0.0)], "base")
    # Standing ring out to the base fillet.
    add([(S.r_body - S.base_fillet, 0.0)], "body")
    add(arc(S.r_body - S.base_fillet, S.base_fillet, S.base_fillet, -90, 0, 6), "body")
    # Straight wall: the print surface (a few rings so it shades evenly and the UV stays linear).
    pts[-1] = (pts[-1][0], pts[-1][1], "print")
    for z in S.print_rings:
        add([(S.r_body, z)], "print")
    add([(S.r_body, S.wall_top)], "body")
    # Shoulder: a rounded dome easing into the neck (tangent vertical at both ends).
    rise, drop = S.shoulder_ctrl
    add(bezier((S.r_body, S.wall_top), (S.r_body, S.wall_top + rise), (S.r_neck, S.shoulder_top - drop), (S.r_neck, S.shoulder_top), 18)[1:], "body")
    pts[-1] = (pts[-1][0], pts[-1][1], "neck")
    # Neck with a rolled bead under the cap (bare aluminium), then up inside the cap.
    add([(S.r_neck, S.bead_z[0])], "neck")
    bead_steps = 8
    add(
        [(S.r_neck + (S.bead_r - S.r_neck) * math.sin(math.pi * t / bead_steps), S.bead_z[0] + (S.bead_z[1] - S.bead_z[0]) * t / bead_steps) for t in range(1, bead_steps + 1)],
        "neck",
    )
    add([(S.r_neck, S.neck_top), (0.0, S.neck_top)], "neck")
    return pts


def cap_profile(S):
    """The cap's half section (r, z): underside ring, side wall, rounded top edge, top."""
    z0, z1 = S.cap_z
    # Closed underneath (hidden by the neck): the cap is a watertight solid.
    pts = [(0.0, z0 + 0.2, "under"), (S.r_neck + 0.2, z0, "under"), (S.cap_r - 0.6, z0, "side"), (S.cap_r, z0 + 0.6, "side")]
    for z in (z0 + 6.0, z0 + 12.0):
        pts.append((S.cap_r, z, "side"))
    pts.append((S.cap_r, z1 - S.cap_edge, "side"))
    for r, z in arc(S.cap_r - S.cap_edge, z1 - S.cap_edge, S.cap_edge, 0, 90, 6)[1:]:
        pts.append((r, z, "top"))
    pts += [(10.0, z1, "top"), (0.0, z1, "top")]
    return pts


# ================================================================= materials


def make_material(name, colour, roughness, metalness, coat):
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
    bsdf.inputs["Metallic"].default_value = metalness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    mat.diffuse_color = (*colour, 1.0)
    mat.roughness = roughness
    mat.metallic = metalness
    return mat


# ================================================================= revolve


def revolve(name, prof, region_material, segments, uv_for, radius_at=None):
    """A closed surface of revolution from a profile. `uv_for(theta, z, region, k_edge)` gives each
    loop's UV; `radius_at(r, k, region)` may modulate the radius (cap ribs)."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("print_uv")
    step = 360.0 / segments
    rings = []
    for r, z, region in prof:
        if r < 1e-6:
            rings.append([bm.verts.new((0.0, 0.0, z * MM))])
            continue
        ring = []
        for k in range(segments):
            a = math.radians(k * step)
            rr = radius_at(r, k, region) if radius_at else r
            ring.append(bm.verts.new((rr * math.cos(a) * MM, rr * math.sin(a) * MM, z * MM)))
        rings.append(ring)

    names = list(region_material.values())
    counts = {}
    for j in range(len(prof) - 1):
        region = prof[j][2]
        a, b = rings[j], rings[j + 1]
        za, zb = prof[j][1], prof[j + 1][1]
        for k in range(segments):
            k2 = (k + 1) % segments
            if len(a) == 1:
                verts, ks, zs = (a[0], b[k], b[k2]), (k + 0.5, k, k + 1), (za, zb, zb)
            elif len(b) == 1:
                verts, ks, zs = (a[k], b[0], a[k2]), (k, k + 0.5, k + 1), (za, zb, za)
            else:
                verts, ks, zs = (a[k], b[k], b[k2], a[k2]), (k, k, k + 1, k + 1), (za, zb, zb, za)
            face = bm.faces.new(verts)
            mat = region_material[region]
            face.material_index = names.index(mat) if mat in names else 0
            counts[mat] = counts.get(mat, 0) + 1
            # Per-face UVs from the segment index, so the seam column gets u = 1 on its far edge.
            for loop, kk, zz in zip(face.loops, ks, zs):
                loop[uv].uv = uv_for(kk * step, zz, region, k * step)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return mesh, counts


def build_body(S, mats):
    def u_of_theta(theta_deg):
        return ((azimuth_of_theta(theta_deg) - S.uv_seam_azimuth) % 360.0) / 360.0

    def body_uv(theta, z, region, theta_face_lo):
        """Print wall: u around (from the seam), v up the straight wall. Other faces: a plain
        cylindrical UV over the full height (no texture is applied there)."""
        u_lo = u_of_theta(theta_face_lo)
        u = u_lo + (theta - theta_face_lo) / 360.0
        if region == "print":
            v = (z - S.base_fillet) / (S.wall_top - S.base_fillet)
            return (min(1.0, max(0.0, u)), min(1.0, max(0.0, v)))
        return (min(1.0, max(0.0, u)), min(1.0, max(0.0, z / S.neck_top)))

    region_material = {"base": "bottle_base", "body": "bottle_body", "print": "bottle_print", "neck": "bottle_neck"}
    mesh, counts = revolve("bottle_body", body_profile(S), region_material, S.segments, body_uv)
    for name in ("bottle_body", "bottle_print", "bottle_base", "bottle_neck"):
        mesh.materials.append(mats[name])
    # material_index above indexes region_material's values order; remap to the appended order.
    order = list(region_material.values())
    appended = ["bottle_body", "bottle_print", "bottle_base", "bottle_neck"]
    for poly in mesh.polygons:
        poly.material_index = appended.index(order[poly.material_index])
    return bpy.data.objects.new("bottle_body", mesh), counts


def build_cap(S, mats):
    def ribs(r, k, region):
        if region != "side" or r < S.cap_r - 1e-6:
            return r
        per = S.cap_segments // S.cap_ribs
        return r - (S.cap_rib_depth if (k % per) >= per / 2 else 0.0)

    def cap_uv(theta, z, region, lo):
        return (min(1.0, theta / 360.0), min(1.0, max(0.0, (z - S.cap_z[0]) / (S.cap_z[1] - S.cap_z[0]))))

    mesh, _ = revolve("bottle_cap", cap_profile(S), {"under": "bottle_cap", "side": "bottle_cap", "top": "bottle_cap"}, S.cap_segments, cap_uv, ribs)
    loop = build_loop(S)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.from_mesh(loop)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    bpy.data.meshes.remove(loop)
    mesh.materials.append(mats["bottle_cap"])
    for poly in mesh.polygons:
        poly.material_index = 0
    return bpy.data.objects.new("bottle_cap", mesh)


def build_loop(S):
    """A rounded carry loop on the cap: a squared ring in Blender's XZ plane (its opening faces the
    front), its lower part sunk into the cap top so it reads as moulded on."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("print_uv")
    path = []
    e = 2.8  # squareness of the loop path
    for i in range(S.loop_samples):
        a = 2 * math.pi * i / S.loop_samples
        ca, sa = math.cos(a), math.sin(a)
        x = math.copysign(abs(ca) ** (2 / e), ca) * S.loop_half_w
        z = math.copysign(abs(sa) ** (2 / e), sa) * S.loop_half_h + S.loop_centre_z
        path.append((x, z))
    rings = []
    n = len(path)
    for i, (x, z) in enumerate(path):
        px, pz = path[i - 1]
        nx, nz = path[(i + 1) % n]
        tx, tz = nx - px, nz - pz
        tl = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tl, tz / tl
        ox, oz = tz, -tx  # in-plane normal
        ring = []
        for k in range(S.loop_ring):
            a = 2 * math.pi * k / S.loop_ring
            ca, sa = math.cos(a), math.sin(a)
            cx = math.copysign(abs(ca) ** (2 / 2.4), ca) * S.loop_tube_in_plane
            cy = math.copysign(abs(sa) ** (2 / 2.4), sa) * S.loop_tube_depth
            ring.append(bm.verts.new(((x + ox * cx) * MM, cy * MM, (z + oz * cx) * MM)))
        rings.append(ring)
    for i in range(n):
        a, b = rings[i], rings[(i + 1) % n]
        for k in range(S.loop_ring):
            k2 = (k + 1) % S.loop_ring
            f = bm.faces.new((a[k], a[k2], b[k2], b[k]))
            for loop_, (uu, vv) in zip(f.loops, ((i / n, k / S.loop_ring), (i / n, (k + 1) / S.loop_ring), ((i + 1) / n, (k + 1) / S.loop_ring), ((i + 1) / n, k / S.loop_ring))):
                loop_[uv].uv = (uu, vv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("bottle_loop_tmp")
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def shade(obj, angle=40):
    mesh = obj.data
    mesh.shade_smooth()
    try:
        mesh.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:
        pass


# ================================================================= volume (reference check)


def brimful_ml(S):
    """Inside volume to the top of the neck, from the outer profile less the wall: a sanity check
    that the reference proportions hold the nominal capacity with headspace (not a supplier figure)."""
    prof = [(r, z) for r, z, region in body_profile(S) if region != "base"]
    vol = 0.0
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if z1 <= z0:
            continue
        ra, rb = max(0.0, r0 - S.wall_thickness), max(0.0, r1 - S.wall_thickness)
        vol += math.pi * (z1 - z0) * (ra * ra + ra * rb + rb * rb) / 3.0
    return vol / 1000.0


# ================================================================= build


def build(S, out_dir, build_script):
    """Build the master (.blend), the GLB and manifest.json for spec `S` into `out_dir`."""
    model_id = S.model_id
    blend_name, glb_name = f"{model_id}.blend", f"{model_id}.glb"

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "MILLIMETERS"

    col = bpy.data.collections.new(f"BOTTLE_{model_id}")
    scene.collection.children.link(col)

    mats = {name: make_material(name, c, r, m, coat) for name, (_, c, r, m, coat, _) in MATERIALS.items()}
    body, face_counts = build_body(S, mats)
    cap = build_cap(S, mats)
    root = bpy.data.objects.new(model_id, None)
    root.empty_display_size = 0.05
    for o in (root, body, cap):
        col.objects.link(o)
    body.parent = root
    cap.parent = root
    root["modelId"] = model_id
    root["modelVersion"] = S.model_version
    root["productionStatus"] = "reference-v1"
    root["label"] = "Reference V1 — supplier dimensions/template pending."
    shade(body)
    shade(cap, 50)

    bpy.context.view_layer.update()
    blend_path = os.path.join(out_dir, blend_name)
    glb_path = os.path.join(out_dir, glb_name)

    # Export the bottle only (no cameras, lights or animation); +Y up, metres.
    bpy.ops.object.select_all(action="DESELECT")
    for o in (root, body, cap):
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
    for o in (body, cap):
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

    circumference = 2 * math.pi * S.r_body
    manifest = {
        "schemaVersion": 1,
        "modelId": model_id,
        "modelVersion": S.model_version,
        "productionStatus": "reference-v1",
        "supplierCertified": False,
        "label": "Reference V1 — supplier dimensions/template pending.",
        "statusNote": S.status_note,
        "represents": {"lid": "Screw Cap", "capacity": S.capacity_label, "note": "Only this lid and capacity are modelled; other Lid Type and Capacity values are not drawn in 3D."},
        "referenceCapacity": {"nominalMl": S.capacity_ml, "brimfulMl": round(brimful_ml(S), 1), "status": "reference (computed from the reference profile with a 0.5 mm wall)"},
        "nominalDimensionsMm": {
            "bodyOuterDiameter": S.r_body * 2,
            "straightWallBottom": S.base_fillet,
            "straightWallTop": S.wall_top,
            "straightWallHeight": S.wall_top - S.base_fillet,
            "shoulderTop": S.shoulder_top,
            "neckOuterDiameter": S.r_neck * 2,
            "beadDiameter": S.bead_r * 2,
            "capDiameter": S.cap_r * 2,
            "capBottom": S.cap_z[0],
            "capTop": S.cap_z[1],
            "capHeight": round(S.cap_z[1] - S.cap_z[0], 2),
            "loopWidth": round(2 * (S.loop_half_w + S.loop_tube_in_plane), 2),
            "loopTop": round(S.loop_centre_z + S.loop_half_h + S.loop_tube_in_plane, 2),
            "baseFilletRadius": S.base_fillet,
            "overallDiameter": round(max(xs) - min(xs), 2),
            "overallDepth": round(max(ys) - min(ys), 2),
            "overallHeight": round(max(zs) - min(zs), 2),
        },
        "source": {
            "blend": blend_name,
            "buildScript": os.path.basename(build_script),
            "glb": glb_name,
            "blenderVersion": bpy.app.version_string,
        },
        "glb": {
            "units": "metres",
            "upAxis": "+Y",
            "origin": "centre of the base",
            "frontDirection": [0.0, 0.0, 1.0],
            "nodes": {"root": model_id, "body": "bottle_body", "cap": "bottle_cap"},
        },
        "printSurface": {
            "material": "bottle_print",
            "uvSet": "TEXCOORD_0",
            "zBottomMm": S.base_fillet,
            "zTopMm": S.wall_top,
            "heightMm": S.wall_top - S.base_fillet,
            "circumferenceMm": round(circumference, 3),
            "uvSeamAzimuthDeg": S.uv_seam_azimuth,
            "mapping": "One UV island over the whole straight outer wall: u runs once around the bottle by angle, from the seam azimuth to the viewer's right (0..1); v runs from the bottom (0) to the top (1) of the straight wall (glTF: v = 0 at the top of the image). No artwork is in the model: the web app draws each Studio side onto this surface where print-mapping.json places it.",
            "facesInSurface": face_counts.get("bottle_print", 0),
        },
        "materialRegions": [
            {"material": name, "role": role, "node": "bottle_cap" if role == "cap" else "bottle_body", "baseColorLinear": list(c), "roughness": r, "metalness": m, "clearcoat": coat, "note": note}
            for name, (role, c, r, m, coat, note) in MATERIALS.items()
        ],
        "metrics": {
            "triangles": tris,
            "vertices": verts,
            "radialSegments": S.segments,
            "glbBytes": os.path.getsize(glb_path),
            "textures": 0,
        },
    }
    with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("BOTTLE_BUILD", model_id, json.dumps(manifest["metrics"]), json.dumps(manifest["nominalDimensionsMm"]), json.dumps(manifest["referenceCapacity"]))
    return manifest

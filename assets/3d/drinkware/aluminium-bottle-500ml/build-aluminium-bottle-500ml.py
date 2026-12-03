"""
Aluminium water bottle, 500 ml, screw cap — Reference V1 — supplier dimensions/template pending.

Builds the Blender master, the GLB and manifest.json for the Aaraprint bottle 3D preview with the
shared builder (../shared/aluminium_bottle.py). Everything is generated: nothing is copied from an
existing model, mockup or recovered asset.

    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
        --python assets/3d/drinkware/aluminium-bottle-500ml/build-aluminium-bottle-500ml.py

The dimensions are a GENERIC REFERENCE 500 ml aluminium screw-cap bottle (about 68 mm across and
221 mm tall with its cap loop). They are not Aaraprint's or a supplier's certified blank. When the
supplier drawing arrives, change the parameters here and re-run: the web preview reads the manifest.

Where the artwork goes is NOT decided here: print-mapping.json next to this file says which part of
the straight wall each Studio side covers, and the web app reads it at run time.

Set BOTTLE_OUT_DIR to write the outputs somewhere else (to compare a rebuild without overwriting).
"""

import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "shared"))

from aluminium_bottle import build  # noqa: E402

# Reference dimensions (mm). A generic 500 ml aluminium bottle. Provisional: replaced by the
# supplier drawing.
SPEC = types.SimpleNamespace(
    model_id="aluminium-bottle-500ml",
    model_version="1.0.0",
    capacity_ml=500,
    capacity_label="500ml",
    status_note="Generic reference 500 ml aluminium screw-cap bottle, not Aaraprint's or a supplier's certified blank. Dimensions, the cap and the print surface are V1 references and change when the supplier drawing and print template arrive (docs/research/DRINKWARE_V1_REPORT.md).",
    # Body
    r_body=34.0,  # outer body radius (68 mm diameter)
    base_fillet=5.0,  # base edge radius: the straight wall starts at z = base_fillet
    base_ring_r=27.0,  # where the underside lifts off the table
    base_dome=2.2,  # underside dome height at the centre
    wall_top=142.0,  # top of the straight wall (shoulder starts)
    print_rings=(40.0, 75.0, 110.0),  # extra rings on the straight wall (even shading, linear UV)
    shoulder_top=173.0,  # shoulder ends at the neck
    shoulder_ctrl=(19.0, 15.0),  # shoulder curve: rise above the wall top, drop below the shoulder top
    r_neck=15.5,  # neck outer radius (31 mm)
    bead_r=17.2,  # rolled bead below the cap (bare aluminium)
    bead_z=(175.5, 179.5),  # bead bottom, top
    neck_top=194.0,  # top of the neck (hidden inside the cap)
    wall_thickness=0.5,  # used for the reference brimful volume only (the model is the outer skin)
    # Cap (separate object, its own material)
    cap_r=19.0,  # outer radius (38 mm)
    cap_z=(180.5, 201.0),  # bottom, top
    cap_edge=2.4,  # rounded top edge
    cap_ribs=48,  # grip ribs around the cap
    cap_rib_depth=0.35,
    # Carry loop on the cap: a rounded ring standing on the cap, its opening facing the front.
    loop_centre_z=208.5,
    loop_half_w=11.5,  # path half-width
    loop_half_h=9.5,  # path half-height
    loop_tube_in_plane=2.6,  # tube half-size in the loop's plane
    loop_tube_depth=4.2,  # tube half-size across the loop (front to back)
    loop_samples=64,
    loop_ring=14,
    # 96 radial segments: smooth silhouette at close zoom with smooth shading; a vertex every
    # 3.75 deg, so the UV seam (azimuth -90) falls exactly on a vertex column.
    segments=96,
    cap_segments=96,
    # Print surface UV: u = 0 at this azimuth (the bottle's left side seen from the front), running
    # once around to the viewer's right; v = 0 at the bottom of the straight wall, 1 at its top.
    uv_seam_azimuth=-90.0,
)

build(SPEC, os.environ.get("BOTTLE_OUT_DIR") or HERE, __file__)

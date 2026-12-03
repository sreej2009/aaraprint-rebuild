"""
Aluminium water bottle, 1 L, screw cap — Reference V1 — supplier dimensions/template pending.

Builds the Blender master, the GLB and manifest.json for the 1 L reference bottle with the same
shared builder as the 500 ml bottle (../shared/aluminium_bottle.py). Everything is generated:
nothing is copied from an existing model, mockup or recovered asset.

    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
        --python assets/3d/drinkware/aluminium-bottle-1l/build-aluminium-bottle-1l.py

These are GENERIC REFERENCE proportions for a 1 L aluminium screw-cap bottle. No Aaraprint or
supplier dimension exists for it (docs/research/DRINKWARE_V1_REPORT.md), so they are derived, not
measured:

- body 80 mm across (a wider body than the 500 ml's 68 mm);
- the same neck, bead and screw cap as the 500 ml reference (one cap fits both sizes in V1);
- the base and shoulder scaled with the wider body;
- the straight wall's height SOLVED from the capacity: tall enough that the reference profile holds
  1 L with the same headspace ratio as the 500 ml reference (brimful / nominal ≈ 1.16).

Where the artwork goes is NOT decided here: print-mapping.json next to this file says which part of
the straight wall each Studio side covers. The catalogue gives one Studio print area for every
capacity; whether a real 1 L bottle has it is unverified.

Set BOTTLE_OUT_DIR to write the outputs somewhere else (to compare a rebuild without overwriting).
"""

import math
import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "shared"))

from aluminium_bottle import brimful_ml, build  # noqa: E402

NOMINAL_ML = 1000
# The 500 ml reference's brimful volume over its nominal (580.2 / 500): the same headspace share.
HEADSPACE_RATIO = 580.2 / 500


def spec(wall_top):
    shoulder_top = wall_top + 41.0  # deeper shoulder for the wider body (500 ml: 31 mm for 18.5 mm of radius)
    return types.SimpleNamespace(
        model_id="aluminium-bottle-1l",
        model_version="1.0.0",
        capacity_ml=NOMINAL_ML,
        capacity_label="1L",
        status_note="Generic reference 1 L aluminium screw-cap bottle, not Aaraprint's or a supplier's certified blank. Its proportions are derived (80 mm body, the 500 ml reference's neck and screw cap, the wall height solved from the capacity), not measured. Dimensions, the cap and the print surface are V1 references and change when the supplier drawing and print template arrive (docs/research/DRINKWARE_V1_REPORT.md).",
        # Body
        r_body=40.0,  # outer body radius (80 mm diameter)
        base_fillet=6.0,
        base_ring_r=32.0,
        base_dome=2.6,
        wall_top=wall_top,
        # Extra rings on the straight wall, about every 35 mm (even shading, linear UV).
        print_rings=tuple(round(6.0 + (wall_top - 6.0) * i / 6, 3) for i in range(1, 6)),
        shoulder_top=shoulder_top,
        shoulder_ctrl=(25.0, 20.0),
        # Neck, bead and cap: the 500 ml reference's, at the same heights above the shoulder.
        r_neck=15.5,
        bead_r=17.2,
        bead_z=(shoulder_top + 2.5, shoulder_top + 6.5),
        neck_top=shoulder_top + 21.0,
        wall_thickness=0.5,
        cap_r=19.0,
        cap_z=(shoulder_top + 7.5, shoulder_top + 28.0),
        cap_edge=2.4,
        cap_ribs=48,
        cap_rib_depth=0.35,
        loop_centre_z=shoulder_top + 35.5,
        loop_half_w=11.5,
        loop_half_h=9.5,
        loop_tube_in_plane=2.6,
        loop_tube_depth=4.2,
        loop_samples=64,
        loop_ring=14,
        segments=96,
        cap_segments=96,
        uv_seam_azimuth=-90.0,
    )


def solve_wall_top():
    """The straight wall's top (to 0.5 mm) whose brimful volume is nearest the target."""
    target = NOMINAL_ML * HEADSPACE_RATIO
    lo, hi = 60.0, 400.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if brimful_ml(spec(mid)) < target:
            lo = mid
        else:
            hi = mid
    return round(((lo + hi) / 2) * 2) / 2


SPEC = spec(solve_wall_top())
assert math.isclose(SPEC.capacity_ml, 1000)

build(SPEC, os.environ.get("BOTTLE_OUT_DIR") or HERE, __file__)

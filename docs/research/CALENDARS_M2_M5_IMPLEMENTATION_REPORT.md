# M2 and M5 Implementation Report

Branch: `feat/calendars-awards-order-artwork`. Plan: `CALENDARS_AWARDS_ORDER_ARTWORK_PLAN.md`
(commit `3e584fb`). Approved scope: M2 (artwork cutline engine) and M5 (order snapshot and email
outbox foundation) only.

Not in this work: catalogue records (M1), Studio integration (M3), checkout and payment, the
backend and providers (M6), product images and 3D. No existing product record, design, order or
approval is changed.

## M2: Artwork cutline engine

Module: `src/features/cutline/`. It is pure TypeScript, with no UI, no DOM and no network, and
nothing in the existing app imports it yet. M3 will connect it to the Studio.

| File | Purpose |
| --- | --- |
| `types.ts` | Artwork input, ink rule, mask, settings, issues, detection result, editable cutline, check report |
| `mask.ts` | Validates RGBA artwork and reads it into a separate ink mask (by transparency, or by a background colour the customer picks) |
| `raster.ts` | Analysis grid, exact Euclidean distance transform, grow and shrink, hole filling, 4-connected pieces, polygon rasterisation |
| `polygon.ts` | Tracing a region's outer outline, simplification (Ramer–Douglas–Peucker), smoothing (Chaikin), area and self-intersection checks |
| `settings.ts` | Settings validation and engine-only defaults |
| `detect.ts` | `detectCutline`: the outer silhouette with the cut offset |
| `check.ts` | `checkCutline`: the same checks for detected and edited cutlines |
| `edit.ts` | The editable cutline: move, insert, remove, replace, smooth, reset, confirm |
| `outline.ts` | `toTrimOutline`: the cutline as a schema v5 die-cut outline, for M3 |
| `index.ts` | Public API |
| `cutline.test.ts` | 27 unit tests |

### How it works

1. **Input.** RGBA pixels at print resolution: a decoded PNG, JPEG or WebP, or a design side
   rendered to pixels. Vector artwork has to be rendered to pixels first. The input is validated:
   its size, the pixel data length and format, the print resolution, and limits of 20 000 px per
   side and 120 million pixels.
2. **Ink.** By default, ink is any pixel at or above an alpha threshold. For artwork without
   transparency, the customer can pick the background colour and a tolerance. The engine never
   guesses the background, because white in the artwork can't be told apart from a white
   background.
3. **Silhouette.** The ink is laid on an analysis grid of at most 2048 px per side by default. A
   cell counts as ink if any ink pixel overlaps it, so the reduction never shrinks the artwork. Then:
   - specks below 1 mm² are left out and reported;
   - the ink is grown by the cut offset (exact distance), and inner holes are filled;
   - the result must be one piece;
   - the outer outline is traced, simplified and mapped back to artwork pixels.

   Before simplification the region is grown by the simplification tolerance as well, so the
   simplified cut never runs closer to the artwork than the offset.
4. **Checks** (`checkCutline`, also run by detection):
   - **Errors:** fewer than three points, missing positions, no enclosed area, a crossing or
     folded cutline, or more than 4000 points.
   - **Warnings:** artwork outside the cutline (with its area and location), and artwork closer
     to the cut than the safe margin.
   - **Clearance:** the least distance from the artwork to the cut is reported. It is negative
     when the cutline cuts into the artwork.
   - **Cutter limits:** narrow necks (opening by half the narrowest cuttable width) and tight
     gaps or inside corners (closing by the tightest inside radius) are checked only when the
     supplier's limits are given. Otherwise they are reported as pending.
5. **Editing.** Each edit returns a new frozen cutline with a higher revision. The detected outline
   is kept for "reset". Confirmation runs the check itself and records the confirmed revision.
   Any later edit makes the cutline unconfirmed again.
6. **Separation.** The cutline holds geometry only. The mask is a copy of the artwork, and a test
   confirms the artwork's pixels are unchanged after detection and checking.

### Detection results

| Code | Severity | When |
| --- | --- | --- |
| `invalid-image`, `invalid-settings` | error | The input or the settings can't be used |
| `empty` | error | No ink, or only specks |
| `disconnected` | error | Pieces the offset doesn't join, including pieces that touch only at a corner. Each piece's location is given |
| `self-intersecting`, `invalid-cutline`, `too-complex` | error | The cutline can't be used or checked |
| `no-transparency` | warning | Every pixel is ink, so the cut follows the image rectangle |
| `touches-edge` | warning | The artwork reaches the image edge and may have been cropped there |
| `specks-ignored` | warning | Small marks are left out of the cutline and would be cut off |
| `offset-below-safe-margin`, `inside-safe-margin` | warning | The cut runs closer to the artwork than the safe margin |
| `artwork-outside-cutline` | warning | An edit cuts into the artwork |
| `narrow-neck`, `tight-inner-corner` | warning | The shape is beyond the supplier's cutter limits |
| `supplier-limits-pending` | info | The cutter limits aren't confirmed, so those checks weren't run |

### Assumptions and open points for M2

- **No defaults for product decisions.** The cut offset and the safe margin have no defaults: each
  product sets them in M1 or M3.
- **Cutter limits come from the supplier (D4, D8).** Without them, the narrow-neck and
  tight-corner checks are reported as pending, never as passed.
- **The defaults are for precision only.** Simplification at 0.1 mm, a 2048 px analysis grid and
  1 mm² specks are not production rules. At 2048 px, an 18 × 12 in side is analysed at about
  0.22 mm per cell.
- **Holes are not cut.** Only the outer silhouette is cut, as the brief requires.
- **Separate pieces are refused.** They are never joined automatically. The customer joins them in
  the design or uses a larger offset.
- **No export format.** There is no cutline export format (SVG, DXF, PDF CutContour) until D8 is
  decided.
- **Who rasterises.** The engine takes pixels. M3 decides how a Studio side is rendered for it (the
  proof renderer already draws each side).

# M3 Implementation Report: Studio Cutline UI

Branch: `feat/calendars-awards-order-artwork`. Plan: `CALENDARS_AWARDS_ORDER_ARTWORK_PLAN.md` §4.
Builds on the M2 cutline engine (`src/features/cutline/`, commit `120cbf8`). The M2 (`120cbf8`)
and M5 (`59693e9`) commits are unchanged.

Approved scope: the Studio cutline UI only. This work does not include catalogue records (M1),
production files or export formats (M4, decision D8), checkout, orders, payment or email sending,
product images or 3D. No product record, homepage file or existing saved design is changed.

## What the customer can do

On a product that is cut to its artwork's own silhouette, the Studio has a **Cutline** tool:

1. **Upload artwork.** One image, ideally a PNG with a transparent background. It is stored and
   placed like any upload. If the side has several uploaded images, the customer picks the one to
   cut around.
2. **Choose how the artwork is found.** The options are "Transparent" (alpha) or "A solid colour".
   For a solid colour, the panel starts from the image's top-left pixel and says so. The customer
   can change the colour and the colour tolerance. Nothing is applied until the customer selects
   Detect.
3. **Set the cut offset** (0.5–20 mm). The **safe margin** is shown as a product rule and the
   customer can't change it.
4. **Detect.** The M2 engine finds the outer silhouette at the chosen offset. The result is a
   suggestion with the status "Not confirmed".
5. **Check.** The panel shows the offset, the safe margin, the closest distance between the
   artwork and the cut, any artwork area outside the cut, and every M2 issue (problems, warnings
   and notes, worst first). Notes about the artwork itself, such as no transparency or artwork
   cropped at the image edge, show again after a reload.
6. **Edit** in the cutline editor:
   - **Points:** drag a point to move it, or click the line to add a point there. The Previous,
     Next, Add and Remove buttons do the same.
   - **Whole line:** Smooth (Chaikin), Simplify (replaces the points with a simplified outline,
     0.25 mm tolerance) and Reset to detected.
   - **Undo, redo and zoom.** Undo and redo use the design's own history.
   - **Keyboard:** `[` and `]` choose a point, the arrow keys move it (0.25 mm, or 2 mm with Shift),
     Insert adds a point and Delete removes it.
7. **Confirm.** Confirm is enabled only when the latest check has finished without errors. If the
   check has warnings, the customer must also tick "I've checked the warnings". Any later edit
   creates a new revision without a confirmation. Undo can bring back the confirmed revision, and
   that revision is still confirmed.
8. **Approve.** On these products, approval is blocked until the cutline is confirmed and still fits
   its artwork. The block message names the side and the reason.

## Layers

The print artwork and the cutline are always kept apart:

- **In the design document**, the cutline is a separate optional field on the surface
  (`surface.cutline`). It is never an element, it never changes an element or an asset, and it
  holds no pixels.
- **On the canvas**, the cutline is an SVG layer over the Konva stage and is not part of the
  stage. It cannot be in the artwork layer, an export, the proof or a print file. It is dashed
  until confirmed and solid after. A light band inside it shows the safe margin. It can be turned
  off with "Show the cutline on the design", which is view state and is not saved. The footer
  legend lists "Cutline".
- **In the editor**, print artwork, cutline, safe margin and problem areas are separate SVG layers.
  Each one can be shown or hidden. A checkerboard shows the transparent areas.

## When a cutline needs redoing

A cutline belongs to one uploaded image and is drawn with that image's current box and rotation,
so moving or turning the artwork is fine. The cutline is **stale** in these cases:

- the image was removed;
- the image is hidden;
- the image now shows another file;
- the image was resized, because the offset is in millimetres at print size;
- the product's cutting rules changed: the safe margin, or the supplier's cutter limits once they
  are known.

A stale cutline is drawn faded, the panel says why, and approval is blocked until the cutline is
detected again. A design whose cutline artwork was removed still opens.

## Saved designs (schema v6)

- `CURRENT_SCHEMA_VERSION` is now 6. The v5 → v6 migration changes nothing. The version moves only
  so that an older Studio refuses a design whose cutline it would otherwise drop.
- `SurfaceCutline` stores:
  - the image element and asset ids;
  - the image's print size when the cutline was made;
  - the analysis image size;
  - the ink rule;
  - the M2 `Cutline` itself: points, revision, the detected points and settings, and the confirmed
    revision.

  Points are stored to 0.01 analysis pixel, with at most 4000 points.
- The validator reads every field and refuses a damaged cutline. Examples are too few points, a
  confirmed revision above the current revision, an unknown format or ink rule, and out-of-range
  settings.
- **Fingerprints:** a design is fingerprinted as v6 only when it has a cutline. A design without
  one keeps exactly the fingerprint it had, so no existing approval changes. Tests cover this.
- **Existing saved designs:** they open unchanged. The saved-design regression tests (every
  catalogue profile, real saved mugs and A5 flyers) pass. Only their expected version number moved
  from 5 to 6.

## Where it appears

The **Cutline** tool and the approval rule appear only when a product's Studio profile has
`cutline` (`StudioCutlineSpec`: the side, a starting offset, the safe margin and optional cutter
limits). No real profile has one, because the products wait for M1 and decisions D1–D3. Every
other product's rail, phone menu, approval rules and canvas are unchanged. Tests check this. A
`?tool=cutline` link is ignored on products without a cutline.

To see the tool in the running app, use development mode only. Run `npm run dev` and open any
Studio page with `?cutline-fixture=1`. The product is then treated as cut around its artwork on its
first side, with stand-in values: 3 mm offset and 2 mm safe margin. The panel labels them as
development values, not supplier values. `?cutline-fixture=0` turns this off. Production builds
leave the fixture out, and real profiles are never changed.

## Files

New, in `src/features/studio/cutline/`:

| File | Purpose |
| --- | --- |
| `model.ts` | Pure rules: analysis size and scale, engine settings from the profile, cutline state and stale reasons, the approval message, mapping to the design, background colour helpers, rounding |
| `runtime.ts` | Reading the artwork's pixels as drawn (copied, never changed), the ink mask and check caches, the debounced check hook, and the "show on canvas" view state |
| `use-side-cutline.ts` | Everything the panel, editor and canvas need about the cut side, in one hook |
| `edit-actions.ts` | Runs an M2 edit as one undo step on the design |
| `cutline-tool.tsx` | The Cutline panel |
| `cutline-editor.tsx` | The cutline editor dialog |
| `cutline-overlay.tsx` | The cutline layer over the canvas |
| `cutline-parts.tsx` | Issue list, status badge, measurements, colours |
| `dev-fixture.ts` | The development-only stand-in product |
| `cutline-model.test.ts` | 17 unit tests |
| `cutline-tool.test.tsx` | 4 Studio tests (full app, jsdom) |

Changed:

| File | Change |
| --- | --- |
| `studio/schema/types.ts` | Schema v6: `SurfaceCutline` and the optional `surface.cutline` |
| `studio/schema/validate.ts` | v5 → v6 migration; validation of the cutline |
| `studio/persistence/fingerprint.ts` | v6 fingerprint only for designs with a cutline |
| `studio/commands/surfaces.ts`, `commands/index.ts` | `setSurfaceCutline` |
| `studio/profile/types.ts` | `StudioCutlineSpec`; optional `cutline` and `devCutline` on the profile |
| `studio/approval/approval.ts`, `preflight/use-print-status.ts` | The `cutline` approval blocker, only with a cutline spec |
| `studio/shell/tools.ts`, `tool-rail.tsx`, `mobile-toolbar.tsx`, `tool-content.tsx`, `load-studio.ts` | The Cutline tool, offered only on products with a cutline spec; the development fixture |
| `studio/shell/canvas-workspace.tsx` | The cutline overlay and the "Cutline" legend item |
| `studio/schema/schema.test.ts`, `schema-v3.test.ts`, `product-geometry/saved-designs.test.ts` | Expect schema version 6. The checks for content and fingerprints are unchanged |

## Assumptions and open points

- **Supplier cutter limits (D4).** They are not known, so the narrowest part and the tightest
  inside corner are not checked. The panel says so in plain words, and the M2
  `supplier-limits-pending` note is listed. Nothing is reported as passed.
- **Offset and safe margin.** They come from the product profile and are PROVISIONAL until the
  supplier confirms them. The only values in the code are the development fixture's, which are
  labelled as stand-ins.
- **No production export (D8).** No SVG, DXF or PDF CutContour file is written. The proof is
  unchanged and does not show the cutline yet. Adding it there is a small follow-up once the
  product records exist.
- **Analysis resolution.** The artwork is analysed as drawn, at its own proportions, at most
  2048 px on the longer side. The alpha threshold is 32 of 255, so thin lines that soften when the
  artwork is scaled down still count. The default background tolerance is 32 per channel.
- **Main-thread analysis.** Detection takes about 0.5–1.5 s and a check about 0.15–0.35 s in
  Node. The panel shows "Detecting…" and "Checking…", and a check runs 40 ms after each edit.
  Moving the analysis to a Web Worker is a possible follow-up if real artwork feels slow.
- **One cut per product.** The cut follows one uploaded image on the side named in the profile.
  Other elements on that side are not part of the silhouette, so the customer is told to upload
  the complete artwork as one image. Detection from a whole rendered side, which would include
  text and shapes, is not part of M3.
- **Warnings don't block confirmation; errors do.** This follows the M2 severities. Warnings need
  an explicit acknowledgement.

## Test results

| Check | Result |
| --- | --- |
| `npx vitest run src/features/studio/cutline` | 21 passed (17 model, 4 Studio) |
| `npx vitest run` (full suite) | 1446 passed, 117 files |
| `npm run typecheck` | Clean |
| `npm run lint` | Clean (no warnings) |
| `npm run build` | Succeeded: 555 pages prerendered plus the SPA fallback. The development fixture is not in the production bundle. See the note below |
| Browser check, development fixture (Chrome, desktop and Pixel 7) | Upload, detect (about 0.7 s), confirm, drag a point, add a point and open the editor all worked. The canvas layer changed from dashed to solid on confirm, and an edit cleared the confirmation. No console errors |
| Playwright, desktop: card preview, mug preview and 2D mug Studio, flat products, approval, persistence, product options, shell, print check, images, canvas, sides, inspector (136 tests) | 124 passed, 11 skipped, 1 failed. See the notes below |

**Playwright notes.**

- **First run.** The first run of the focused set ended with 70 failures, all
  `ERR_CONNECTION_REFUSED`. An earlier, stopped run was still finishing in the background, and it
  shut down the shared preview server on port 4173. The 70 tests were then run again on their own
  and 69 passed.
- **The one real failure** is `studio-flat-products.spec.ts:610`, "3D loads only when chosen". It
  failed again in 2 of 3 runs on its own. It sees `/assets/standard-11oz-mug-*.glb` being
  requested before 3D is chosen. That request comes from the homepage: the test's `fresh()` helper
  first opens `/`, and the premium homepage's hero 3D scene (`home/hero-3d/hero-scene.tsx`) loads
  the mug model. Whether that load is caught depends on timing.
- **Not caused by M3.** This is a test isolation problem that has existed since the homepage merge
  (`e39276a`). The same failure appeared in the M5 regression run. The test was not changed here.
- **Not run:** the mobile and tablet projects and the accessibility suite.

**Build note.** Six build attempts failed while the machine's CPU was at 100% because of other
desktop applications. Each failed in the prerender step, with a request timeout on a different
storefront page each time: two raincoat pages, `/credits` (three times) and `sticker-sheet`. None
of these pages uses the Studio. The compile step passed every time, and the next attempt
succeeded with the same code.

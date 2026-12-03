# Drinkware V1 — Fresh Reference Aluminium Bottles (500 ml + 1 L) 3D Preview

> **Reference V1 — supplier dimensions/template pending.**
> Both models — a generic **500 ml** and a generic **1 L** aluminium screw-cap bottle — were built
> for this project. Neither is Aaraprint's or a supplier's certified blank, and their print
> mappings are preview mappings, not production templates (**Reference V1 — supplier print
> template pending.**).

Product: `drinkware-bottle-aluminium` (Aluminium Water Bottles), **Coming Soon** in the launch
catalogue. Nothing about its availability, catalogue options, prices, SKUs or cart behaviour changed.

## 1. What was built

- **Two fresh Blender masters**: a generic 500 ml and a generic 1 L aluminium bottle, each with a
  screw cap. Each is a separate master, GLB, `manifest.json` and `print-mapping.json`, built by its
  own small script through **one shared parametric builder**
  (`assets/3d/drinkware/shared/aluminium_bottle.py`). Separate body and cap geometry; no textures or
  baked artwork.
- A **hand-editable print mapping per model** that says where each Studio side goes on that
  bottle. It is read at run time, so printable width, height, vertical position, side angles,
  layout and seam gap can change **without rebuilding the model or the preview code**.
- **The design's Capacity picks the model**:
  - 500ml + Screw Cap draws the 500 ml model;
  - 1L + Screw Cap draws the 1 L model;
  - only that model's GLB is ever requested.
  - 750ml, Flip Cap and Sipper Cap have no model, so they stay 2D with a message.
- The bottles in the existing **Preview / Review 2D | 3D toggle**:
  - 2D stays the default; 3D loads only when chosen;
  - Front and Back artwork, body colour and cap colour are drawn on the model;
  - the view turns to the side being looked at;
  - there is a **3/4 view** button;
  - any failure falls back to 2D with a message.
- The Mug V1 3D code was **generalised, not duplicated**:
  - one entry point (`preview3DFor`) decides which product model (mug or bottle) a product has;
  - the scene, lighting, camera rig, controls, keyboard handling and artwork drawing are shared
    (`scene-kit.tsx`);
  - the mug's geometry, Blender master, GLB, manifest, materials, labels and test ids are
    unchanged.

## 2. Blender models

| | 500 ml | 1 L |
|---|---|---|
| Folder | `assets/3d/drinkware/aluminium-bottle-500ml/` | `assets/3d/drinkware/aluminium-bottle-1l/` |
| Build script | `build-aluminium-bottle-500ml.py` | `build-aluminium-bottle-1l.py` |
| Master | `aluminium-bottle-500ml.blend` | `aluminium-bottle-1l.blend` |
| Export | `aluminium-bottle-500ml.glb` | `aluminium-bottle-1l.glb` |
| Generated facts | `manifest.json` | `manifest.json` |
| Hand-edited | `print-mapping.json` | `print-mapping.json` |
| Shared builder | `assets/3d/drinkware/shared/aluminium_bottle.py` | (same) |

**Common to both models:**
- **GLB format:** glTF 2.0 binary, in metres, +Y up, origin at the centre of the base, with the front facing +Z.
- **Manifest status:** both manifests say `productionStatus: "reference-v1"` and `supplierCertified: false`.
- **Tooling:** Blender 5.3.0, run headless with `-b --factory-startup`.

**The 500 ml model is unchanged by the refactor to the shared builder.** I rebuilt it through the
new shared builder into a scratch folder: the GLB is **byte-identical** (SHA-256 `f2835031…`) and
`manifest.json` is identical. The committed 500 ml `.blend`, `.glb` and manifest are the originals.

Nothing is imported from an existing model, mockup or recovered asset: no `shirt_baked.glb`, no
recovered geometry, no generated cylinder or cone from elsewhere, and no mockup used as geometry.
The cleared product photo was looked at only to choose the blank's colours (white coated body,
black screw cap with a loop).

Rebuild either model:

```
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
    --python assets/3d/drinkware/aluminium-bottle-500ml/build-aluminium-bottle-500ml.py
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup \
    --python assets/3d/drinkware/aluminium-bottle-1l/build-aluminium-bottle-1l.py
```

To write somewhere else (for example, to compare a rebuild), set `BOTTLE_OUT_DIR`.

**Geometry** (the same builder for both):
- **Body** (`bottle_body`): one surface of revolution with 96 radial segments:
  - a shallow domed underside and a base edge radius;
  - a straight cylindrical wall, which is the print surface;
  - a rounded shoulder (a cubic curve, tangent-continuous with the wall and the neck);
  - a narrow neck with a rolled bead, continuing hidden inside the cap.

  It is closed and watertight, with normals recalculated and smooth shading (sharp edges above 40°).
- **Cap** (`bottle_cap`, a separate object): a revolved cap with 48 shallow grip ribs and a
  rounded top edge, plus a squared carry loop whose opening faces the front. Closed underneath.

### Reference dimensions (generic, not production)

| Dimension (mm) | 500 ml | 1 L | How the 1 L value was set |
|---|---|---|---|
| Body outer diameter | 68.0 | **80.0** | Wider body for the larger size (generic proportion) |
| Base edge radius | 5.0 | 6.0 | Scaled with the body |
| Straight wall (print surface) | 5.0 → 142.0 (137.0 tall) | **6.0 → 211.0 (205.0 tall)** | **Solved** so the profile holds 1 L with the 500 ml model's headspace share |
| Shoulder | 142.0 → 173.0 | 211.0 → 252.0 | Deeper for the wider body (41 mm for 24.5 mm of radius) |
| Neck outer diameter | 31.0 | 31.0 | The 500 ml reference's neck |
| Neck bead diameter | 34.4 | 34.4 | Same |
| Cap diameter × height | 38.0 × 20.5 | 38.0 × 20.5 | The same screw cap on both |
| Carry loop | 28.2 wide | 28.2 wide | Same |
| **Overall height (with loop)** | **220.6** | **299.6** | Result |
| Reference brimful volume | 580.2 ml | **1160.7 ml** | Target 1000 × 580.2 / 500 = 1160.4 ml |

The **1 L proportions are derived, not measured.** No supplier dimension exists for any capacity.
The 1 L build script states this, and so does its manifest's `statusNote`. Both sizes are
**provisional**: replace them with the supplier drawings and re-run the scripts.

## 3. GLB metrics

| Metric | 500 ml | 1 L |
|---|---|---|
| GLB size | 319,044 bytes (312 KB) | 327,544 bytes (320 KB) |
| GLB gzip / brotli | 130.8 KB / 55.0 KB | 134.3 KB / 55.9 KB |
| Triangles | 12,352 | 12,736 |
| Vertices (Blender / GPU after material splits) | 6,180 / 7,470 | 6,372 / 7,664 |
| Primitives | body 4 + cap 1 | body 4 + cap 1 |
| Radial segments | 96 | 96 |
| Print-surface faces | 384 | 576 |
| Textures, images, cameras, lights in the GLB | 0 | 0 |
| glTF extensions | `KHR_materials_clearcoat` only | same |
| UV sets | 1 (`TEXCOORD_0`) | 1 |

`KHR_materials_clearcoat` is a material property: no Draco, meshopt or texture decoders, and nothing fetched from a CDN.

**Runtime textures** are made in the browser, not shipped:
- one print-surface canvas texture per drawn model, 2048 px around the bottle:
  - 500 ml: 2048 × 1313;
  - 1 L: 2048 × 1671;
- the existing 256 × 256 contact shadow;
- each side's artwork, read back at 1024 px wide.

## 4. Material structure (the same for both models)

| Material | Role | Colour comes from | Finish (three.js physical) |
|---|---|---|---|
| `bottle_print` | print surface (straight wall) | body colour, with the Front/Back artwork over it | roughness 0.34, metalness 0.25, clear coat 0.5 (coated aluminium) |
| `bottle_body` | shoulder and base edge | body colour | as above |
| `bottle_base` | underside | body colour | roughness 0.55, metalness 0.25 |
| `bottle_neck` | bare neck and bead | not coloured (bare aluminium) | metalness 1.0, roughness 0.28 |
| `bottle_cap` | screw cap and loop | cap colour | plastic: roughness 0.5, clear coat 0.15 |

Colours and the model come from `bottleMaterials()` in
`src/features/studio/preview-3d/bottle-model.ts`. It uses existing data only; no catalogue option
was added and no price or SKU changed.

- **Body colour:**
  - the Studio part colour *Bottle body colour* (`part-colour:body`), already saved with the design
    as the colour to produce;
  - otherwise the blank: white coated, `#f2f2f0`.
- **Cap colour:**
  - the Studio part colour *Cap / lid colour* (`part-colour:cap`);
  - otherwise the blank: black, `#1c1c1c`.
  - The catalogue has no cap-colour option, so none is read.
- **These colours apply to whichever model is drawn**, 500 ml or 1 L.
- **Model:** read from the catalogue's *Capacity* and *Lid Type*, using the design's selection (or the
  default variant). It goes through the same option values the variant resolver uses.
  `BOTTLE_3D_PRODUCTS` lists which values each model draws:

  | Configuration | Model |
  |---|---|
  | `cap-500ml` + `lid-screw` | `aluminium-bottle-500ml` |
  | `cap-1l` + `lid-screw` | `aluminium-bottle-1l` |
  | anything else | none: stays 2D |

  Variant, SKU and price stay entirely with the existing resolver.

For 750ml, Flip Cap or Sipper Cap, choosing 3D shows this message and stays on 2D:
*"The 3D preview shows the 500ml Screw Cap or 1L Screw Cap bottle only, so you're seeing the 2D
preview. Your choices are unchanged."* The labels in the message come from the catalogue.

## 5. Artwork mapping

- **The print surface:**
  - each model has one print surface: its straight outer wall, with a single UV island;
  - `u` runs once around the bottle, from a seam at the bottle's left side (azimuth −90°) to the
    viewer's right; `v` runs up the wall;
  - neither model carries any artwork.
- **How artwork is drawn:**
  - in the browser, each Studio side is drawn by the Studio's own `Artwork` nodes (the same as the
    editor and the 2D preview) into a canvas;
  - that canvas is painted onto the print-surface texture over the body colour, at the rectangle
    the **drawn model's own** `print-mapping.json` gives it;
  - pixels are square, so artwork keeps its proportions.
- **Where artwork can't go:** the cap, shoulder, neck and base are other materials (the cap is another
  object) with no artwork texture.
- **Validation:** each mapping is checked against **its own** model before use. Every side must:
  - keep the Studio canvas's proportions (2250 : 2100);
  - fit within that model's print surface;
  - not overlap the other side;
  - leave at least the minimum seam gap.

  A mapping made for one model is refused for the other.

| Side | 500 ml mapping | 1 L mapping |
|---|---|---|
| Front | centre 0°, 96.0 × 89.6 mm, centre 74 mm above the base | centre 0°, **113.0 × 105.5 mm**, centre **108.5 mm** above the base |
| Back | centre 180°, same size and height | centre 180°, same size and height |
| Seam gap at each side | 10.8 mm | 12.7 mm |

Both use the same rule: each panel is 90 % of half that bottle's circumference wide, at the canvas
aspect, centred on the straight wall. The rule is derived, not measured. **The 1 L mapping is not the
500 ml mapping reused**: it is sized for the 1 L bottle.

**The Studio's print area is 19.05 × 17.78 cm per side** (2250 × 2100 px at 300 DPI):
- **One config for every capacity:** the catalogue has a single print config for 500ml, 750ml and 1L.
- **Kept as data only:** both mappings record it as catalogue/Studio data, and the 1 L mapping
  marks it **unverified** for a 1 L bottle.
- **Too wide for two panels:** it is wider than half of either reference bottle's circumference
  (213.6 mm and 251.3 mm). So Front and Back can't both be shown at that size as separate panels.
- **Scaled, not wrapped:** the preview scales each side to its panel, keeping the proportions. It
  was **not** turned into a full-wrap production template.

## 6. Front / Back assumptions

- The Studio's **Front** and **Back** stay independent artwork surfaces. On each model, each is drawn
  on its own panel (`bindBottleSides(…, model.mapping)`): Front faces the viewer, Back is opposite.
- They are **not** treated as one continuous wrap. These are **pending supplier confirmation**, for
  each capacity:
  - whether the real print is two panels or one wrap;
  - where its seam is;
  - whether panels may overlap.
- Choosing a side in Preview turns the 3D view to face it. The 3/4 button turns 40° from that side.

## 7. Preview integration

| Piece | File |
|---|---|
| Which product has which 3D model; what it draws for a configuration; the footer text for the size drawn | `src/features/studio/preview-3d/product-3d.ts` |
| Bottle data and rules: both models' manifests and mappings, products, model choice, colours, sides. No three.js | `src/features/studio/preview-3d/bottle-model.ts` |
| Bottle drawing (lazy chunk): loads only the chosen model's GLB, framed by its own manifest | `src/features/studio/preview-3d/bottle-3d-preview.tsx` |
| Shared scene: frame, keys, controls, lighting, contact shadow, camera rig, artwork textures | `src/features/studio/preview-3d/scene-kit.tsx`, `use-artwork-canvases.ts` |
| Lazy renderers per product model (test stand-ins) | `src/features/studio/preview-3d/renderer-3d.ts` |
| Error boundary + Suspense, per model (a new bottle size gets a fresh boundary) | `src/features/studio/preview-3d/preview-3d.tsx` |
| 2D \| 3D in Preview / Review | `src/features/studio/preview/preview-dialog.tsx` |

Behaviour:
- **2D is the default** every time Preview opens; 3D is chosen explicitly.
- **3D ↔ 2D** keeps the side being looked at; the 2D product view is unchanged.
- **The footer names the size drawn:** "3D preview on a reference 500 ml aluminium bottle", or
  "… 1 L …", followed by the reference label.
- **Reload** restores the design, its part colours and its variant (they are the saved design).
  3D then shows the same model.
- **Options:** changing the body or cap colour, the Lid Type, or the Capacity (on the product page)
  updates 3D the next time it is shown.
- **Fallbacks:**
  - no WebGL: message, stays 2D, nothing 3D loaded;
  - model or drawing failure: message, back to 2D, design unchanged; another size's model is
    never tried instead;
  - a configuration no model draws: message, stays 2D.
- **Coming Soon:** unchanged. The product page shows the Coming Soon panel with no *Start designing*
  and loads nothing 3D. The Studio is reachable at its URL, as before. `src/lib/catalogue/launch.ts`
  was not touched.

## 8. Accessibility and UX

- The 2D | 3D toggle is the existing segmented control (arrow keys, Space).
- **The 3D view:**
  - a focusable `application` named *"Front artwork on a 3D reference bottle. Arrow keys turn the
    bottle, plus and minus zoom, Home resets the view."*;
  - Tab moves on to the buttons (Turn left, Turn right, Zoom out, Zoom in, **3/4 view**, Reset 3D
    view) and out; there is no trap.
- The dialog description and footer state the reference status, and that colours and print area are
  approximate.
- **Reduced motion:** side turns and steps jump with no easing.
- **Touch:** drags turn the bottle, not the page (`touch-action: none` on the canvas only).
- **Widths:** no horizontal overflow at 1440 / 1280 / 820 / 390 / 360 px, for **both sizes**. axe
  (WCAG 2.2 AA + best practice) finds no violations in the Preview dialog.

## 9. Performance

| Measure | Result |
|---|---|
| Product page (`/products/drinkware-bottle-aluminium`) | No 3D code and no model in its preloads; no 3D requests in the browser tests. |
| Studio route, before 3D is chosen | No three.js, no GLB. The 3D-decision chunk (`bottle-model-*.js`: both bottle manifests and mappings, the mug's, the rules) is 14.8 kB (4.6 kB gzip). That is +0.8 kB gzip over the 500 ml-only version, and both are lazy-free data. |
| Bottle drawing chunk (lazy) | `bottle-3d-preview-*.js` 4.4 kB (2.2 kB gzip) |
| Mug drawing chunk (lazy) | `mug-3d-preview-*.js` 3.4 kB (1.7 kB gzip) |
| Shared three.js chunk (lazy) | 992.4 kB (259.9 kB gzip, 213.8 kB brotli). Vite names it after its first module (`use-artwork-canvases-*.js`). Loaded once for either product. |
| Bottle GLBs (lazy, one per drawn size) | 500 ml: 312 KB (130.8 KB gzip). 1 L: 320 KB (134.3 KB gzip). Only the drawn size's GLB is fetched. |
| Rendering | On demand (no render loop while nothing moves), device pixel ratio capped at 2, low-power WebGL. |

Vite prints its usual "chunk larger than 500 kB" notice for the lazy three.js chunk. It is not
suppressed (as in Mug V1).

## 10. Tests

### Unit / integration (Vitest)

`src/features/studio/preview-3d/bottle-model.test.ts`:
- **Both models (each test runs for 500 ml and 1 L):**
  - GLB structure (nodes, per-object materials, no textures, images or cameras, size, bounding box);
  - the Blender master, build script and print mapping sit beside the GLB, using the shared builder,
    with no imported or recovered asset;
  - the print mapping starts from the Studio config and keeps its proportions;
  - Front and Back sit opposite each other, inside the wall, with a seam gap;
  - the camera faces each side.
- **The 1 L model:**
  - it is its own model, with its own GLB;
  - it is labelled reference, its proportions are marked derived, and its capacity is 1000 ml;
  - its brimful/nominal ratio matches the 500 ml model's;
  - it is 80 mm across, wider and taller than the 500 ml;
  - it has the same neck and cap.
- **The 1 L mapping:**
  - it is its own, sized by the same rule;
  - the catalogue print area is kept as data and marked unverified;
  - it differs from the 500 ml mapping;
  - each mapping is refused for the other model.
- **Resolution:**
  - all 9 Lid Type × Capacity variants are checked with `resolveVariant`;
  - 500ml + Screw goes to the 500 ml model, 1L + Screw to the 1 L model, everything else to none;
  - an unknown model id throws.
- **Colours:** body and cap colours reach both models.
- **Artwork:** Front and Back bind to each model's own panels.
- **No cross-loading:** each model id maps to its own GLB import, and only the chosen URL is loaded.
- Unchanged from before: the manifest and mapping validators, colours, the material roles, the
  registry, the mug state equalling `mugMaterials`, and lazy loading.

`src/features/studio/preview-3d/preview-3d.test.tsx`, in the full Studio:
- **500 ml:** draws the 500 ml model.
- **New: 1 L:**
  - draws the 1 L model only, with the "1 L" footer;
  - colours and both sides reach it.
- **Stays 2D with the new message:** Flip 500 ml, Sipper 1 L and Screw 750 ml.
- **Still covered:** other drinkware has no toggle; fallbacks; the mug tests are unchanged.

### Browser (Playwright, production build): `e2e/studio-bottlepreview.spec.ts` (18 tests)

1. **The 500 ml journey, 1440 px:**
   - the product page is Coming Soon with no 3D requests;
   - 3D loads the 500 ml GLB, **never the 1 L one**;
   - Front and Back panel pixels, the white body and dark cap;
   - the 3/4 view and reset;
   - 3D ↔ 2D;
   - the teal body and red cap reach the model;
   - reload;
   - Lid Type → Flip: the catalogue SKU, then stays 2D with the message; back to Screw Cap.
2. **New: the 1 L journey, 1440 px:**
   - opened on the 1 L variant, with the catalogue SKU;
   - 3D loads the 1 L GLB, **never the 500 ml one**;
   - `data-capacity` is 1L, the footer says "1 L", and the colours are set;
   - pixel checks: indigo Front, teal body and red cap, then red Back;
   - 3D ↔ 2D keeps the model and side;
   - reload restores the 1 L SKU, model, colours and artwork.
3. **New:** Sipper 1 L and Screw 750 ml stay 2D with the message, and nothing 3D loads.
4. **No WebGL:** message, stays 2D, nothing 3D requested.
5. **The 500 ml GLB fails (404):** message, back to 2D, design intact.
6. **New: the 1 L GLB fails (404):** message, back to 2D, and the 500 ml model is not requested
   instead.
7. **Widths 1440, 1280, 820, 390, 360, each for 500 ml and 1 L (10 tests):**
   - the right model loads, never the other size's;
   - Front/Back switch;
   - the controls and toggle are in view;
   - the canvas is at least 200 × 200 with `touch-action: none`;
   - no sideways scroll; axe is clean.
8. **Keyboard and reduced motion.**
9. **The mug's 3D still works on the shared architecture:** no bottle model (either size) is
   requested.

`e2e/studio-mugpreview.spec.ts` (Mug V1, 9 tests) is unchanged.

### Results (2 December 2026, production build)

Run on the working tree (Mug Request 5 + Drinkware V1, uncommitted), production build, 3 December 2026.

| Check | Result |
|---|---|
| Unit / integration (`npx vitest run`) | 93 files, **1059 / 1059 passed**. A first full run had one timeout (`save-status.test.tsx`, 5.3 s against a 5 s limit while the browser preview server was busy); it passed 3 of 3 alone, and the whole suite then passed. |
| Focused Drinkware (`src/features/studio/preview-3d`, bottle + mug model + preview tests) | 3 files, **66 / 66 passed** |
| Typecheck (`react-router typegen && tsc -b`) | passed |
| Lint (`oxlint`) | passed, no warnings |
| Production build | passed. The 500 ml and 1 L GLBs are separate assets. |
| `e2e/studio-bottlepreview.spec.ts` | **18 / 18 passed** |
| Mug 3D (`e2e/studio-mugpreview.spec.ts`, unchanged) | passed in the full suite |
| Full browser suite (`npx playwright test`, desktop + mobile + tablet) | **485 passed, 2 failed, 535 skipped** (the skipped tests are desktop-only specs in the other projects) |

**The 2 full-suite failures are not Drinkware failures.** Both passed 2 of 2 when re-run alone:
- `studio-colour.spec.ts:374` H, an umbrella proof: `route.fetch: socket hang up (ECONNRESET)`. The local test server reset a connection.
- `studio-penmug.spec.ts:317` G, pen autosave: the save status was still "dirty" after 10 s under full-suite load.

**`studio-persistence`:** it did not fail in this run, so there was nothing to compare against HEAD.

## 11. Browser QA (manual, from screenshots)

- **500 ml, Front (1440):**
  - the artwork sits on the front panel, clear of the cap, shoulder and base edge;
  - the bare neck ring reads as metal; the black cap and loop as plastic.
- **1 L, Front (1440):**
  - a visibly taller, wider bottle with the same screw cap and loop;
  - the artwork is on its front panel, centred on the taller wall;
  - the footer reads "3D preview on a reference 1 L aluminium bottle · Reference V1 — supplier
    dimensions/template pending."
- **Back and 3/4:** the back artwork sits on the back panel. The white seam gap between the panels
  is visible in the 3/4 view, as intended.
- **Provisional, because supplier data is missing:**
  - both bottles' proportions and the cap shape;
  - the panel size and height for each capacity;
  - the seam position;
  - the blank colours.

  The 2D photo placement and the 3D panel are different preview mappings of the same Studio area.

## 12. Known limitations

- **Supplier certification:** both bottles are generic references, not the supplier's blanks. The 1 L
  proportions are derived from the capacity and the 500 ml reference, not measured.
- **Which configurations have 3D:**
  - **500ml + Screw Cap** and **1L + Screw Cap** are modelled;
  - 750ml, Flip Cap and Sipper Cap stay 2D, with a message (no valid 3D model exists for them).
- **Print mapping:**
  - it is a preview mapping, one per size; the single catalogue print area (19.1 × 17.8 cm) is shown
    scaled, as two separate panels;
  - a continuous wrap isn't modelled;
  - whether a 1 L bottle has the catalogue print area at all is unverified.
- **Colours and finish:**
  - the blank colours come from the product photo;
  - the original's colour presets (Silver, Matte Black, Royal Blue) are not imported, so the Studio
    offers custom colours only, as before;
  - the "Coated" finish is an approximation.
- **Changes while Preview is open:** colour, lid or capacity changes reach 3D when Preview is next
  opened (it is a modal dialog).
- **2D product photo:** the same screw-cap photo for every capacity and lid (unchanged); it doesn't
  show body or cap colours.
- **Other drinkware:** none gets 3D in V1.

## 13. Supplier data still required

1. A bottle drawing **for each capacity (500 ml, 750 ml, 1 L)**: height, body diameter, base,
   shoulder profile, neck diameter, bead and thread.
2. A cap drawing for each lid type (screw, flip, sipper): diameter, height, loop or spout, how it
   sits on the neck, and whether one cap fits every capacity.
3. A print template **for each capacity**:
   - printable width and height per side, and vertical position;
   - whether Front and Back are separate panels or one wrap;
   - seam position and allowed overlap;
   - bleed and safe zone on the bottle;
   - whether the catalogue's single 2250 × 2100 px area applies to every capacity.
4. Body colours (Silver, Matte Black, Royal Blue in the original), the cap colour options, and the
   coating finish (gloss level).

**When the data arrives:**
- **With drawings (1–2):** change that size's script parameters and re-run Blender. The web code
  reads the manifest.
- **With the print template (3):** edit that size's `print-mapping.json`. The model and code stay
  as they are.
- **A 750 ml model:** a third script, plus one line in `BOTTLE_3D_PRODUCTS`.

## 14. Files (this milestone)

New:
- `assets/3d/drinkware/shared/aluminium_bottle.py` (the shared builder)
- `assets/3d/drinkware/aluminium-bottle-500ml/`:
  - `build-aluminium-bottle-500ml.py` (parameters only; calls the shared builder)
  - `aluminium-bottle-500ml.blend`, `aluminium-bottle-500ml.glb`
  - `manifest.json`, `print-mapping.json`
- `assets/3d/drinkware/aluminium-bottle-1l/`:
  - `build-aluminium-bottle-1l.py`
  - `aluminium-bottle-1l.blend`, `aluminium-bottle-1l.glb`
  - `manifest.json`, `print-mapping.json`
- `src/features/studio/preview-3d/`:
  - `bottle-model.ts`, `bottle-model.test.ts`, `bottle-3d-preview.tsx`
  - `product-3d.ts`, `scene-kit.tsx`, `use-artwork-canvases.ts`
- `e2e/studio-bottlepreview.spec.ts`
- `docs/research/DRINKWARE_V1_REPORT.md`

Modified (the shared Mug + Drinkware 3D architecture):
- `src/features/studio/preview-3d/mug-3d-preview.tsx`: moved onto the shared scene kit. Same model,
  materials, constants, labels, test ids and data attributes.
- `src/features/studio/preview-3d/renderer-3d.ts`: a lazy renderer per product model; bottle props
  and a test hook.
- `src/features/studio/preview-3d/preview-3d.tsx`: `Preview3DSlot` for either model, with a fresh
  boundary per bottle size.
- `src/features/studio/preview-3d/preview-3d.test.tsx`: the bottle tests (500 ml and 1 L) added.
  The file's mug-photo adaptations belong to Mug Request 5 and are committed with it:
  - the image-loader stub;
  - the mug tests expecting the 2D mug photo instead of the flat canvas.
- `src/features/studio/preview/preview-dialog.tsx`:
  - asks `preview3DFor()` instead of `hasMug3D()`;
  - the noun, description (now with the size drawn) and reference label come from the model;
  - a configuration no model draws stays 2D with a message;
  - the mug's wording is unchanged.

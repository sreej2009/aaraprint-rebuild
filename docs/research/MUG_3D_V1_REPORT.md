# Mug 3D V1 — Fresh 11oz Mug Preview (Phase 4 M7)

> **Reference V1 — supplier dimensions/template pending.**
> This milestone adds a 3D preview built on a **standard reference 11oz ceramic mug**. It is not Aaraprint's or a supplier's certified blank, and the artwork panels on it are a **preview mapping**, not a statement of the physical print area. Nothing here should be used to make print files.

Inputs: `docs/research/MUG_PRODUCTION_SPEC.md` (pre-flight), the mug catalogue and Studio data, the existing Preview/Review architecture.

---

## 1. What was added

| Area | What | Where |
|---|---|---|
| Blender master | Fresh, generated 11oz mug (no reused or third-party geometry) | `assets/3d/mugs/standard-11oz/standard-11oz-mug.blend` |
| Build script | Builds the master, the GLB and the manifest from parameters; reproducible headless | `assets/3d/mugs/standard-11oz/build-standard-11oz-mug.py` |
| GLB | Runtime model | `assets/3d/mugs/standard-11oz/standard-11oz-mug.glb` |
| Manifest | Model id/version, dimensions, print UV panels, sides, materials, status `reference-v1` | `assets/3d/mugs/standard-11oz/manifest.json` |
| Model rules | Supported products, side mapping, colour mapping (pure, no three.js) | `src/features/studio/preview-3d/mug-model.ts` |
| 3D view | `Mug3DPreview`, lazily loaded | `src/features/studio/preview-3d/mug-3d-preview.tsx` |
| Wrapper | Lazy loading, loading state, error boundary, fallback | `src/features/studio/preview-3d/preview-3d.tsx`, `renderer-3d.ts`, `support.ts` |
| Integration | **2D \| 3D** toggle in Preview and Review | `src/features/studio/preview/preview-dialog.tsx` |
| Dependencies | `three` 0.187, `@react-three/fiber` 9.8 (+ `@types/three`) | `package.json` |
| Tests | 29 unit/integration tests, 9 browser tests | `src/features/studio/preview-3d/*.test.ts(x)`, `e2e/studio-mugpreview.spec.ts` |

No product data, launch catalogue, Studio editing behaviour, `../recovered` or `../recovered-additional` file was changed.

---

## 2. Fresh model dimensions (reference)

| Dimension | Value | Status |
|---|---|---|
| Nominal capacity | 11 oz | Reference |
| Body height (base to top of rim) | 95.0 mm | Reference (brief: "approximately 95 mm") |
| Body outer diameter | 82.0 mm | Reference (brief: "approximately 82 mm") |
| Wall thickness | 4.5 mm | Reference (typical ceramic mug) |
| Inner diameter at rim | 73.0 mm | Derived from the above |
| Rim | half round, radius 2.25 mm | Modelling choice |
| Inside floor height | 7.0 mm | Modelling choice |
| Outer foot fillet | 5 mm radius; unglazed foot ring 62–72 mm Ø; 1.5 mm underside recess | Modelling choice |
| Handle | C-shape, 12 mm wide × 8.5 mm thick, 68.1 mm tall; ends flare 40 % into the wall | Modelling choice |
| Overall width with handle | 113.84 mm | Measured from the model |
| Overall depth × height | 82.0 × 95.0 mm | Measured from the model |

**Why these are reference-only.** The pre-flight spec (§10–§11) found **no** physical mug data anywhere in the project: height, diameters, taper, handle, wall, print template and panel layout are all UNKNOWN. The brief supplied approximate dimensions for a *standard* 11oz mug so a believable preview can exist now. The manifest therefore says `productionStatus: "reference-v1"`, `supplierCertified: false`, and the UI shows "Reference V1 — supplier dimensions/template pending." When the supplier drawing arrives, the parameters at the top of the build script change, the script is re-run, and the React code doesn't change (it reads the manifest).

---

## 3. Blender topology approach

- **Generated, not sculpted or imported.** `build-standard-11oz-mug.py` builds everything with `bmesh` from the parameters above: run `blender -b --factory-startup --python build-standard-11oz-mug.py` (Blender 5.3 used).
- **Body: a revolved profile.** A half-section (inside floor → inside fillet → inside wall → rounded rim → outside wall → foot fillet → foot ring → underside recess) is revolved with **96 radial segments**. That is one vertex every 3.75°, enough for a smooth silhouette with smooth shading, and it puts the artwork panel edges exactly on edge loops. The result is quad-dominant, with triangle fans only at the two axis centres (inside floor and underside), manifold and watertight. Edge loops sit exactly at the artwork band's top and bottom.
- **Not a perfect primitive.** It has a rounded rim with a real wall thickness, an inner floor fillet, an outer foot fillet, an unglazed foot ring and an underside recess.
- **Handle: a separate mesh and material region.** A circular-ish ("squircle") cross-section, 20 segments, is swept along a Catmull-Rom C-curve (56 rings). The cross-section flares by 40 % over the last 14 % at each end for a soft, moulded join. Both ends finish **inside the wall** (between the inner and outer radius), so the handle is attached with no gap, nothing floats, and nothing shows inside the mug. End caps are closed, so the handle is watertight.
- **Shading:** smooth shading, sharp edges marked above 40° (foot ring and recess edges only).
- **Counts:** 8,572 triangles, 4,290 Blender vertices (6,322 GPU vertices after per-material splits), 7 primitives.

Visual check: headless Cycles renders of the master with a quadrant test pattern on each panel confirmed front/back orientation (handle left on the front, right on the back), upright artwork, round circles (no stretch), the handle clearance, and both panels reading in order around the mug.

---

## 4. UV strategy

| UV set | Name | Use |
|---|---|---|
| `TEXCOORD_0` | `print_uv` | **Artwork.** Each artwork side has its own material (`mug_print_front`, `mug_print_back`) and its own **0…1 island**. `u` runs around the mug by arc length, left to right as seen facing that side; `v` runs from the bottom (0) to the top (1) of the panel. Non-print faces carry a copy of `TEXCOORD_1` (never left at 0,0). |
| `TEXCOORD_1` | `material_uv` | A non-overlapping Smart UV unwrap of the whole mesh, kept for future AO or surface detail. Unused at runtime today. |

**Printable regions (manifest `artworkSides`):**

| Side | Material | Arc (Blender θ, handle at 180°) | Arc length | Height | Bottom–top (mm from base) | Aspect |
|---|---|---|---|---|---|---|
| Front | `mug_print_front` | 198.75° → 356.25° | 112.70 mm | 43.83 mm | 26.97 → 70.80 | 2.5714 (= 2700 / 1050) |
| Back | `mug_print_back` | 3.75° → 161.25° | 112.70 mm | 43.83 mm | 26.97 → 70.80 | 2.5714 |

- **Proportions are preserved.** Each panel's height is computed from its arc length ÷ the canvas aspect (2700 : 1050), so artwork is never stretched. The manifest validator refuses any panel whose aspect differs, and unit tests check it.
- **Not under the handle.** A 37.5° strip (≈ 26.8 mm of arc) centred on the handle has no print faces. There is a small 7.5° (≈ 5.4 mm) gap opposite the handle where the two panels meet.
- **Not on the inside, rim, handle or base.** Only the two panel materials ever receive a texture.
- **Why two panels, not one wrap.** The Studio keeps **Front and Back as separate artwork sides**, each with its own full 2700 × 1050 px canvas. The existing 2D on-product preview shows each side's whole canvas on its half of the mug photo. V1 keeps that behaviour: each side's whole canvas maps onto its own half of the mug. The pre-flight spec flags that this doesn't settle how Front/Back become one physical print (R1). If the supplier confirms a single continuous wrap, the manifest gains one `print_wrap` island and the runtime binds one canvas. The React architecture stays the same.

---

## 5. Artwork mapping strategy

1. Preview/Review already hold the design document in memory (unsaved changes included), and that is what 3D reads. Nothing is copied, saved or changed: no undo steps, no autosave.
2. For each side, the Studio's own **`Artwork`** component (the same Konva nodes as the editor and the 2D preview) is drawn on a small off-screen stage and read back at **2048 px wide** (≈ 2048 × 796) whenever Konva redraws it. That includes when fonts and images arrive. Without a background colour, the artwork is transparent.
3. Each panel's texture is a canvas filled with the **mug body colour**, with the side's artwork drawn over it at the panel's exact aspect. Changing the body colour recomposes the texture; the artwork itself isn't redrawn.
4. The texture is applied as `map` on that side's panel material (sRGB, `flipY = false` per glTF, anisotropic filtering), so artwork follows the mug's curvature exactly.
5. Switching sides in the side picker **turns the view** to that panel (eased, or instant with reduced motion). Both sides are always on the mug, and the side picker and the 2D preview stay in sync.

---

## 6. Material strategy

- GLB materials are named regions only (`mug_body`, `mug_print_front`, `mug_print_back`, `mug_rim`, `mug_interior`, `mug_handle`, `mug_base`), with neutral ceramic values. There is **no baked lighting, no baked artwork and no textures** in the GLB.
- At runtime each region becomes a `MeshPhysicalMaterial`:
  - **Gloss glaze:** roughness 0.12, clearcoat 0.35 (clearcoat roughness 0.05), IOR 1.5, metalness 0.
  - **Matte glaze:** roughness 0.62, no clearcoat.
  - **Foot ring:** at least roughness 0.55 and no clearcoat (unglazed look).
- **Lighting:** a generated `RoomEnvironment` (PMREM; no HDR files, no network), one soft directional light, Neutral tone mapping (keeps artwork colours close to the 2D preview), and a soft generated contact shadow (one 256 px gradient texture, no extra render pass). Renders on demand only, with no render loop while nothing moves.

**Option → material mapping (existing options only; nothing new is offered):**

| Source | Option / value (key) | Model part |
|---|---|---|
| Product blank | Personalised Mugs, Classic Photo Mug: white | body, handle, inside & rim |
| Product blank | Custom Mugs Black: black, matte by default | body, handle, inside & rim |
| Catalogue option | Handle Colour: `handle-white` / `handle-black` | handle |
| Catalogue option | Finish: `finish-matte` / `finish-glossy` | glaze (roughness / clearcoat) |
| Studio part colour | Mug body (12 presets + custom) | body, foot, and under the artwork |
| Studio part colour | Handle | handle |
| Studio part colour | Inside & rim | interior and rim |

Precedence: product blank → catalogue option → Studio part colour. A Studio part colour wins because the Studio saves it "as the colour to produce". This is a display rule only. The catalogue-vs-Studio handle conflict (spec R4) is still a business decision.

---

## 7. React Three Fiber architecture

```
PreviewDialog (Preview / Review)          ← existing; adds 2D | 3D state (2D by default, per opening)
 └─ PreviewBody                           ← existing; offers 3D only when hasMug3D(profile)
     ├─ 2D: Konva preview canvases        ← unchanged
     └─ 3D: Mug3DPreviewSlot              ← small, in the Studio bundle
          ├─ error boundary → back to 2D + message
          ├─ Suspense → "Loading 3D preview…"
          └─ lazy(mug-3d-preview.tsx)      ← separate chunk: three + @react-three/fiber + GLB URL
               ├─ ArtworkTexture × sides   (hidden Konva stages → canvases)
               └─ <Canvas frameloop="demand">
                    ├─ StudioLighting (RoomEnvironment)
                    ├─ MugModel (GLTFLoader, materials by manifest name, panel textures)
                    ├─ ContactShadow
                    └─ CameraRig (three OrbitControls, side turns, zoom limits, keys/buttons)
```

- **Stack:** `three` + `@react-three/fiber`. `@react-three/drei` was tried and measured. With tree-shaking it added almost nothing (994.35 kB vs 994.64 kB), and its features are replaced by three's own `OrbitControls`, `GLTFLoader` and `RoomEnvironment`. It was not kept, to stay at the minimum dependency set. No Draco/meshopt decoder is used, so nothing is fetched from a CDN.
- **One source of truth:** the manifest. Tests validate it: reference status, side materials, no-stretch aspect.
- **Supported products (V1):** `gift-mug-personalised`, `mug-classic-photo`, `gift-mug-custom-black`. These are the 11oz-class ceramic mugs on the 2700 × 1050 canvas whose look is known from their data. All other mugs keep 2D only, with the reason in code (`mug3DSupport`):
  - the 15oz mugs (3000 px canvas, a different blank);
  - the travel mug (steel, lid, 2700 × 1350);
  - both magic mugs (heat-reactive coating states not modelled);
  - the two-tone mug (which parts are coloured is unconfirmed).
- **Approval never depends on 3D.** Review's thumbnail is always the 2D preview. Approving from 3D switches Review back to 2D, pictures it, and approves (the same mechanism Print check already uses).

---

## 8. Performance

| Metric | Value |
|---|---|
| GLB size | 313,448 bytes (306 KB); 130 KB gzip; 84 KB brotli |
| Triangles | 8,572 |
| Vertices | 4,290 (Blender) / 6,322 (GPU, per-material splits) |
| Draw calls | 7 (6 body primitives + handle) + 1 shadow |
| Textures in the GLB | 0 |
| Runtime textures | 2 artwork canvases ≈ 2048 × 796 RGBA (≈ 6.5 MB GPU each before mipmaps); 1 shadow 256 × 256; environment PMREM |
| 3D chunk (`mug-3d-preview-*.js`, lazy) | 994.6 kB minified; 260.8 kB gzip; 214.4 kB brotli |
| Loaded on the product page | **nothing 3D** (checked in the browser test) |
| Loaded on opening the Studio / Preview | **nothing 3D** until 3D is chosen (checked) |
| Studio bundle growth | `mug-model` chunk 7.3 kB (3.1 kB gzip, includes the manifest) + the 3D wrapper and toggle in the Preview code |
| Initial page impact: mug product page | 259.4 → 260.1 kB gzip JS (+0.7 kB, +1 file). This is not new code: `product-workflow/options` (already loaded) became its own shared chunk because `mug-model` imports the mug palette from it. No 3D code or model. |
| Initial page impact: Studio route (entry + route imports) | 322.4 → 327.2 kB gzip JS (+4.8 kB: `mug-model` with the manifest, the 3D wrapper and toggle). No three.js, no GLB. |

Baseline: a production build of `main` @ `e62c717`, measured the same way (gzip of the JS a prerendered product page preloads, and of the Studio route's module list in the React Router manifest).

The build prints Vite's "chunk larger than 500 kB" notice for the lazy 3D chunk. That is three.js itself, it only loads when 3D is chosen, and it isn't suppressed.

---

## 9. Accessibility

- **2D | 3D** is a labelled segmented control ("2D or 3D preview"): arrow keys move, Space/Enter picks, and its keys never reach the editor behind the dialog. It isn't shown in Print check.
- **3D view** is a focusable `role="application"` region named for the side ("Front artwork on a 3D reference mug…"):
  - ← / → turn the mug, + / − zoom, Home resets;
  - every action also has a labelled button (Turn left, Turn right, Zoom out, Zoom in, Reset 3D view; 44 px targets on touch);
  - Tab moves on, so there is no keyboard trap. Escape closes an open tooltip, then the dialog, as elsewhere in the app.
- The dialog description and footer say "3D" and carry the reference label; the area's accessible name includes "on the 3D mug".
- **Reduced motion:** `prefers-reduced-motion: reduce` turns off orbit damping and eased turns, so side switches and button steps jump. It's tested.
- **Touch:** one-finger drag orbits and pinch zooms. The canvas has `touch-action: none`, so drags don't scroll the page. Panning is off, and polar limits stop the view going under the mug.
- axe (WCAG 2.2 AA + best practice) passes on the 3D Preview at 1440, 1280, 820, 390 and 360 px.

---

## 10. Fallback behaviour

| Situation | Result |
|---|---|
| WebGL not available | Choosing 3D keeps 2D and shows "The 3D preview isn’t available on this device, so you’re seeing the 2D preview." (`role="status"`, non-blocking). Nothing 3D is downloaded. |
| Model or chunk fails to load, drawing throws, WebGL context lost | Error boundary or context-lost handler → back to 2D with "The 3D preview couldn’t be loaded, so you’re seeing the 2D preview. Your design is unchanged." Choosing 3D again retries. |
| Any of the above during Review | Approval and the cart work as before (tested with WebGL disabled). |
| Unsupported mug, other products, Print check | No 3D option at all. |

---

## 11. Tests

**Unit / integration (Vitest), `src/features/studio/preview-3d/`:**
- `mug-model.test.ts` (21):
  - manifest: reference status, dimensions, source files exist, GLB byte count, no-stretch aspect, handle clearance and no overlap, front/back view directions, material regions, validator refusals;
  - GLB structure: nodes, materials, no textures/images/cameras, panel primitives with `TEXCOORD_0`, handle material only;
  - supported products and stated reasons for the others;
  - artwork-side mapping (same objects, missing and extra sides);
  - option → material mapping (product, catalogue Handle Colour/Finish, Studio part colours and precedence, invalid values);
  - finish settings.
- `preview-3d.test.tsx` (8), in the full Studio:
  - the toggle is offered only for supported mugs;
  - 2D is the default and nothing 3D renders before it's chosen;
  - both sides reach 3D, and side switches follow;
  - back to the same 2D preview and side;
  - colours are passed;
  - the design is never changed;
  - no-WebGL fallback, failure fallback and retry;
  - 2D again on every opening.

**Browser (Playwright, production build), `e2e/studio-mugpreview.spec.ts` (9), using real WebGL and pixels read from the 3D canvas:**
1–16. Product page (nothing 3D loaded) → Studio on the mug photo → artwork on both sides → Preview in 2D → 3D loads now (chunk + GLB) → front artwork pixel on the front panel → Back turns to the back artwork → 3D → 2D → 3D keeps the side → Navy body / Red handle reach the model while artwork stays → reload keeps design and colours → Review in 3D → approve from 3D (2D thumbnail) → design attached → cart.
17. WebGL disabled: message, stays 2D, nothing 3D downloaded, Review approves.
18. 1440, 1280, 820, 390, 360 px: 3D fits, no sideways scroll, controls in view, `touch-action: none`, axe clean.
19. Keyboard: toggle by keys, arrow keys turn the mug, Home resets, Tab moves through the buttons and out, Escape closes.
20. Reduced motion: side switch jumps, picture stable after.

**Existing test updated:** `e2e/studio-flows.spec.ts` › "every product family" counted every radio in the Preview dialog as "two sides". Custom Mugs Black now also has the 2D | 3D radios, so the check is scoped to the "Side to preview" group. What it checks is unchanged.

**Quality gates run:** lint (oxlint), typecheck (`react-router typegen && tsc -b`), unit tests (91 files, 1,002 tests, including the 2 new files and 29 new tests), production build, full Playwright suite (desktop, mobile, tablet).

---

## 12. Known limitations

- **Reference geometry.** Dimensions, panel size and positions are V1 references (§2). The panels are a *preview mapping* that keeps the Studio's 2700 × 1050 coordinate system. They don't claim the physical print area is 228.6 × 88.9 mm; on this model each panel is 112.7 × 43.8 mm.
- **Front/Back vs physical print (spec R1)** is unresolved. V1 mirrors the existing 2D behaviour (each side on its half).
- **Supported products:** 3 of the 9 catalogue mugs (§7). The 15oz, travel, magic and two-tone mugs stay 2D-only until they have their own blanks or confirmed colour regions.
- **Printing on coloured mugs** is drawn as opaque artwork over the body colour. Real sublimation on dark or coloured glazes behaves differently (spec §11 D14).
- **Colour accuracy:** sRGB hex values on a physically based material under a neutral environment are approximate.
- **Handle colour conflict** between the catalogue option and the Studio part colour (spec R4) is shown by a display precedence rule, not resolved.
- **Editing stays 2D.** 3D lives in Preview and Review only. The editor workspace, Product options, Save, Undo, Print check, Proof export and the cart are unchanged.
- **Bundle:** the lazy 3D chunk is ~261 kB gzip (three.js). It's only downloaded on first use of 3D.
- `TEXCOORD_1` (material UV) is shipped but not used yet (+~50 KB uncompressed).

---

## 13. Production data still required

Unchanged from `MUG_PRODUCTION_SPEC.md` §11, now needed to replace the V1 references:

1. Which physical blank each mug SKU uses, with the supplier's dimensioned drawing.
2. Height, rim/body/base diameters, taper, wall thickness, handle size and attachment heights, rim and foot profile (mm, tolerances).
3. The official print template per blank: printable width × height, offsets from rim and base, handle clearance, seam/overlap, bleed and safe margin.
4. One continuous wrap or two panels (Front/Back), with panel positions relative to the handle.
5. Printing method, file format, DPI, colour profile, mirroring.
6. Glaze finish and real colour references for every body, handle and inside/rim option; magic-mug coating states; two-tone coloured regions; travel-mug construction.

When these arrive:
1. Update the parameters in `build-standard-11oz-mug.py` (or add a blank alongside it).
2. Re-run Blender headless.
3. Commit the new `.blend`, `.glb` and `manifest.json`.
4. Optionally add the newly supported slugs to `MUG_3D_PRODUCTS`.

The React code does not change.

# 22 products: existing 2D and 3D inventory and gap audit

Status: **AUDIT ONLY, awaiting owner review.** No source, asset, Blender file, catalogue, status,
branch or worktree was changed. The only file added is this report.

Audited 14 Dec 2026 on `feat/business-cards-bc4-finish-3d` at `7fe5137` (BC-4). The 2D findings
reuse the verified results of `PRODUCT_CATALOGUE_COMPLETION_AUDIT.md` (same day, same commit, no
change since): data scan of every record, the full customer journey and the phone check on the
production build.

Read-only sources inspected: the repo; the card lab
`D:\Development Filed\Scrab\aaraprint-3d-lab\business-cards\card-parametric\`; the packaging lab
`D:\Development Filed\Scrab\aaraprint-3d-lab\packaging-boxes\` (**available**); the Packaging spike
worktree `D:\Development Filed\Scrab\aaraprint-packaging-spike\` (branch
`feat/packaging-mailer-3d-spike`, `3663375`, read through git only); `..\recovered`,
`..\recovered-additional`, `..\live-audit-assets`. No `.blend` file was opened; Blender files are
described from their manifests, build scripts and lab reports.

---

## 1. Executive summary

- **No product is A (2D complete + 3D complete).** 5 are B, 12 are D, 5 are E (no record).
- **3D exists in the app for 2 of the 22 products, partly:** Business Cards (15 of 26 records,
  generated in the browser, BC-1/2/4) and Mugs (3 of 8 records, one 11 oz reference GLB). Bottles
  and the umbrella also have 3D but are not in the 22.
- **2D works end to end for every record that exists** (design, upload, preview, proof, approve,
  cart, phone — 158/158 in the catalogue audit). It is *complete* for 5 products; for 12 an ordered
  option (size, shape, sides, folds, pages, stock colour) isn't reflected in the design area.
  **No product has a print-ready production file**: the proof PNG/PDF is explicitly "a proof to
  check, not a print-ready file" (server-side print files are Phase 6). This is one site-wide item,
  not counted against each product.
- **Large reusable 3D assets already exist outside the app:**
  - **Card lab:** a parametric `.blend`, 33 GLBs, 47 presets including die outlines (circle, oval,
    ticket, arch, tag, CR80), clear/frosted PVC, metals (steel, black, gold), wood, **laser
    engraving presets**, folded cards, stock textures. This covers most of the missing card 3D and
    most of nameplates, laser tags and metal medals — as reuse.
  - **Packaging lab:** 6 box types, 18 validated presets, GLBs, dieline SVGs, an analytic fold in
    JS, final QA passed (7 Dec 2026). The **analytic hinge fold** is reusable for brochures,
    envelopes and notebook covers, not only boxes.
  - **Packaging spike:** a working mailer-box 3D preview (Small/Medium/Large) with a TypeScript
    port of the fold — on a branch cut from BC-1, so it conflicts with BC-4 in three shared files.
- **Genuinely missing 3D sources** (need Blender): T-shirt and cap (no rights-cleared model), pen
  archetypes, 15 oz and insulated mugs, roll-up and tabletop standee hardware, acrylic QR stand,
  keychain hardware, trophies, medal ribbon/loop. Everything flat (letterheads, flyers, stickers,
  labels, nameplates, tags, keychain bodies, card shapes) can be generated in code from the
  existing card geometry once it accepts an outline.

---

## 2. 2D status (22 products)

"Records" are catalogue records today. "Complete" means the design area, sides, bleed/safe, upload,
editing, preview and proof are right for **every** orderable option. All existing records share
the same Studio (verified journey 158/158, phone 158/158).

| # | Product | Records | 2D | Complete / partial records | What is missing (2D) |
|---:|---|---:|---|---|---|
| 1 | Business Cards | 26 | **Partial** | 16 / 10 | circle, oval: size option not applied; leaf, custom-shape: no die line (rounded-rect stand-in); kraft, eco, pearl: stock colour not shown; transparent: no white ink; diamond: foil unspecified; magnetic: printable back offered |
| 2 | Flyers and Brochures | 14 | **Partial** | 5 / 9 | double-sided A4/A5 flyers can't design the back; flyer-bulk size; brochures: no fold/panel guides; booklet: no pages |
| 3 | Letterheads | 4 | **Complete** | 4 / 0 | — |
| 4 | Envelopes | 2 | **Partial** | 0 / 2 | address window not shown |
| 5 | Bill Books | 1 | **Complete** | 1 / 0 | numbering not an option (to confirm) |
| 6 | Product Stickers | 1 | **Complete** | 1 / 0 | back side offered (confirm printer) |
| 7 | Roll Labels | 2 | **Partial** | 0 / 2 | Shape (circle, rounded) not applied |
| 8 | Industrial Safety Labels | 1 | **Complete** | 1 / 0 | — |
| 9 | Vinyl Banners | 1 | **Partial** | 0 / 1 | Size not applied (3:2 area for every size) |
| 10 | Roll-up Standees | 4 | **Partial** | 0 / 4 | Stand Width / Size not applied |
| 11 | Acrylic QR Stands | 1 | **Partial** | 0 / 1 | Size not applied |
| 12 | Acrylic Nameplates | 0 | **None** | — | no catalogue record |
| 13 | Machine Nameplates | 0 | **None** | — | no catalogue record; no engraving mode |
| 14 | Laser Engraved Tags | 0 | **None** | — | no catalogue record; no engraving mode |
| 15 | Custom Trophies | 0 | **None** | — | no catalogue record |
| 16 | Medals | 0 | **None** | — | no catalogue record |
| 17 | Keychains | 4 | **Partial** | 1 / 3 | custom shapes have no outline; oval drawn as rounded rect; "printed both sides" acrylic has one side |
| 18 | Mugs | 8 | **Partial** | 6 / 2 | two-tone and insulated: body colour/steel not shown, no photo |
| 19 | Notebooks | 3 | **Partial** | 1 / 2 | "A4" and personalised notebook cover area 76 × 102 mm |
| 20 | Pens | 49 | **Complete** | 49 / 0 | (pen-recycled-paper has no product photo; flat area) |
| 21 | T-shirts | 13 | **Partial** | 0 / 13 | garment not shown; chosen colour never shown |
| 22 | Caps | 11 | **Partial** | 0 / 11 | as T-shirts; embroidery limits not modelled |

What every existing record has (verified): catalogue record and Studio profile; print size at DPI;
bleed and safe zone; front/back (or front only, per family); text, shapes, images, upload, templates,
QR, tables; undo, autosave and versions (this browser); 2D Preview; Print check; proof PNG and PDF
at print size; Review and approval; add to cart; phone layout. On-product photo views exist only
for mugs (5) and pens (48).

---

## 3. 3D status (22 products)

| # | Product | 3D in the app | Source / model | Status |
|---:|---|---|---|---|
| 1 | Business Cards | **Yes, 15 of 26 records**: standard, classic, bulk, matte, glossy, premium-matte, velvet, premium-plus, qr-code, rounded-corner, square, linen, extra-thick (white/black core), foil, spot-uv | generated in the browser (`card-geometry.ts`), no GLB; data `assets/3d/business-cards/card-model.json` 1.2.0 | **Partial**: no 3D for circle, oval, leaf, custom-shape (shape), kraft, eco, pearl, diamond, transparent, magnetic, non-tearable |
| 2 | Flyers and Brochures | No | — | Missing |
| 3 | Letterheads | No | — | Missing |
| 4 | Envelopes | No | — | Missing |
| 5 | Bill Books | No | — | Missing |
| 6 | Product Stickers | No | — | Missing |
| 7 | Roll Labels | No | — | Missing |
| 8 | Industrial Safety Labels | No | — | Missing |
| 9 | Vinyl Banners | No | — | Missing |
| 10 | Roll-up Standees | No | — | Missing |
| 11 | Acrylic QR Stands | No | — | Missing |
| 12 | Acrylic Nameplates | No | — | No record |
| 13 | Machine Nameplates | No | — | No record |
| 14 | Laser Engraved Tags | No | — | No record |
| 15 | Custom Trophies | No | — | No record |
| 16 | Medals | No | — | No record |
| 17 | Keychains | No | — | Missing |
| 18 | Mugs | **Yes, 3 of 8 records**: gift-mug-personalised, mug-classic-photo, gift-mug-custom-black | `assets/3d/mugs/standard-11oz/` (`.glb`, `.blend`, build script, manifest; Reference V1) | **Partial**: 15 oz (decorative, latte), magic, two-tone, insulated not supported (documented in `mug-model.ts`) |
| 19 | Notebooks | No | — | Missing |
| 20 | Pens | No | — (2D product photos only) | Missing |
| 21 | T-shirts | No | `apparel-tshirt-classic-cotton` profile names `shirt_baked.glb` (licence unknown); not wired | Missing |
| 22 | Caps | No | — | Missing |

### 3.1 Classification

| Class | Products |
|---|---|
| A. 2D complete + 3D complete | none |
| B. 2D complete + 3D missing | Letterheads, Bill Books, Product Stickers, Industrial Safety Labels, Pens |
| C. 2D partial + 3D complete | none |
| D. 2D partial + 3D missing or partial | Business Cards (3D 15/26), Mugs (3D 3/8), Flyers and Brochures, Envelopes, Roll Labels, Vinyl Banners, Roll-up Standees, Acrylic QR Stands, Keychains, Notebooks, T-shirts, Caps |
| E. No implementation / no catalogue record | Acrylic Nameplates, Machine Nameplates, Laser Engraved Tags, Custom Trophies, Medals |

Business Cards and Mugs are D because their 3D covers only some records; they are the most
advanced products and must not be rebuilt.

---

## 4. Existing Blender and GLB inventory

### 4.1 In the repo (`aaraprint-rebuild/assets/3d/`, tracked in git)

| Asset | Files | Used by | Notes |
|---|---|---|---|
| Business card (parametric) | `business-cards/card-model.json`, `linen-normal-512.png`, `build-linen-normal.mjs` | BC-1/2/4 card 3D | no GLB by design; geometry generated in code |
| Mug, standard 11 oz | `mugs/standard-11oz/standard-11oz-mug.{blend,glb}`, `build-standard-11oz-mug.py`, `manifest.json` | 3 mugs | Reference V1, supplier template pending |
| Aluminium bottle 500 ml / 1 L | `drinkware/aluminium-bottle-{500ml,1l}/*.{blend,glb}`, build scripts, `manifest.json`, `print-mapping.json`; `shared/aluminium_bottle.py` | drinkware (not in the 22) | pattern for cylindrical wrap |
| Umbrella single-fold | `umbrellas/umbrella-single-fold/*-reference-v1.{blend,glb}`, build script, manifest, `print-mapping.json` | umbrella (not in the 22) | pattern for fabric panels |

### 4.2 Card lab (`aaraprint-3d-lab/business-cards/card-parametric/`, outside git, read-only)

| Asset | Contents | Reuse for |
|---|---|---|
| `card-parametric-lab-v1.blend` (+ `.blend1`) | parametric card scene | source for any new card/plate variant |
| `exports/templates/` (17 GLB) | flat 88.9×50.8 r0/r3/r6, 85×55, 63.5² r0/r3, leaf r6, **die circle 63.5, oval 88.9×50.8, tag, arch, ticket, CR80, CR80 metal cut**, fold side/top | circle/oval cards, tags, keychains (outlines); folded cards |
| `exports/reference/` (16 GLB) | finished references incl. **pvc-clear, pvc-frosted, metal steel print, metal black etch cut, wood walnut engrave**, letterpress, foil/holo | transparent cards, acrylic nameplates/QR stands, machine nameplates, laser tags, medals (metal) |
| `card-presets.json` | 18 stocks (incl. PVC clear/frosted, metal steel/black/gold, wood), 7 finishes, 5 foils, **3 laser engraving presets**, outlines, edges, folds, 47 presets | materials and outlines for flat products |
| `textures/stocks/` | linen, felt, laid, brushed metal, wood height/normal/colour | substrates |
| `WEB-HANDOFF.md` v1.1 | frame, UVs, materials, relief, die-line contract, folding (morph or analytic) | the contract BC-1/2/4 already follows |
| `renders/` 01–24 | lab verification renders | visual references |

Missing in the lab: kraft, pearl and glitter (diamond) stocks; non-tearable synthetic stock; magnet backing.

### 4.3 Packaging lab (`aaraprint-3d-lab/packaging-boxes/`, outside git, read-only) — available

| Asset | Contents |
|---|---|
| `packaging-box-lab-v1.blend` | 18 closed `BOX_<preset>` objects (images external) |
| `exports/glb/` (18 GLB, 65.8 MB) | cartons (RTE ×7, STE), mailers (E ×2 + small/medium/large, B kraft), sleeve ×2, rigid ×2, magnetic ×2, window |
| `exports/web/` (3 GLB) | `mailer_{small,medium,large}_e.analytic.glb` (flat + hinge table, no morphs) |
| `exports/dielines/` (72 SVG) | production, outside-proof, inside-proof dielines per preset |
| `textures/artwork/`, `textures/tiles/` | print sheets + panel maps (`__panels.json`), board tiles (fibre, kraft, linen) |
| `web/carton-fold.mjs`, `web/box-fold.mjs` (+ tests) | dependency-free analytic fold for all six types |
| `PACKAGING_FINAL_QA_REPORT.md`, `PACKAGING_ASSET_MANIFEST.json`, `WEB-HANDOFF.md`, `PACKAGING_BROWSER_INTEGRATION_PLAN.md` | QA passed for all 18; manifest with sizes and SHA-256 |

QA caveats (the lab's own): three.js runtime not exercised in the lab; mailer/rigid/magnetic need
texture resizing and KTX2 before mobile (153–203 MiB GPU as PNG); KTX2 encoder install not approved;
calibration presets are internal only.

### 4.4 Packaging spike worktree (`aaraprint-packaging-spike`, read-only)

- Branch `feat/packaging-mailer-3d-spike`, 3 commits on top of **`bdc7689` (BC-1)**.
- `assets/3d/packaging/mailer-{small,medium,large}-e/` (`.glb` 0.89 MB each — the lab's analytic web
  variant; `dieline.json`, `fold-reference.json`, `manifest.json`).
- Code: `preview-3d/box-3d-preview.tsx`, `box-fold.ts` (TypeScript port of the lab fold, < 0.001 mm
  vs numpy), `box-model.ts`, `box-models.ts` (registry), `box-model-assets.ts`, `box-sheet-art.ts`,
  `packaging-spike/box-spike.ts` (in-memory profile swap behind a dev flag), tests and
  `e2e/studio-boxpreview.spec.ts`; docs `PACKAGING_MAILER_SPIKE.md`, `PACKAGING_SPIKE_2_PLAN.md`.
- Product served: `packaging-mailer-box` only (not one of the 22), development only.
- It also edits `product-3d.ts`, `renderer-3d.ts` and `preview-3d.tsx`, which BC-2/3/4 changed since
  `bdc7689`: merging needs a rebase onto `7fe5137`.

### 4.5 Recovered / third-party models

| File | Rights (from `profiles-meta.json`) | Status |
|---|---|---|
| `recovered-additional/models/polo-shirt.glb` (0.65 MB) | CC BY 4.0, "POLO SHIRT" by arvintriyoga, attribution required | named in 43 polo profiles (`model3d`), no print areas, not wired; polos are not in the 22 |
| `recovered/shirt_baked.glb`, `live-audit-assets/3d/shirt_baked.glb` (1.0 MB) | **unconfirmed** (original homepage shirt) | named in `apparel-tshirt-classic-cotton`; must not be used until rights are confirmed |

No other GLB, GLTF, FBX, OBJ, USDZ or `.blend` exists in these folders (81 model/source files in all).

---

## 5. Existing reusable components

### 5.1 2D (Studio), `src/features/studio/`

| Component | Path | Reuse |
|---|---|---|
| Profiles (print size, DPI, bleed, safe, trim, sides) | `profile/*`, `public/api/v1/studio/<slug>.json` | every product; extend trims to outlines |
| Workflow registry (families, options, entry, pricing, validation) | `src/features/product-workflow/*` | every product |
| Workspace / product photo frames | `workspace/workspace.ts`, `product-view/*` | mugs, pens (photo frames) |
| Canvas, tools, inspector, templates, uploads, QR, tables | `canvas/`, `tools/`, `inspector/`, `templates/`, `assets/` | every product |
| Finishes (foil, Spot UV plate/ink views) | `finishes/*` (BC-3) | foil/spot on other products |
| Print check and proof (PNG + PDF at print size) | `preflight/proof-*.ts`, `print-status.ts` | every product; extend with fold/window/panel guides |
| Approval, persistence, cart | `approval/`, `persistence/`, `src/features/cart/` | every product |

### 5.2 3D, `src/features/studio/preview-3d/`

| Component | Path | Reuse |
|---|---|---|
| `Preview3DShell`, `ArtworkTexture` (incl. BC-4 finish views), `CameraRig`, `StudioLighting`, `ContactShadow` | `scene-kit.tsx` | every new 3D product |
| Lazy chunk per model + test stand-ins | `renderer-3d.ts` | every new 3D product |
| Slot, error boundary, fallback reasons (incl. F7 finish) | `preview-3d.tsx` | every new 3D product |
| Product → model registry | `product-3d.ts` (`preview3DFor`) | add one entry per model |
| WebGL support, reduced motion | `support.ts` | as is |
| Artwork canvases | `use-artwork-canvases.ts` | as is |
| Parametric slab (rounded rect, thickness, front/back/edge, uv/uv1/uv2) | `card-geometry.ts` | **flat products**, once it takes an outline (circle, oval, die path) |
| Stocks, finishes, edges, plies | `card-model.ts`, `card-surface.ts`, `card-edge.ts` | paper/board products |
| Mask bake, wet look, relief normals, foil layer | `card-finish-bake.ts`, `card-finish-3d.ts`, `card-3d-preview.tsx` | engraving (relief), foil, spot UV on other products |
| GLB wrap mapping (mug), print-mapping.json pattern (bottle, umbrella) | `mug-model.ts`, `bottle-model.ts`, `umbrella-model.ts` | 15 oz / insulated mugs, pens (cylindrical), apparel panels |
| Analytic hinge fold, box sheet art, box registry (spike branch) | `box-fold.ts`, `box-sheet-art.ts`, `box-models.ts` | boxes; brochures, envelopes, notebook covers |

Existing 3D tests: unit `card-*.test.ts`, `mug-model.test.ts`, `bottle-model.test.ts`,
`umbrella-model.test.ts`, `preview-3d.test.tsx`; e2e `studio-cardpreview`, `studio-cardedge`,
`studio-cardfinish3d`, `studio-mugpreview`, `studio-bottlepreview`, `studio-umbrellapreview`
(+ spike `studio-boxpreview` on its branch). Screenshots are written by these specs to
`test-results/` (not kept in git); lab renders are in each lab's `renders/`.

---

## 6. Product-wise mapping and exact work

Shared 2D path for every existing record: catalogue `public/api/v1/catalogue/products/<slug>.json`,
profile `public/api/v1/studio/<slug>.json`, Studio `src/features/studio/*`. "Code" = Claude Code,
"Blender" = Claude Desktop + Blender.

| # | Product | Existing 3D source / assets | Reuse | Exact work |
|---:|---|---|---|---|
| 1 | Business Cards | `preview-3d/card-*`, `card-model.json`; lab templates (die circle, oval, leaf r6), pvc clear/frosted, references | card geometry, BC-3/4 finish layers, lab outlines | Code: outline support in `card-geometry` (circle, oval from lab outlines) and apply Diameter/Oval Style; die-line input for leaf/custom (needs supplier leaf outlines and a cut-path upload); transparent (lab PVC + white-ink plate, like BC-3 plates); magnetic (front only + magnet back material); kraft/eco/pearl/diamond stock looks (Blender: tile textures if wanted). **Do not rebuild BC-1/2/4.** |
| 2 | Flyers and Brochures | none | card slab (thin sheet), lab fold templates, packaging analytic fold | Code: 2D back side for double-sided, size → area, fold/panel guides, booklet pages; 3D sheet from the slab; folds from the hinge fold (port shared from spike `box-fold.ts`) |
| 3 | Letterheads | none | card slab | Code: thin A4 sheet preset (paper stock), optional stack |
| 4 | Envelopes | none | card slab + hinge fold | Code: window guide in 2D and as a cut-out in 3D; flap fold via hinge fold |
| 5 | Bill Books | none | card slab | Code: parametric pad (cover + page block); Blender only if a bound/stapled look is wanted |
| 6 | Product Stickers | none | card slab (thin, kiss-cut outline later) | Code: sticker preset (vinyl/paper material); outline when shapes are added |
| 7 | Roll Labels | none | card slab for one label | Code: shape → trim (circle, rounded); parametric roll (core + wound labels) in code |
| 8 | Industrial Safety Labels | none | card slab, lab finishes | Code: label preset (polyester/vinyl, matte/gloss) |
| 9 | Vinyl Banners | none | slab as a thin flexible sheet | Code: size → area; banner sheet with hem; Blender: grommet (one small reusable asset) |
| 10 | Roll-up Standees | none | sheet for the graphic | Code: width → area; Blender: roll-up base, pole, top rail (3 widths parametric), tabletop stand |
| 11 | Acrylic QR Stands | none | lab PVC clear material | Code: size → area; Blender: acrylic block/L-stand (or parametric in code) |
| 12 | Acrylic Nameplates | none | lab PVC clear/frosted, card slab | Owner: catalogue record. Code: acrylic plate preset (+ standoffs); Blender: standoff/stand hardware |
| 13 | Machine Nameplates | none | lab metal steel/black, engraving presets, BC-4 relief bake | Owner: record. Code: metal plate preset with engraving relief (reuse `reliefNormals` + foil metal layer), mounting holes |
| 14 | Laser Engraved Tags | none | lab tag outline (hole, chamfer), metal/wood + engraving | Owner: record. Code: tag preset from the lab outline; 2D engraving mode (one-colour) |
| 15 | Custom Trophies | none | none | Owner: record and trophy types. Blender: trophy models (a few base shapes) with a plate area; Code: plate artwork mapping |
| 16 | Medals | none | card slab (disc), lab metals, engraving | Owner: record. Code: disc medal (circle outline, metal, relief); Blender: ribbon and loop |
| 17 | Keychains | none | card slab + outlines, lab acrylic | Code: outlines (oval, custom cut path), two printed sides where sold; Blender: split ring/chain, LED body for the light keychain |
| 18 | Mugs | `standard-11oz-mug.{blend,glb}`, `mug-model.ts`, `mug-3d-preview.tsx` | the whole mug pipeline | Blender: 15 oz blank, insulated travel mug (steel, lid); Code: map them; two-tone = material zones on the 11 oz model; magic mug = material states. **Do not rebuild the 11 oz mug.** |
| 19 | Notebooks | none | card slab (cover), hinge fold for the wrap cover | Data: real cover sizes; Code: parametric book (cover wrap + block) |
| 20 | Pens | none (2D photos with placements) | cylindrical wrap pattern (mug/bottle) | Blender: a few pen archetypes (click, twist, cap, roller) with a print band UV; Code: map 49 records to archetypes and finishes — no 49 models |
| 21 | T-shirts | none usable (`shirt_baked.glb` rights unknown) | apparel print areas, garment colours (catalogue) | Blender: rights-clean T-shirt (front/back print panels, colour material); Code: apparel 3D + colour in 2D |
| 22 | Caps | none | as T-shirts | Blender: cap model (front panel print/embroidery area); Code: map + colour; embroidery rules in 2D |

---

## 7. Duplicate-work risks

1. **Re-modelling cards or the mug.** BC-1/2/4 cards are generated in code; the 11 oz mug has a GLB,
   `.blend` and build script. New card shapes and mugs must extend these, not replace them.
2. **Shipping lab card GLBs alongside the generator.** The lab's 33 card GLBs are references and
   outline sources; the app should keep one card pipeline (the generator).
3. **A second box or fold implementation.** The lab has `carton-fold.mjs`/`box-fold.mjs`; the spike
   has `box-fold.ts`. Brochures, envelopes and boxes should share the spike's TypeScript fold.
4. **Spike divergence.** The spike is cut from BC-1 and edits the same 3D registry files as BC-4;
   integrating it means a rebase, not copying files across.
5. **One model per pen.** 49 pens map onto a few archetypes; per-record models would multiply work.
6. **Separate 3D shells per product.** All new products should use `Preview3DShell`, the lazy
   loader and `preview3DFor`, as cards, mugs, bottles and the umbrella do.
7. **Using `shirt_baked.glb`** (rights unconfirmed) or `polo-shirt.glb` without attribution.
8. **Building 3D before fixing 2D.** Where the design area doesn't follow size/shape (banners,
   standees, QR stands, labels, card shapes), a 3D model would show the wrong artwork; fix 2D first.
9. **Duplicate catalogue records** noted in the catalogue audit (e.g. two 11 oz mugs, two executive
   pens with identical data): model once, map both.

---

## 8. Packaging asset reuse assessment

| Item | Reusable? | For |
|---|---|---|
| Lab presets, GLBs, dielines, panel maps (18) | **Yes** (desktop as is; mobile after texture resize + KTX2) | Gift Boxes (rigid, magnetic, sleeve), Custom Cartons (RTE/STE, window), mailers |
| Spike app code (`box-3d-preview`, `box-fold`, `box-model(s)`, `box-sheet-art`) | **Yes**, after rebase onto BC-4 | every box product; fold also for brochures, envelopes, notebook covers |
| Dieline SVGs | **Yes** | 2D: the box design area should become the dieline with panel guides (today a single rectangle per side) |
| Calibration presets | **No** (internal QA only) | — |

Gaps: catalogue box sizes differ from lab presets (e.g. pull-out 6×4×2 in / 10×7×3 in) — new presets
from the lab's parametric generator, not new models; KTX2 encoder approval; supplier dielines.
Paper bags have no lab type (bag = new parametric type later). Boxes are not in the 22, so this is
groundwork only; the Packaging spike stays isolated.

---

## 9. Recommended development order (reuse first)

| Step | Products | Why first | Mostly |
|---:|---|---|---|
| 1 | 2D fixes that 3D depends on: size/shape → design area, double-sided back, envelope window, magnetic back, notebook sizes | wrong 2D would make 3D wrong too | Code |
| 2 | **Outline support in the card generator** + lab outlines | unlocks circle/oval cards and every flat shape | Code |
| 3 | Flat sheet family on the same generator: Letterheads, Stickers, Industrial Labels, flat Flyers, Bill Books (pad) | B-class products; no new assets | Code |
| 4 | Card materials: transparent (lab PVC + white plate), magnetic, kraft/eco/pearl/diamond looks | finishes the Business Cards line | Code (+ Blender tiles if needed) |
| 5 | Shared hinge fold (from the spike): Brochures, Envelopes, notebook covers | reuses tested fold maths | Code |
| 6 | Metal/acrylic plates: Machine Nameplates, Laser Engraved Tags, Acrylic Nameplates, Medals (disc), Keychains | lab metals + engraving + BC-4 relief | Owner data, then Code (+ small Blender hardware) |
| 7 | Mugs: 15 oz, insulated, two-tone, magic | extends the existing pipeline | Blender (2 models) + Code |
| 8 | Signs hardware: Roll-up/tabletop standees, QR stand, banner grommets, roll labels | needs small hardware models | Blender + Code |
| 9 | Pens (archetypes) | 49 records, photo views already work in 2D | Blender + Code |
| 10 | T-shirts, Caps | needs new rights-clean garments | Blender + Code |
| 11 | Custom Trophies | new product type, owner data | Owner + Blender + Code |

---

## 10. Claude Desktop (Blender) vs Claude Code tasks

### 10.1 Claude Desktop + Blender — only genuinely missing sources

| Task | Notes |
|---|---|
| 15 oz mug blank | follow the 11 oz pattern (`build-standard-11oz-mug.py`, manifest, Reference V1); needs supplier template |
| Insulated travel mug (steel body, lid) | new model; print band UV |
| Pen archetypes (click, twist, cap, roller; 3–5 models) | print band UV per archetype; brand pens need rights review |
| T-shirt (front/back print panels, colour material) | rights-clean; replaces any use of `shirt_baked.glb` |
| Cap (front panel area) | rights-clean |
| Roll-up standee hardware (base, pole, rail; widths parametric) and tabletop stand | |
| Acrylic QR stand (L-stand/block) | or parametric in code |
| Keychain hardware: split ring + chain; LED body | small shared assets |
| Banner grommet, nameplate standoff | small shared assets |
| Trophy models (a few base types) with plate area; medal ribbon and loop | after owner defines products |
| Optional: kraft, pearl, glitter stock tiles | lab texture style |

Not for Blender: business cards, 11 oz mug, flat sheets, labels, stickers, plates, tags, medal
discs, envelopes, brochures, notebooks (parametric in code), boxes (packaging lab already has them).

### 10.2 Claude Code — integration only

- 2D: design area follows size/shape options; outlines/die lines; double-sided back; window, fold,
  panel and page guides; engraving (one-colour) mode; garment/product colour in 2D.
- 3D: outline-capable slab generator; flat sheet, label, plate, tag, medal, keychain presets; hinge
  fold reuse; map new Blender models through `product-3d.ts` + lazy loaders; materials from the lab
  presets; apparel and pen mapping.
- Integration of the Packaging spike after rebase (separate approval).
- Tests and regression (§11). No catalogue, SKU, price or URL changes.

---

## 11. Testing and regression requirements

- **Protect what exists:** pixel regression of every current 3D product against the commit before
  each change (22 card configurations × face/3-4/edge, both mugs + custom black, bottle 500 ml/1 L,
  umbrella — the 76 comparisons used for BC-4), plus `studio-card*`, `studio-mugpreview`,
  `studio-bottlepreview`, `studio-umbrellapreview` specs.
- **Per new product:** unit tests for pure geometry/mapping (no WebGL); component tests with the
  stand-in renderer; Playwright in the production build measuring canvas pixels (artwork on the
  right face, registration within a set tolerance, size/shape follow the option), fallbacks (no
  WebGL, chunk 404, context loss), widths 360–1440, axe, reduced motion, bundle budget per chunk.
- **2D:** for every option that changes geometry, the design area, proof size and Print check
  follow it; the customer journey (design → proof → approve → cart) and the phone check rerun for
  all records of the product (the audit's journey runner can be reused as a spec).
- **Assets:** each new GLB with a manifest (dimensions, print mapping, Reference V1 label, source
  `.blend` and build script), validated by unit tests like `mug-model.test.ts`; rights recorded.
- **No regressions** in catalogue data: SKU/price checks as in `card-model.test.ts`.

---

## 12. Limitations and manual verification

- No `.blend` file was opened; their contents are taken from manifests, build scripts, lab READMEs
  and QA reports. GLB headers were read only for the two recovered shirt models.
- The packaging lab's assets were not loaded in three.js in this audit; the lab says its own
  three.js runtime was not exercised (the spike exercised the mailer web variant).
- The spike branch's tests were not run (read-only rule; running them needs its worktree).
- Supplier data is missing for: mug 15 oz and insulated templates, banner/standee/QR print sizes per
  option, notebook covers, leaf die lines, transparent white-ink rules, embroidery, trophies, medals,
  nameplates and tags.
- Rights: catalogue product photos are treated as the business's own; `shirt_baked.glb` is
  unconfirmed; `polo-shirt.glb` needs attribution; 475 Studio photo sides are unconfirmed (mostly
  outside the 22).
- 3D for flat products is a presentation aid; the 2D print area stays the source of truth.

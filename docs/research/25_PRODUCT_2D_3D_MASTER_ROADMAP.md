# 25 products: 2D + 3D master roadmap

Status: **PLAN ONLY, awaiting owner approval.** Nothing is implemented. No source, asset, Blender
file, catalogue, status, price, SKU or URL was changed. The only file added is this roadmap.

Prepared 14 Dec 2026 on `feat/business-cards-bc4-finish-3d` at `7fe5137` (BC-4).

Built from:
- `PRODUCT_CATALOGUE_COMPLETION_AUDIT.md` (catalogue audit): verified customer journey and phone check
  on all 158 launch records; per-record gaps.
- `PRODUCT_2D_3D_EXISTING_ASSET_AUDIT.md` (asset audit): 2D/3D inventory of 22 products, labs, spike.
- Read for packaging (read-only): `aaraprint-3d-lab\packaging-boxes\PACKAGING_BROWSER_INTEGRATION_PLAN.md`
  (owner decisions of 7 Dec 2026: **dieline print sheets, option A**; **four sheets for two-part
  boxes**) and `box-presets.json`.

Correction to the asset audit: the packaging integration plan **did** load all 18 lab GLBs in the
app's own three.js 0.187 (0 warnings, fold within 0.18 mm, sizes exact), and found KTX2 **not**
needed for the Studio preview because the customer's design replaces the baked artwork at runtime.

---

## 1. Master status matrix

2D/3D: **C** complete, **P** partial, **M** missing, **—** no record. Records = catalogue records today.

| # | Group | Product | Records | 2D | 3D | Class | Blender? | New React? | First phase |
|---:|---|---|---:|---|---|---|---|---|---|
| 1 | Stationery | Business Cards | 26 | P (16/26) | P (15/26) | D | No (lab assets exist) | Yes (outlines, materials) | 1, 3 |
| 2 | Stationery | Flyers and Brochures | 14 | P (5/14) | M | D | No | Yes | 1, 3, 4 |
| 3 | Stationery | Letterheads | 4 | C | M | B | No | Yes (preset) | 3 |
| 4 | Stationery | Envelopes | 2 | P | M | D | No | Yes | 1, 4 |
| 5 | Stationery | Bill Books | 1 | C | M | B | No | Yes (pad) | 3 |
| 6 | Labels | Product Stickers | 1 | C | M | B | No | Yes (preset) | 3 |
| 7 | Labels | Roll Labels | 2 | P | M | D | No | Yes (roll) | 1, 7 |
| 8 | Labels | Industrial Safety Labels | 1 | C | M | B | No | Yes (preset) | 3 |
| 9 | Signs | Vinyl Banners | 1 | P | M | D | Small (grommet) | Yes | 1, 7 |
| 10 | Signs | Roll-up Standees | 4 | P | M | D | Yes (hardware) | Yes | 1, 7 |
| 11 | Signs | Acrylic QR Stands | 1 | P | M | D | Yes (stand) or code | Yes | 1, 7 |
| 12 | Signs | Acrylic Nameplates | 0 | — | — | E | Small (standoffs) | Yes | 0, 8 |
| 13 | Industrial | Machine Nameplates | 0 | — | — | E | No | Yes (engraving) | 0, 8 |
| 14 | Industrial | Laser Engraved Tags | 0 | — | — | E | No | Yes (engraving) | 0, 8 |
| 15 | Awards | Custom Trophies | 0 | — | — | E | Yes (trophies) | Yes | 0, 8 |
| 16 | Awards | Medals | 0 | — | — | E | Small (ribbon, loop) | Yes | 0, 8 |
| 17 | Merchandise | Keychains | 4 | P (1/4) | M | D | Small (ring, LED body) | Yes | 1, 3 |
| 18 | Merchandise | Mugs | 8 | P (6/8) | P (3/8) | D | Yes (15 oz, insulated) | Yes (mapping) | 6 |
| 19 | Merchandise | Notebooks | 3 | P (1/3) | M | D | No | Yes (book) | 1, 4 |
| 20 | Merchandise | Pens | 49 | C | M | B | Yes (archetypes) | Yes (mapping) | 6 |
| 21 | Merchandise | T-shirts | 13 | P | M | D | Yes (garment) | Yes | 9 |
| 22 | Merchandise | Caps | 11 | P | M | D | Yes (cap) | Yes | 9 |
| 23 | Packaging | Paper Bags | 5 | P (1/5) | M | D | Yes (new bag type) | Yes | 1, 5 |
| 24 | Packaging | Gift Boxes | 2 | P (0/2) | M (lab GLBs exist) | D | Lab: per-size GLBs only | Yes (spike rebase) | 1, 5 |
| 25 | Packaging | Custom Cartons | 6 | P (0/6) | M (3 lab types fit) | D | Lab: per-size GLBs + 3 new types | Yes | 1, 5 |

Totals: A 0 · B 5 · C 0 · D 15 · E 5. 2D "C" excludes print-ready production files, which no
product has yet (site-wide, §7 Phase 10).

---

## 2. 2D: existing vs missing

### 2.1 Existing for every product that has a record (verified 158/158, phone 158/158)

Catalogue record, Studio profile (print px, DPI, bleed, safe, trim), front/back or front only,
text/shapes/images/upload/templates/QR/tables, undo/autosave/versions (this browser), 2D Preview,
Print check, proof PNG + one-page PDF at print size, Review and approval, add to cart, phone layout.
On-product photo frames: mugs (5), pens (48). BC-3 foil/Spot UV marking: cards (foil, spot-uv,
premium-matte).

### 2.2 Missing 2D capabilities (shared, build once)

| Capability | Needed by |
|---|---|
| **G1. Options drive the design area** (size/shape/width → print size, trim) | cards (circle, oval, 6 mm corner), flyer-bulk, roll labels, banners, standees, QR stand, paper bags, pull-out and box sizes |
| **G2. Outline trims** (circle, oval, lab outlines, supplier/customer die paths) | cards (circle, oval, leaf, custom), keychains, stickers, roll labels, tags, medals |
| **G3. More than two surfaces, each with its own size** | booklet pages, envelope flap, box dieline sheets (2 or 4), notebook cover + block, trophy plates |
| **G4. Guides: folds, panels, windows, dielines, holes** | brochures, envelopes, boxes, bags, tags (hole), nameplates (screw holes) |
| **G5. Sides follow the order** (double-sided gets a back; single-sided/magnetic gets none) | 3 flyers, magnetic card, acrylic keychain (both sides) |
| **G6. Product/substrate colour visible** (stock, garment, body) | kraft/eco/pearl cards, kraft bags, two-tone/insulated mugs, T-shirts, caps |
| **G7. Special print modes**: white ink (clear stock), one-colour engraving, embroidery limits | transparent card, acrylic nameplates/QR stand, machine nameplates, laser tags, medals, embroidered caps |
| **G8. Print-ready production file** (server-side, vectors/fonts/profile/plates) | all 25 (site-wide Phase 10) |

---

## 3. 3D: existing vs missing assets

### 3.1 Existing (reuse, never recreate)

| Asset | Where | Integrated? |
|---|---|---|
| Card generator + data (BC-1/2/4) | `src/features/studio/preview-3d/card-*`, `assets/3d/business-cards/card-model.json` | **Yes**, 15 card records |
| 11 oz mug (`.blend`, `.glb`, build script, manifest) | `assets/3d/mugs/standard-11oz/` | **Yes**, 3 mug records |
| Bottles 500 ml / 1 L, umbrella single-fold (`.blend`, `.glb`, scripts, manifests, `print-mapping.json`) | `assets/3d/drinkware/`, `assets/3d/umbrellas/` | Yes (not in the 25); **pattern** for wrap and panel mapping |
| Card lab: `.blend`, 17 template GLBs (flat sizes, die circle/oval/tag/arch/ticket/CR80, leaf r6, folds), 16 reference GLBs (PVC clear/frosted, metal steel/black, wood, letterpress, foils), 47 presets, 3 engraving presets, stock textures, WEB-HANDOFF v1.1 | `aaraprint-3d-lab/business-cards/card-parametric/` | Data used by BC-1/2/4; templates/references not shipped |
| Packaging lab: `.blend`, 18 GLBs (carton RTE/STE, mailer, sleeve, rigid, magnetic, window), 3 analytic web GLBs, 72 dieline SVGs, panel maps, `carton-fold.mjs`/`box-fold.mjs`, QA + integration plan | `aaraprint-3d-lab/packaging-boxes/` | Not in the app; probed in its three.js |
| Packaging spike: mailer S/M/L GLBs + `box-3d-preview`, `box-fold.ts`, `box-model(s)`, `box-sheet-art.ts` | worktree `aaraprint-packaging-spike`, branch `feat/packaging-mailer-3d-spike` (from BC-1) | Dev flag only, unmerged |
| `polo-shirt.glb` (CC BY 4.0, attribution) | `recovered-additional/models/` | No (polo, not in the 25) |
| `shirt_baked.glb` (rights **unconfirmed**) | `recovered/`, `live-audit-assets/3d/` | No — do not use until rights are confirmed |

### 3.2 Missing 3D sources

| Missing | Products | Who |
|---|---|---|
| Outline-capable slab (generator change) | cards, labels, stickers, keychains, plates, tags, medal discs, QR panel | Code |
| Book/pad and booklet (parametric) | bill books, notebooks, booklet | Code |
| Shared hinge fold in main | brochures, envelopes, notebook covers, boxes | Code (from spike) |
| 15 oz mug blank; insulated travel mug | mugs | Blender |
| Pen archetypes (3–5) | pens | Blender |
| T-shirt; cap | apparel | Blender |
| Roll-up base/pole/rail (3 widths), tabletop stand, acrylic QR L-stand | standees, QR stands | Blender (QR stand optionally code) |
| Grommet, standoff, split ring/chain, LED keychain body, medal ribbon + loop | banners, nameplates, keychains, medals | Blender (small shared assets) |
| Trophy models with plate areas | trophies | Blender |
| Per-catalogue-size box GLBs (sleeve, rigid, magnetic, RTE/STE) | gift boxes, cartons | Packaging lab (Blender, offline; approval A5 in its plan) |
| New lab types: 1-2-3 lock bottom, crash-lock bottom, popcorn tray, paper bag (gusset, handles) | cartons, paper bags | Packaging lab (Blender) |

---

## 4. Reusable Blender / GLB inventory (by future use)

| Future need | Reuse | Gap |
|---|---|---|
| Card shapes (circle, oval, leaf) | lab outlines `circle_63.5`, `oval_88.9x50.8`, `card_flat_88.9x50.8_r6_leaf` (stand-in), die templates | real leaf outlines (supplier) |
| Transparent cards, acrylic nameplates/QR panels | lab `pvc_clear_500`, `pvc_frosted_500`, references `card_pvc-clear-gloss`, `card_pvc-frosted` | white-ink layer rule |
| Machine nameplates, laser tags, metal medals | lab `metal_steel_600`, `metal_black_600`, `metal_gold_600`, engraves `laser_metal_reveal`/`laser_metal_dark`/`laser_wood`, `card_metal-black-etch-cut`, `card_wood-walnut-engrave`, outline `tag_50.8x88.9` (hole, chamfer) | supplier thicknesses, sizes |
| Folded brochures/cards | lab fold templates (side, top), WEB-HANDOFF §7 analytic fold; packaging fold modules | — |
| Mugs | 11 oz `.blend` + build script (template for 15 oz and two-tone material zones) | 15 oz, insulated models |
| Pens | cylindrical wrap pattern (mug/bottle `print-mapping.json`) | pen models |
| Gift boxes, cartons | lab sleeve/rigid/magnetic/RTE/STE, dielines, panel maps, folds; spike app code | per-size GLBs; 3 new types |
| Paper bags | packaging lab generator + fold (new type) | bag type |
| Apparel | none usable | garments |
| Trophies | none | models |

---

## 5. Reusable React inventory

| Layer | Components (path under `src/features/studio/`) |
|---|---|
| 2D Studio | profiles `profile/*`; workflow registry `src/features/product-workflow/*`; workspace + product photo `workspace/`, `product-view/`; canvas/tools/inspector/templates/uploads; finishes `finishes/*` (plate/ink views); preflight + proof `preflight/proof-*.ts`; approval, persistence, cart |
| 3D shell | `preview-3d/scene-kit.tsx` (`Preview3DShell`, `ArtworkTexture` with finish views, `CameraRig`, `StudioLighting`, `ContactShadow`), `renderer-3d.ts` (lazy chunks + test stand-ins), `preview-3d.tsx` (slot, boundary, fallback reasons), `product-3d.ts` (`preview3DFor`), `support.ts`, `use-artwork-canvases.ts` |
| Flat slab | `card-geometry.ts`, `card-model.ts` (stocks, finishes, thickness, data validation), `card-surface.ts`, `card-edge.ts` |
| Finishes/relief | `card-finish-bake.ts` (mask, wet look, relief normals), `card-finish-3d.ts`, foil layer in `card-3d-preview.tsx` |
| GLB wrap/panel mapping | `mug-model.ts`, `bottle-model.ts`, `umbrella-model.ts` + each asset's `manifest.json`/`print-mapping.json` |
| Boxes/fold (spike, after rebase) | `box-fold.ts`, `box-model.ts`, `box-models.ts`, `box-model-assets.ts`, `box-sheet-art.ts`, `box-3d-preview.tsx` |

---

## 6. Product-family architecture

Every product belongs to one 3D family. Each family is **one** module set, reused by every product in it.

| Family | Products | 3D basis | 2D basis |
|---|---|---|---|
| F1 Flat slab | Business Cards, Letterheads, flat Flyers, Product Stickers, Industrial Labels, single Roll Label, Keychain bodies, Acrylic/Machine Nameplates, Laser Tags, Medal discs, QR panel | card generator extended with outlines and lab materials | profile trim → outline (G2) |
| F2 Folded sheet | Brochures (bi/tri/Z), Envelopes, folded cards (later) | slab + shared hinge fold | fold/panel/window guides (G4) |
| F3 Bound/stacked | Bill Books, Notebooks, Booklet, letterhead pads | parametric pad/book (cover wrap + block) | multi-surface (G3) |
| F4 Large format | Vinyl Banners, standee graphic | thin flexible sheet + hardware GLBs | size-driven area (G1) |
| F5 Display hardware | Roll-up/tabletop Standees, Acrylic QR Stands, nameplate standoffs | GLB hardware + F1/F4 graphic | G1 |
| F6 Wrap GLB | Mugs, Pens | GLB + `print-mapping.json` (existing pattern) | photo frames (existing) + G6 |
| F7 Apparel | T-shirts, Caps | garment GLB, print panels, colour material | G6, G7 (embroidery) |
| F8 Packaging | Gift Boxes, Custom Cartons, Paper Bags | lab GLB per size + analytic fold (spike) | dieline sheets (G3, G4), decided option A |
| F9 Awards | Trophies (GLB + plate), Medals (F1 disc + ribbon GLB) | as listed | plate/disc surfaces (G2, G3, G7) |

### 6.1 How 2D and 3D stay synchronised (one rule set)

1. **One geometry resolver.** A pure function `productGeometry(profile, configuration)` returns print
   size, outline, surfaces, folds/panels, thickness and material ids. The 2D canvas, the proof, Print
   check and the 3D model all read it; nothing computes size twice. (BC-1's `cardShape` +
   `cardAppearance` is the existing example.)
2. **One artwork source.** 3D textures are drawn from the design by the Studio's own `Artwork`
   (`ArtworkTexture`), as cards, mugs, bottles and the umbrella do; special layers (foil, white ink,
   engraving, spot UV) are BC-3-style **plate views** of the same design (as BC-4 does).
3. **No 3D-only saved data.** 3D never stores fields; it reads the design and the configuration.
4. **Registration tests.** Every family tests that a marked element lands on the model within a
   tolerance (as `studio-cardfinish3d.spec.ts` does).
5. **3D falls back to 2D** (never an incomplete 3D) with a specific message, as F7 for cards.

---

## 7. Development phases and dependencies

```
Phase 0 (owner/supplier) ─┬─> Phase 1 (2D foundations) ─┬─> Phase 3 (flat 3D) ─> Phase 4 (folded/bound)
                          │                             ├─> Phase 5 (packaging, after spike rebase)
                          │                             ├─> Phase 7 (signs) ─────────────┐
Phase 2 (3D foundations) ─┴─────────────────────────────┼─> Phase 6 (mugs, pens) ────────┤
Blender tracks B1–B6 (parallel, Claude Desktop) ────────┴─> Phase 8 (industrial, awards)─┤
                                                             Phase 9 (apparel) ──────────┤
                                                             Phase 10 (production, site-wide)
```

| Phase | Scope | Depends on | Delivers |
|---|---|---|---|
| **0** Decisions and data | Owner decisions D1–D5 of the catalogue audit (status rule, ordering, pay-on-delivery copy, 5 new products); supplier data (§11); records for the 5 new products (owner-provided specs, prices, SKUs) | — | inputs only |
| **1** 2D foundations | G1 geometry resolver; G2 outline trims; G3 multi-surface with own sizes; G4 guides; G5 sides follow order; G6 colour visible; proof/Print check follow all of them | 0 (sizes) | fixes 2D gaps in 15 products |
| **2** 3D foundations | outline-capable slab (from card generator, BC-1/2/4 pixel-identical); material library from lab presets (PVC, metal, wood, engraving); generic GLB + `print-mapping.json` loader (from mug/bottle/umbrella); shared hinge fold (from spike) | — (parallel to 1) | modules for every family |
| **3** Flat products | Letterheads, Stickers, Industrial Labels, flat Flyers, card circle/oval + materials (transparent, magnetic, kraft, eco, pearl, diamond), Keychain bodies | 1, 2 | F1 complete |
| **4** Folded/bound | Brochures, Envelopes, Booklet, Bill Books, Notebooks | 1 (G3, G4), 2 (fold) | F2, F3 |
| **5** Packaging | rebase spike onto main; Gift Boxes (rigid/magnetic, sleeve), Cartons (tuck-top, soap, chocolate = RTE/STE); then lock-bottom, auto-lock, popcorn, Paper Bags when lab types exist | 1 (dieline sheets), 2, B5 | F8 |
| **6** Wrap GLB | Mugs (15 oz, insulated, two-tone zones, magic states); Pens (archetypes) | 2 (loader), B1, B2 | F6 |
| **7** Signs | Banners (+grommets), Standees, QR Stands, Roll Labels (roll) | 1 (G1), 2, B3 | F4, F5 |
| **8** Industrial and awards | Acrylic/Machine Nameplates, Laser Tags, Medals, Trophies | 0 (records), 1 (G7), 2, B4, B6 | F1 variants, F9 |
| **9** Apparel | T-shirts, Caps | 1 (G6, G7), 2, B6 | F7 |
| **10** Production (site-wide) | server print-ready files (vectors, fonts, colour profile, plates), checkout, accounts, artwork handoff | all product phases for their own files | production readiness |

Business Cards and Mugs are extended in Phases 3 and 6 without rebuilding BC-1/2/3/4 or the 11 oz mug.

---

## 8. Claude Desktop (Blender) tasks

Rules: create only what §3.2 lists; follow the existing asset contract (folder per model with
`.blend`, build script, `.glb`, `manifest.json` with Reference V1 label, dimensions, print mapping,
rights); never touch existing `.blend` files of cards, the 11 oz mug, bottles or the umbrella;
packaging work stays in the packaging lab.

| Track | Task | Inputs needed | Output |
|---|---|---|---|
| B1 Mugs | 15 oz blank; insulated travel mug (steel, lid); two-tone material zones on a **copy** recipe of the 11 oz build (no change to the shipped 11 oz) | supplier templates | 2 GLBs + manifests + print mapping |
| B2 Pens | 3–5 archetypes (click ballpoint, twist, cap type, roller, metal) with print-band UVs | pen dimensions, imprint areas | GLBs + mapping per archetype |
| B3 Signs hardware | roll-up base/pole/rail (80/100/120 cm parametric), tabletop stand, acrylic QR L-stand, banner grommet | supplier drawings | GLBs |
| B4 Small hardware | nameplate standoff, split ring + chain, LED keychain body, medal ribbon + loop | samples/photos | GLBs (shared library) |
| B5 Packaging lab | per-catalogue-size GLBs for sleeve (pull-out 2 sizes), rigid and magnetic (gift box), RTE/STE cartons; new types: 1-2-3 lock bottom, crash-lock bottom, popcorn tray, paper bag | box sizes (inside/outside rule), board calipers, dielines | GLBs, fold.json, dieline SVGs, panel maps (lab format) |
| B6 Apparel and awards | rights-clean T-shirt (front/back panels, colour material); cap (front panel); trophy base types with plate areas | garment/cap measurements; trophy catalogue | GLBs + print mapping |

Not for Blender: cards, letterheads, flyers, stickers, labels, plates, tags, medal discs, envelopes,
brochures, notebooks, bill books (all parametric in code).

---

## 9. Claude Code tasks

| Phase | Tasks |
|---|---|
| 1 | `productGeometry` resolver; outline trims in profile/canvas/clip/proof; surfaces with own sizes + schema migration; guide overlays; sides rule; colour preview in 2D; Print check/proof updates; tests |
| 2 | slab generator with outlines (card output pixel-identical); lab material library; generic GLB/print-mapping loader; hinge fold module (from spike, with its tests) |
| 3 | presets and 3D for flat products; card material looks; `preview3DFor` entries; footer/description wording |
| 4 | folded and bound products |
| 5 | spike rebase onto `7fe5137`+, dieline-sheet profiles per SKU, four-sheet boxes, box registry per size |
| 6–9 | mapping of new Blender assets via the generic loader; colour/material options; engraving/white-ink/embroidery plates |
| 10 | (separate programme) print-ready files, checkout, accounts |

Each step: no catalogue, price, SKU or URL change; availability changes only through `launch.ts`
after the product's readiness criteria (§12) pass.

---

## 10. Testing and regression

| Level | Requirement |
|---|---|
| Baseline protection | before every phase, pixel regression of all existing 3D (22 card configurations × 3 views, mugs, bottles, umbrella — 76 comparisons) against the previous commit; BC-1/2/3/4 and mug specs unchanged and green |
| Unit | pure geometry/resolver/mapping modules (no WebGL), data validation of every new manifest, SKU/price unchanged checks |
| Component | stand-in renderers (as `preview-3d.test.tsx`) |
| Browser (production build) | per product: artwork on the right face, registration tolerance, option changes geometry in 2D and 3D, folds/sheets, fallbacks (no WebGL, chunk 404, context loss, asset failure), widths 360–1440, axe, reduced motion, chunk budgets |
| Journey | design → upload → preview → proof → approve → cart, for every record (the audit's runner as a spec), desktop and phone |
| Proof | proof size equals the resolved geometry for every option |

---

## 11. Supplier information required

| Product | Needed |
|---|---|
| Business Cards | leaf/custom die lines; magnet backing; kraft/pearl/diamond stocks; white-ink rule for transparent; circle/oval sizes per option |
| Flyers and Brochures | panel widths per fold type; booklet page size, binding, creep |
| Envelopes | window size and position; flap shape |
| Bill Books | numbering, copies per set, binding |
| Labels (stickers, roll, industrial) | label sizes per shape; core diameter, labels per roll; materials |
| Vinyl Banners, Standees, QR Stands | print size per size/width option (visible area, hems, pockets); hardware drawings |
| Acrylic/Machine Nameplates, Laser Tags | sizes, thicknesses, materials, hole positions, engraving colours and minimum line widths |
| Trophies, Medals | product range, plate/disc sizes, ribbon colours |
| Keychains | shapes, sizes, print sides, ring hardware |
| Mugs | 15 oz and insulated print templates; two-tone colour zones; magic mug states |
| Notebooks | cover sizes (A4/A5/personalised), binding, spine |
| Pens | imprint areas per pen, colours |
| T-shirts, Caps | print areas per size, embroidery limits |
| Paper Bags | bag dimensions (W×H×gusset), handles, print faces |
| Gift Boxes, Custom Cartons | inside vs outside dimension rule, board calipers, dielines per size and style |

---

## 12. Production-readiness criteria (per product)

A product may be **Available** only when all hold:

1. Every orderable option resolves to supplier-confirmed geometry, used by 2D, proof and 3D alike.
2. 2D editor: correct surfaces, outlines, guides, bleed/safe, special print modes; journey passes
   for every record on desktop and phone.
3. 3D preview: artwork on the right surfaces within tolerance; material/colour/thickness/shape/finish
   shown and labelled approximate until supplier-confirmed; fallback to 2D with a message.
4. Proof matches the resolved geometry; print-ready production file available (Phase 10).
5. Tests: unit, component, browser, journey, regression of existing 3D all green.
6. Owner visual approval of the 3D look.

---

## 13. Per-product plan

Columns: **Works** · **Reuse** · **Improve** · **Create** · **Blender** · **React** · **2D↔3D sync**.

| # | Product | Works | Reuse | Improve | Create | Blender | React | Sync |
|---:|---|---|---|---|---|---|---|---|
| 1 | Business Cards | 26 records end to end; 3D on 15 (stocks, cores, foil, Spot UV) | BC-1/2/3/4, lab outlines/PVC/references | circle/oval size, magnetic front only, 6 mm 2D corner | outline slab; transparent (white plate), kraft/eco/pearl/diamond looks; leaf/custom die input | No | Yes | `cardShape`/`cardAppearance` → resolver; plate views for white ink |
| 2 | Flyers and Brochures | 14 records; 5 complete | slab, hinge fold, lab fold templates | double-sided back; flyer-bulk size | fold/panel guides; booklet pages; folded 3D | No | Yes | resolver gives panels; same panels fold in 3D |
| 3 | Letterheads | complete 2D | slab, paper stocks | — | sheet preset (+ pad stack) | No | Yes | resolver size → slab |
| 4 | Envelopes | 2 records end to end | slab, hinge fold | — | window guide/cut-out, flap fold | No | Yes | window from resolver in 2D and 3D |
| 5 | Bill Books | complete 2D | slab | numbering (supplier) | pad/book | No | Yes | cover surface → pad cover |
| 6 | Product Stickers | complete 2D | slab, lab finishes | back side (confirm) | sticker preset; outlines later | No | Yes | outline shared |
| 7 | Roll Labels | 2 records end to end | slab | shape → trim | roll model (parametric) | No | Yes | one label from resolver, repeated on roll |
| 8 | Industrial Safety Labels | complete 2D | slab, finishes | — | label preset | No | Yes | as 6 |
| 9 | Vinyl Banners | 1 record end to end | sheet | size → area | banner sheet, hems | grommet | Yes | size from resolver |
| 10 | Roll-up Standees | 4 records end to end | sheet | width/size → area | standee assembly | Yes | Yes | graphic area = resolver |
| 11 | Acrylic QR Stands | 1 record end to end | lab PVC, QR tool | size → area | stand model | Yes (or code) | Yes | panel from resolver |
| 12 | Acrylic Nameplates | none | lab PVC, slab | — | record (owner), plate + standoffs, white ink | small | Yes | plate outline/holes from resolver |
| 13 | Machine Nameplates | none | lab metals, engraving, BC-4 relief | — | record, engraving mode, holes | No | Yes | engraving plate view → relief |
| 14 | Laser Engraved Tags | none | lab tag outline, metals/wood, engraving | — | record, engraving mode | No | Yes | as 13 |
| 15 | Custom Trophies | none | scene kit, GLB loader | — | record, trophy models, plate mapping | Yes | Yes | plate surface → model plate |
| 16 | Medals | none | slab (disc), metals, relief | — | record, ribbon/loop | small | Yes | disc outline shared |
| 17 | Keychains | 4 records end to end; 1 complete | slab, lab outlines, PVC | oval outline, both sides, materials data | custom cut path; ring/LED hardware | small | Yes | outline shared |
| 18 | Mugs | 8 records end to end; 3D on 3 (11 oz) | 11 oz pipeline, photo frames | two-tone/insulated colour in 2D | 15 oz, insulated models; two-tone zones; magic states | Yes | Yes (mapping) | existing wrap mapping per manifest |
| 19 | Notebooks | 3 records end to end; 1 complete | slab, hinge fold | cover sizes (data) | book model | No | Yes | cover wrap surface → book |
| 20 | Pens | 49 records end to end, 48 on photos | wrap pattern | — | archetype models + mapping | Yes | Yes (mapping) | imprint area from profile → band UV |
| 21 | T-shirts | 13 records end to end (flat) | apparel options, catalogue colours | colour visible in 2D | garment model, panels | Yes | Yes | front/back print panels = surfaces |
| 22 | Caps | 11 records end to end (flat) | as 21 | colour, embroidery limits | cap model | Yes | Yes | front panel = surface |
| 23 | Paper Bags | 5 records end to end; 1 complete | packaging fold + generator | size → area, kraft colour | bag lab type; dieline sheets | Yes (lab) | Yes | dieline sheet = 2D surface = 3D UV |
| 24 | Gift Boxes | 2 records end to end (flat) | lab rigid/magnetic/sleeve, spike code | size → dieline | per-size GLBs, four sheets | lab only | Yes (rebase) | dieline sheets (option A) |
| 25 | Custom Cartons | 6 records end to end (flat) | lab RTE/STE (tuck-top, soap, chocolate), spike | sizes → dieline | per-size GLBs; lock-bottom, crash-lock, popcorn types | lab | Yes | dieline sheets (option A) |

---

## 14. Owner decisions for this roadmap

| # | Decision |
|---|---|
| R1 | Approve the family architecture (§6) and the single geometry resolver |
| R2 | Phase order (§7); whether Packaging (Phase 5) runs before signs/mugs |
| R3 | Rebase of the Packaging spike onto main when Phase 5 starts (spike stays isolated until then) |
| R4 | Blender tracks to start, and which supplier data comes first (§11) |
| R5 | Records, prices and SKUs for the 5 new products (owner-provided; nothing invented) |
| R6 | Apparel model source: new rights-clean models (recommended) vs licensing |

Nothing starts until the owner approves.

# Business cards BC-2: thickness and edges (audit and plan only)

Status: **implemented (BC-2), awaiting the owner's visual review.** The owner approved Extra Thick White Core and Black Core only. Painted Colour Edge stays on 2D. Premium Matte and Premium Plus are unchanged (waiting for the supplier). See §0 for what was built and where it differs from this plan. The audit below is kept as written.

Labels used throughout:
- **VERIFIED:** read from the repository, the catalogue JSON or the card lab.
- **CATALOGUE CLAIM:** stated in product copy. It is real catalogue data, but marketing text, not a supplier specification.
- **ESTIMATE:** a value I derived. It needs supplier confirmation.
- **PROPOSED:** new work for BC-2.

---

## 0. As built (BC-2)

| Item | Built |
|---|---|
| Products | **Extra Thick Business Cards**, White Core and Black Core (Duplex), every quantity. The catalogue, SKUs and prices are unchanged. |
| Thickness | **0.813 mm (32pt, two 350gsm layers): PROVISIONAL**, pending supplier confirmation. The footer says "about 0.81 mm thick (provisional)". |
| Black core | 20% of the thickness (≈ 0.16 mm), linear RGB 0.02/0.02/0.022: an **ESTIMATE**, pending the supplier. |
| Bond line | 0.15 between the two Extra Thick layers (the lab's own triplex value, an estimate). There is **no glue line on Premium Plus** (the owner is waiting on the supplier). |
| Edge strip | `card-edge.ts`: an 8 × 256 strip on the edge's uv2, a port of the lab's `bake_edge`. It is checked pixel for pixel against two lab GLBs. BC-1 cards get the same edge colour as before, plus the lamination film band. |
| Painted Colour Edge | Stays on 2D: "The 3D preview isn’t available for painted colour edges, so you’re seeing the 2D preview. Your choices are unchanged." No colour is offered or guessed. |
| Edge view | A button on every 3D card, turned 72° to the side edge (right edge from the front, left from the back). It frames a **6 mm window** around the edge: Extra Thick's edge is ≈ 58 px wide at 1440 px and ≈ 28 px at 360 px. Reset, Home, the side switch and 3/4 view all leave it; Edge view again re-frames the edge. |

**Differs from §6.4:**
- §6.4 proposed no shared-code change, with Edge view at the existing zoom limit. That gave ≈ 12 px at 1440 and 3–4 px at 360, too small to read the core on a phone.
- Built instead: an **opt-in `refit` prop on `CameraRig`** in `scene-kit.tsx`. It was needed because the 3D scene commits after the page around it, so the card can't ask for a refit afterwards.
- Mug, bottle and umbrella don't pass `refit`, so their code path is unchanged. Their unit, component and browser tests pass.

---

## 1. Starting point (VERIFIED)

| Item | State |
|---|---|
| Branch | `feat/business-cards-3d-bc1`, clean, at `bdc7689` |
| `main` / `origin/main` | `bdc7689` (BC-1 is deployed to GitHub Pages) |
| Latest commits | `bdc7689` BC-1 cards 3D · `aa60f5b` homepage Phase 5 · `aa60731` umbrella 3D · `9bc3afd` umbrella reference · `0b709d6` bottle 3D |
| BC-2 branch | Not created yet. Proposed: `feat/business-cards-3d-bc2` from `bdc7689`. |

---

## 2. Existing behaviour in BC-1 (VERIFIED)

### 2.1 Geometry (`card-geometry.ts`)
- **Shape:** one closed mesh with three material groups, in this order: front, back and edge (the side walls). The card is centred, and its thickness is centred on z = 0.
- **Walls:**
  - each wall is a single quad from the front face to the back face, with no subdivision across the thickness;
  - walls are smooth around rounded corners and hard at square corners;
  - there is no bevel.
- **Edge texture coordinates (`uv2`), already generated and tested:**
  - `u` is the distance along the outline in units of 100 mm, so it never breaks at the seam;
  - `v` is 0 at the front-face side and 1 at the back-face side.

  This matches the lab contract (WEB-HANDOFF §2) and is **ready for an edge texture strip with no geometry change.**
- **Lab parity:** the generated geometry is checked vertex for vertex against 5 lab templates.

### 2.2 Thickness
Thickness = stock caliper + 2 × finish film. All 12 BC-1 cards use one sheet of paper.

| Product (option) | Stock | Finish | Thickness (mm) | Source of caliper |
|---|---|---|---:|---|
| Standard (Matte / Gloss) | coated_350 | matte / gloss lam | 0.43 | lab (assumption) |
| Standard (Uncoated) | uncoated_350 | uncoated | 0.47 | ESTIMATE (300 → 350 scaled) |
| Classic | uncoated_300 | uncoated | 0.40 | lab (assumption) |
| Bulk, QR Code, Rounded Corner | coated_350 | matte lam | 0.43 | lab |
| Matte (300gsm) / (350gsm) | coated_300 / coated_350 | matte lam | 0.38 / 0.43 | ESTIMATE / lab |
| Glossy (both) | coated_350 | gloss / UV gloss | 0.43 | lab |
| Premium Matte | coated_400 | soft-touch | 0.50 | lab (but the catalogue says 440gsm, see §3.3) |
| Velvet Touch | coated_350 | soft-touch | 0.44 | lab |
| Premium Plus (400gsm) / (600gsm) | coated_400 / coated_600 | matte lam | 0.49 / 0.70 | lab / ESTIMATE (350 → 600 scaled) |
| Square (350gsm) / (400gsm) | coated_350 / coated_400 | matte lam | 0.43 / 0.49 | lab |
| Linen | linen_300 | uncoated | 0.42 | lab (but the catalogue says "220lb", see §3.3) |

### 2.3 Edge material
- **Material:** one flat colour per stock (`edgeRgbLinear`, e.g. 0.90/0.90/0.89 for coated), roughness 0.9, not metallic. There is no texture, no plies and no film bands.
- **Visibility:** at the default framing (about 9 px/mm at 1440 px), a 0.43 mm edge is about 4 px wide in the 35° "3/4 view" and essentially invisible face-on.

### 2.4 Products without 3D
- **Extra Thick Business Cards is not in BC-1.** `card3DSupport` returns "not-supported", so it is 2D only, and `card-model.test.ts` lists it under `NOT_BC1`.
- **Cards have no colour or edge controls in the Studio:**
  - the visiting-card family is `NO_COLOUR` (`families.ts`);
  - options are chosen on the product page (`OTHER_PAGE_OPTIONS`) and reach the Studio as configuration and variant.

---

## 3. Catalogue findings (VERIFIED, from `public/api/v1/catalogue/products/*.json`)

### 3.1 Thickness and edge options that exist
| Product | Group: values (price change per pack) | Variants | Relevant copy (CATALOGUE CLAIM) |
|---|---|---|---|
| **Extra Thick Business Cards** (`business-card-extra-thick`, orderable) | **Edge Colour:** White Core (+0) · **Black Core (Duplex)** (+₹30) · **Painted Colour Edge** (+₹45) | 12 / 12 (4 qty × 3 edges) | "Double-layered **32pt** card." "Two layers of **350gsm** stock laminated into one substantial 32pt card." |
| Premium Plus | Card Weight: 400gsm Premium · 600gsm Ultra-Thick (+₹25) | 8 / 8 | "Two layers of premium stock laminated into one ultra-thick sheet, finished edge to edge." |
| Premium Matte | Lamination: Soft-touch · Matte + Spot Gloss | 8 / 8 | "**440gsm** soft-touch matte lamination, both sides." |
| Matte | Matte Weight: 300gsm · 350gsm | 8 / 8 | (none) |
| Square | Paper Stock: 350gsm Matte · 400gsm Matte | 8 / 8 | (none) |

### 3.2 What does not exist
- **Coloured cores:** only **Black Core (Duplex)** on Extra Thick. There is no other core colour on any card.
- **Painted-edge colour list:** **none.** "Painted Colour Edge" is a single value with no colour attached, and the Studio has nowhere to choose one.
- **Other edge options:** none on any other card. Diamond's "Crystal-Edge Foil" is a foil finish (BC-4), not an edge construction.
- **Data fields:** no thickness, caliper or ply field exists in product or Studio profile data. Thickness lives only in copy and in `assets/3d/business-cards/card-model.json`.

### 3.3 Copy that disagrees with BC-1 data (for supplier confirmation)
- **Premium Matte:** the copy says 440gsm; BC-1 uses the 400gsm stock (0.44 mm + films = 0.50 mm). A 440gsm sheet would be about 0.48 mm + films ≈ 0.54 mm (ESTIMATE).
- **Premium Plus 600gsm:**
  - BC-1 treats it as one 0.65 mm sheet (ESTIMATE), giving 0.70 mm with films;
  - the copy says it is two laminated layers;
  - if the 600gsm is 2 × 300gsm coated, it is about 2 × 0.33 + adhesive ≈ 0.70 mm + films ≈ 0.75 mm (ESTIMATE). Whether the 400gsm option is also two layers is **unknown**.
- **Linen:** the copy says "220lb". That isn't a standard cover weight; BC-1 uses the lab's 300gsm linen at 0.42 mm.
- **Extra Thick:** 32pt = 0.032 in = **0.813 mm**. This is consistent with the lab's assumed `duplex_700` stock (0.80 mm, 2 plies) and with 2 × coated_350 (0.38 mm) + about 0.05 mm adhesive.

### 3.4 SKU and price
- **No resolution work is needed.** Every Extra Thick quantity × Edge Colour combination has its own variant, SKU and price (e.g. `BUSINESS-CARD-EXTRA-THICK-QTY-250-EDGE-BLACK`, ₹629).
- **3D stays read-only:** it reads the configuration's option keys exactly as BC-1 does and never changes price, SKU or options.
- **Proposed data changes:** none of them change catalogue, price or SKU.

### 3.5 Observed but out of BC-2 scope
- Velvet Touch has 11 of 12 variants.
- Square is described as 65 × 65 mm, but the print area is 66.04 mm.

Both are catalogue matters for the owner.

---

## 4. Card lab reference (VERIFIED; values are lab *assumptions*)

- **Edge-strip method** (WEB-HANDOFF §6, `scripts/07_export_glb.py → bake_edge`):
  - an **8 × 256 px** texture on `uv2`; U repeats and V is clamped. Row 0 is the front-face side.
  - colour varies across the thickness only:
    - top, core and bottom plies, with `core_fraction` setting the core's share of the thickness;
    - a duplex splits at the middle;
    - glue lines are darkened by `ply_line`;
    - lamination film bands (`film_fraction`, `film_roughness`) at both faces;
    - full-cover paint (`paint_rgb`, `paint_amount`, `paint_metallic`, `paint_roughness`).
  - it also produces a metallic-roughness texture (G = roughness, B = metallic).
- **Edge recipes:**

  | Recipe | Values |
  |---|---|
  | `duplex_navy_white` | top navy, bottom white, `ply_line` 0.35 |
  | `triplex_red_core` | white / red / white, `core_fraction` 0.34, `ply_line` 0.15 |
  | `paint_gold` | metallic 1, roughness 0.22 |
  | `paint_coral` | metallic 0, roughness 0.45 |

- **Stocks** (all marked `assumption`): `duplex_700` (0.80 mm, 2 plies), `triplex_1000` (1.20 mm, 3 plies), `cotton_600` (0.90 mm).
- **Reference GLBs with baked edges:** `card_edge-triplex-red-1000.glb` and `card_edge-gilded-cotton-600.glb`. The duplex-navy and coral presets are defined but not exported.
- **Lab note:** "Edges are 0.4–1.2 mm thick, so they are sub-pixel in the default view. They matter in turntable, macro and 'edge colour' option views."

---

## 5. Product-by-product scope (PROPOSED)

| Product | BC-2 change | Depends on |
|---|---|---|
| **Extra Thick: White Core** | **New in 3D.** Two white plies, 0.81 mm total (from the 32pt claim), faint glue line, uncoated finish (the copy mentions no lamination). | Construction confirmation (Q1) |
| **Extra Thick: Black Core (Duplex)** | **New in 3D.** White / black / white edge bands; core share is ESTIMATE until a sample photo arrives. | Q2 (how big the black core is) |
| **Extra Thick: Painted Colour Edge** | **No colour exists to show.** Recommended: follow the BC-1 spot-gloss precedent and stay on 2D with "The 3D preview doesn't show painted edges yet, so you're seeing the 2D preview. Your choices are unchanged." Alternatives in §9. | **Owner decision** + Q3 |
| **Premium Plus 600gsm** | Two plies with a glue line on the edge; thickness from plies (≈ 0.75 mm, ESTIMATE). | Q4 (is it 2 × 300? is 400 also two layers?) |
| **Premium Plus 400gsm** | Unchanged unless Q4 says it is two layers too. | Q4 |
| **Premium Matte** | Thickness correction to 440gsm (≈ 0.54 mm) **only if the supplier confirms**; otherwise unchanged. | Q5 |
| **All other BC-1 cards** | Edge strip from their own stock colour, plus thin lamination-film bands (slightly smoother) on laminated finishes. Thickness unchanged. A faithful but very subtle change. | none (lab values) |
| **Linen** | Unchanged (uncoated, no film); "220lb" left for the supplier. | Q6 |
| Not in BC-2 | Diamond (foil edge → BC-4), magnetic, non-tearable, transparent (special materials → BC-6 or later), circle / oval / leaf / custom shape (BC-5), pearl / kraft / eco / foil / spot UV (their own phases) | (none) |

**No new customer-facing options.** BC-2 only reads the existing Edge Colour, Card Weight and Lamination values.

---

## 6. Proposed technical architecture

### 6.1 Data: `card-model.json` v1.1 (additive)
- **Constructions:** a stock may list its plies instead of one caliper:

  ```jsonc
  "duplex_350x2": { "label": "Two 350gsm plies (32pt)", "plies": ["coated_350", "coated_350"],
                    "adhesiveMm": 0.05, "totalMm": 0.813, "source": "catalogue: 32pt; plies: catalogue copy" }
  ```

  Thickness is `totalMm` when the catalogue states one (Extra Thick), otherwise the sum of the plies plus adhesive, plus 2 × film as today. The parser checks that the stated and summed values agree within 0.05 mm.
- **Edge recipes:** lab field names, linear RGB, each with a `source`:

  ```jsonc
  "edges": {
    "single":        { "plies": "stock" },                 // edge colour from the stock, as BC-1
    "white_duplex":  { "top_rgb": [...], "bottom_rgb": [...], "ply_line": 0.15 },
    "black_core":    { "top_rgb": [...], "core_rgb": [0.02,0.02,0.022], "bottom_rgb": [...],
                       "core_fraction": 0.2, "ply_line": 0.1, "source": "ESTIMATE: sample needed" }
  }
  ```

- **Film bands:** `film_fraction` is computed per card as filmMm / thickness, and film roughness comes from the finish. Nothing new to author.
- **Product rules** (`CARD_3D_PRODUCTS`):
  - add `extra-thick` with option keys `edge-white`, `edge-black` and `edge-painted` (the last one unsupported for now);
  - give `premium-plus`'s `weight-600gsm` a ply construction.

  The existing test that checks "rule keys equal the catalogue's keys exactly" covers the new entries automatically.

### 6.2 Edge strip generator (new, pure TS: `card-edge.ts`)
- **Port:** a line-for-line port of `bake_edge` that returns two small `Uint8Array` images: base colour (sRGB) and roughness/metal.
- **Golden tests:** match the lab's PNGs inside the two reference GLBs (decoded in Node, as the linen script already does).
- **Size and cost:** 8 × 256 RGBA is 8 KB per image, generated in well under 1 ms. No network, no new asset file.

### 6.3 Edge material (in `card-3d-preview.tsx`)
- **Textures:**
  - `AP_Edge.map` = base-colour strip;
  - `roughnessMap` / `metalnessMap` = the second strip;
  - both are a three.js `DataTexture` with `channel = 2` (uv2), U repeated, V clamped, and mipmaps (both sizes are powers of two).
- **Single-ply cards** get a strip too (stock colour plus film bands). That keeps one code path and avoids a separate flat-colour branch.
- **Unchanged:** the `onLoaded` and fallback paths stay as they are; a failure still falls back to 2D.

### 6.4 "Edge view" (card only, no shared-code change)
A second `ExtraView` button, **"Edge view"**, uses the existing `RigApi`: `turnTo(side + 70°)` and `zoom(0.55)`, the current zoom-in limit.

Expected edge widths:

| Width | Card scale | Edge in Edge view |
|---|---:|---:|
| 1440 px | ≈ 9 px/mm | ≈ 16 px/mm → a 0.81 mm Extra Thick edge is ≈ 12 px wide |
| 360 px | ≈ 2.5 px/mm | ≈ 4.5 px/mm → ≈ 3–4 px |

On 360 px phones, glue lines are sub-pixel and only the black core reads.

A closer macro zoom would need a per-scene zoom limit in the shared `scene-kit.tsx`, which is a shared-code change. Not proposed unless the owner wants it, and then with mug, bottle and umbrella behaviour proven unchanged.

### 6.5 What does not change
- **Geometry:** the vertex layout, groups and UVs are unchanged, so lab template parity holds.
- **Elsewhere:** no change to the 2D Studio, print files or preflight, the catalogue, prices or SKUs, the homepage, or the mug, bottle or umbrella code.

---

## 7. Geometry and material decisions

| Question | Decision | Why |
|---|---|---|
| Model plies as separate geometry? | **No.** Plies are a texture across the wall. | Plies are bonded and coplanar; geometry would add vertices for something 0.1–0.4 mm wide with no visual gain, and would break lab parity. This is also the lab's method. |
| Bevel or round the edges? | **No bevel.** | Guillotine and die cutting leave square edges; any burr or paint meniscus is about 0.05 mm, under 1 px even in Edge view. A bevel would also change the outline's area and the lab volume checks. |
| Painted edge material | Prepared, not enabled: `paint_*` fields (colour, metallic, roughness) in the generator, so a colour list becomes a data change. | The catalogue has no colour yet (§3.2). |
| Film bands | Smoother roughness at both faces only (the film is clear, so colour is unchanged). | Lab method; subtle and cheap. |
| Thickness source order | Catalogue-stated total (32pt) → sum of plies + adhesive → single-stock caliper (BC-1). Every value keeps a `source` label. | Uses real catalogue data where it exists. |

---

## 8. Test plan

**Unit (Vitest):**
- **Edge generator:**
  - golden rows against `card_edge-triplex-red-1000.glb` and `card_edge-gilded-cotton-600.glb` (lab read-only, skipped if absent, as in BC-1);
  - the single-ply, film-band and core-fraction edge cases;
  - row 0 is the front side.
- **Thickness:**
  - stated-versus-summed agreement;
  - Extra Thick = 0.813 mm for all three edges (uncoated: no film);
  - Premium Plus 600 from plies;
  - BC-1 values unchanged except the explicitly approved ones.
- **Product rules:**
  - Extra Thick keys equal the catalogue's keys;
  - `edge-painted` is unavailable with the agreed message (or follows the owner's §9 decision);
  - Extra Thick moves from `NOT_BC1` to supported.
- **Parity:** all BC-1 geometry and lab-template tests still pass unchanged.

**Component (Studio):**
- Extra Thick offers 2D | 3D and starts on 2D.
- The stub receives the edge recipe per Edge Colour option.
- Painted edge stays on 2D with the message.
- Switching keeps the artwork and the side.
- Fallback without WebGL.

**Browser (Playwright, production build):**
- Extra Thick White and Black Core in **Edge view** at 1440:
  - pixel samples across the wall: black in the core band only for Black Core, light for White Core;
  - faces keep the artwork.
- Premium Plus 600 Edge view: a darker glue line present.
- All 12 BC-1 cards still load, with the same proportions and colours (the BC-1 spec unchanged).
- 1440 / 1280 / 820 / 390 / 360:
  - Edge view reachable and in view;
  - no sideways scroll;
  - axe clean;
  - no console or WebGL errors.
- Lazy loading: no extra request (strips are generated, not fetched).

**Visual review:** screenshots of each edge option (face-on, 3/4, Edge view) for the owner, plus a side-by-side with the lab renders of the triplex and gilded presets.

**Full regression:** typecheck, lint, all unit tests, the full Playwright suite and the Pages build.

---

## 9. Risks and limitations

| Risk | Impact | Mitigation |
|---|---|---|
| **Painted edge has no colour** | Showing a white or guessed edge for a paid +₹45 option would mislead. | Stay on 2D with a message (recommended). Owner alternatives: **(a)** the supplier paints one fixed colour, which becomes a data change; **(b)** the owner adds a colour option to the catalogue (a catalogue change outside BC-2, needing its own approval and SKUs); **(c)** show the card with a neutral "painted" swatch and a disclaimer (not recommended). |
| **Black core proportions unknown** | The band could look too thin or too thick. | Data value marked ESTIMATE; corrected from a sample photo without a code change. |
| **Edges are sub-pixel by default** | Customers may not notice BC-2 unless they use Edge view. | The Edge view button; the 3/4 view already shows a few pixels. |
| **Phone widths** | Glue lines invisible at 360 px. | Accepted; the black core band still reads. A macro zoom would need a shared rig change (§6.4). |
| **Thickness changes alter BC-1 visuals** (Premium Matte, Premium Plus) | Small visible changes to already-approved products. | Only with supplier confirmation; tests name every changed value. |
| **Copy versus supplier reality** (32pt, 440gsm, 220lb) | 3D would encode marketing claims. | Every value keeps its `source`; the footer already says "Reference V1 — supplier stock and finish specifications pending." |
| **Edge texture aliasing** | Thin lines shimmer when turning. | Mipmapped strip; lines kept at least 3 texture rows tall; checked in browser QA. |
| **Performance** | Negligible: +16 KB GPU memory per card, no new geometry, no fetch, about 2–3 KB more code in the lazy card chunk. | None needed. |

---

## 10. Supplier information still required

| # | Question | Blocks |
|---|---|---|
| Q1 | Extra Thick construction: is it really 2 × 350gsm? Coated or uncoated? Laminated? Measured caliper (is 32pt = 0.81 mm right)? | Extra Thick thickness and finish |
| Q2 | "Black Core (Duplex)": is the black layer a coloured adhesive, a thin black liner, or a third black sheet? Its thickness, or a close-up edge photo. | Black-core band size |
| Q3 | "Painted Colour Edge": which colours are offered, how the customer chooses (currently impossible in the app), and whether the paint is matte, gloss or metallic. | Painted edge in 3D |
| Q4 | Premium Plus: is 600gsm two laminated 300gsm sheets? Is 400gsm also two layers? Visible glue line? | Premium Plus plies |
| Q5 | Premium Matte: 400 or 440gsm? Caliper? | Premium Matte thickness |
| Q6 | Linen "220lb": which basis, and the actual gsm and caliper? | Linen thickness (BC-1 value kept meanwhile) |
| Q7 | Uncoated 350gsm (Standard "Uncoated") and coated 300gsm calipers (both ESTIMATES in BC-1). | Accuracy only |

---

## 11. Recommended implementation sequence (each step separately testable)

1. **Owner decisions:** painted-edge behaviour (§9 recommendation or an alternative); whether Premium Matte / Premium Plus thickness may change before supplier answers (recommended: no, keep BC-1 values until confirmed).
2. **Branch** `feat/business-cards-3d-bc2` from `bdc7689`.
3. **Data:** `card-model.json` v1.1. Add constructions and edge recipes (additive, with `source` labels) and the parser checks. BC-1 values stay unchanged unless approved.
4. **Edge generator:** `card-edge.ts` (port of `bake_edge`) with golden tests against the lab reference GLBs.
5. **Edge material:** the strip on `uv2` for every card (single ply, film bands), plus browser QA that the BC-1 cards are visually unchanged face-on.
6. **Extra Thick:** product rules (White, Black Core; Painted per step 1), removal from `NOT_BC1`, component tests.
7. **Premium Plus 600** ply construction (and Premium Matte, only if Q5 has been answered).
8. **"Edge view"** button (card only, existing `RigApi`).
9. **Browser spec** extension; full regression (unit, Playwright, Pages build); screenshots for the owner's visual review.
10. **One commit** `feat: add thickness and edge detail to business card 3D (BC-2)`. No push or merge without the owner's instruction. Stop for review.

**Estimated size:** about 300 lines of source and 400 lines of tests. No packages, no new assets, no shared-code changes (unless the owner asks for the macro zoom in §6.4).

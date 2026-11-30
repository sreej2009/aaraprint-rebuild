# Mug Production Specification — Pre-flight

**Milestone:** Mug product family, pre-flight (research only). No 3D modelling, no data or Studio changes.
**Inspected:** 30 Nov 2026, branch `docs/mug-production-spec` (from `main` @ `7cf2c20`).
**Scope:** the catalogue **Mugs** group (`mugs-albums-gifts` → type `mugs`). Drinkware products (beer, frosted, vacuum, temperature-display mugs, cups) are excluded.

## How to read this document

Every fact carries one of three labels:

| Label | Meaning |
|---|---|
| **CONFIRMED** | Confirmed from existing data or code. It is what the app does or stores today. It does **not** mean the value is physically correct. |
| **NEEDS PRODUCTION CONFIRMATION** | The value exists in our data or copy, but only the vendor/printer can say whether it is true. Treat it as a claim. |
| **UNKNOWN** | Not present anywhere in the project, the recovered data or the original-site survey. |

**Ground rule:** canvas pixel sizes (2700 × 1050 px etc.) are **digital canvas sizes**. They are not mug geometry. Nothing in this document derives a physical dimension from them.

### Sources inspected

| Source | What it gives |
|---|---|
| `public/api/v1/catalogue/products.json`, `public/api/v1/catalogue/products/<slug>.json` | Product records: ids, options, variants, SKUs, prices, print spec |
| `public/api/v1/studio/<slug>.json` | Studio profiles: sides, photo frame, placement boxes |
| `src/data/generated/navigation.json`, `scripts/catalogue/product-types.mjs` | Category and type grouping (the "Mugs" group) |
| `src/data/generated/studio/product-families.json`, `product-view-placements.json`, `profiles-meta.json` | Studio family, original photo map and print boxes |
| `scripts/studio/data/original-studio-survey.json`, `docs/research/aaraprint-original/notes/flow-*-mug*.json` | Live survey of the original site (11 Nov 2026) |
| `../recovered-additional/data/print-configs.json` (read-only) | Original per-product print config, fetched 31 Oct 2026 |
| `../recovered/mugs-2d/`, `../recovered-additional/products/mugs-2d/` (read-only) | Mug photos |
| `src/features/product-workflow/*`, `src/features/studio/*`, `src/features/cart/*`, `src/features/product/*` | Behaviour: options, Studio, saving, approval, cart, product page |
| `src/lib/catalogue/launch.ts` | Launch catalogue. ⚠ **This file is untracked (uncommitted work in progress)** at the time of inspection; see §14 R14. |
| `../glb-analysis.txt` (read-only) | Original site's compiled 3D code (for reference only) |

---

## 1. Existing mug catalogue inventory

### 1.1 Group membership — CONFIRMED

- Category `mugs-albums-gifts` ("Mugs, Albums & Gifts"), type `mugs` ("Mugs"): **9 products**. The type rule is `match: /mug/` in `scripts/catalogue/product-types.mjs`.
- Studio family `mug`: the **same 9 products** (`profiles-meta.json` → `byFamily.mug: 9`).
- Launch line `Mugs` (`launch.ts`): **8 products**. `mug-magic-colour-change` is a declared duplicate of `gift-mug-magic-colour-change` (`LAUNCH_DUPLICATES`), so it stays "Coming Soon". It is not deleted.

### 1.2 The 9 products — CONFIRMED

| # | Slug | Product ID | Name | Launch | Product-page image |
|---|---|---|---|---|---|
| 1 | `gift-mug-custom-black` | `da7a3146-7cbf-49c8-88f9-c7bc1f3950b4` | Custom Mugs Black | Available | mockup `products/mugs-2d/custom-black.png` |
| 2 | `gift-mug-custom-decorative` | `c5e326c2-4031-402e-b7f2-9032ae84d226` | Custom Decorative Mugs | Available | mockup `products/mugs-2d/custom-decorative.png` |
| 3 | `gift-mug-magic-colour-change` | `8688b0d8-73a2-4ef1-ad03-563cccd5c2df` | Colour Changing Magic Mugs | Available (canonical) | mockup `products/mugs-2d/magic-colour-change.png` |
| 4 | `gift-mug-personalised` | `1b54e940-6ad8-407d-ac57-932a64a2f4f2` | Personalised Mugs | Available | mockup `products/mugs-2d/personalised.png` |
| 5 | `mug-classic-photo` | `aeaf368f-b810-4457-afc5-b4c72474da11` | Classic Photo Mug | Available | Unsplash stock photo |
| 6 | `mug-insulated-travel` | `0748c769-9d3e-41ae-a9e0-161708e82da8` | Insulated Travel Mug | Available | Unsplash stock photo |
| 7 | `mug-large-latte-15oz` | `5c415e9b-951e-425c-8a7c-9c794e164439` | Large Latte Mug | Available | Unsplash stock photo |
| 8 | `mug-magic-colour-change` | `9e099c1e-b92d-47f3-9fa6-796781ca38c7` | Magic Colour-Changing Mug | **Coming Soon** (duplicate) | Unsplash stock photo |
| 9 | `mug-two-tone-colour` | `74435be0-3e2e-4237-8bbe-dc86776f922f` | Two-Tone Colour Mug | Available | Unsplash stock photo |

All 9: `isCustomizable: true`, `typeSlug: mugs`, `categorySlug: mugs-albums-gifts`. Featured: #3, #4, #5, #8. New: #2.

### 1.3 Explicitly excluded (Drinkware, not in the Mugs group) — CONFIRMED

`drinkware` → type `mugs-cups`: `drinkware-cup-vacuum-insulation`, `drinkware-mug-beer-customised`, `drinkware-mug-beer-frosted`, `drinkware-mug-coffee-vacuum`, `drinkware-mug-temperature-display`, `mug-frosted-beer`.
Note: `mug-frosted-beer` starts with `mug-` but is a Drinkware product (Studio family `drinkware`). Hampers and welcome kits that *contain* a mug are excluded too.

### 1.4 Product claims from marketing copy — NEEDS PRODUCTION CONFIRMATION

These come from `description` / `shortDescription` only. No structured field holds capacity, material or finish.

| Slug | Capacity in copy | Material in copy | Other claims in copy |
|---|---|---|---|
| `gift-mug-custom-black` | — | "matte black ceramic" | "high-contrast colour print" |
| `gift-mug-custom-decorative` | "15oz", "oversized" | — | "extra-large wrap area" |
| `gift-mug-magic-colour-change` | — | — | "black heat-reactive coating", reveals design "once hot liquid is poured in" |
| `gift-mug-personalised` | "11oz" | "ceramic" | "dishwasher- and microwave-safe", "wrapped edge-to-edge", "full-wrap" |
| `mug-classic-photo` | "11oz" | "ceramic" | "dishwasher- and microwave-safe", "wrapped edge-to-edge", "full-wrap photo print" |
| `mug-insulated-travel` | — | "double-walled stainless steel" | "spill-proof lid", "keeps drinks hot for hours" |
| `mug-large-latte-15oz` | "15oz" | "ceramic" (short description only) | "extra wrap area" |
| `mug-magic-colour-change` | — | — | same as #3 |
| `mug-two-tone-colour` | — | — | "coloured exterior and rim with a white interior" |

---

## 2. Exact slugs

```
gift-mug-custom-black
gift-mug-custom-decorative
gift-mug-magic-colour-change
gift-mug-personalised
mug-classic-photo
mug-insulated-travel
mug-large-latte-15oz
mug-magic-colour-change        (Coming Soon — duplicate of gift-mug-magic-colour-change)
mug-two-tone-colour
```

---

## 3. Existing options and variant structure — CONFIRMED

Each product has **exactly one catalogue option group** and one variant per value (no combinations). Every variant has `compareAtPriceCents: null` and `stockStatus: in_stock`.

| Slug | Option group (id) | Values (key, price delta) | Default |
|---|---|---|---|
| `gift-mug-custom-black` | Finish (`1790cef6-…`) | Matte (`finish-matte`, +₹0), Glossy (`finish-glossy`, +₹20) | Matte |
| `gift-mug-custom-decorative` | Handle Colour (`3fed7a1e-…`) | White (`handle-white`, +₹0), Black (`handle-black`, +₹20) | White |
| `gift-mug-magic-colour-change` | Base Colour (`52ecbb0e-…`) | Black (`base-black`, +₹0), Red (`base-red`, +₹0) | Black |
| `gift-mug-personalised` | Handle Colour (`12d045e3-…`) | White (+₹0), Black (+₹20) | White |
| `mug-classic-photo` | Handle Colour (`5fb67e11-…`) | White (+₹0), Black (+₹20) | White |
| `mug-insulated-travel` | Colour (`5b6547d4-…`) | Silver (`colour-silver`, +₹0), Matte Black (`colour-matte-black`, +₹30) | Silver |
| `mug-large-latte-15oz` | Handle Colour (`4bbb625b-…`) | White (+₹0), Black (+₹20) | White |
| `mug-magic-colour-change` | Base Colour (`9acc03ab-…`) | Black (+₹0), Red (+₹0) | Black |
| `mug-two-tone-colour` | Colour (`1b0c5798-…`) | Red, Blue, Green, Yellow (`colour-*`, all +₹0) | Red |

Studio-only options from the product-workflow registry (`src/features/product-workflow/families.ts`, family `mug`), the same for all 9:

| Studio option | Values | Price | Stored as |
|---|---|---|---|
| Part colours: **Mug body**, **Handle**, **Inside & rim** | `MUG_PALETTE`: 12 presets (White, Black, Silver, Cream, Navy, Blue, Red, Green, Teal, Purple, Pink, Orange) + custom hex | none | `configuration.studio['part-colour:<body\|handle\|interior>']` |
| Size | presets `22.9 × 8.9 cm`, `25.4 × 8.9 cm` (`MUG_SIZES`) + custom width/height 1–100 cm, needs **Apply size** | none | `configuration.studio.size` (`{ type: 'dimensions', widthMm, heightMm, presetId }`) |

---

## 4. Existing pricing structure — CONFIRMED

Currency is **INR**. `*Cents` fields hold **paise** (`formatINR(34900)` → `₹349`).

| Slug | SKU | Price |
|---|---|---|
| gift-mug-custom-black | `GIFT-MUG-CUSTOM-BLACK-FINISH-MATTE` | ₹379 |
| | `GIFT-MUG-CUSTOM-BLACK-FINISH-GLOSSY` | ₹399 |
| gift-mug-custom-decorative | `GIFT-MUG-CUSTOM-DECORATIVE-HANDLE-WHITE` | ₹399 |
| | `GIFT-MUG-CUSTOM-DECORATIVE-HANDLE-BLACK` | ₹419 |
| gift-mug-magic-colour-change | `GIFT-MUG-MAGIC-COLOUR-CHANGE-BASE-BLACK` | ₹449 |
| | `GIFT-MUG-MAGIC-COLOUR-CHANGE-BASE-RED` | ₹449 |
| gift-mug-personalised | `GIFT-MUG-PERSONALISED-HANDLE-WHITE` | ₹349 |
| | `GIFT-MUG-PERSONALISED-HANDLE-BLACK` | ₹369 |
| mug-classic-photo | `MUG-CLASSIC-PHOTO-HANDLE-WHITE` | ₹349 |
| | `MUG-CLASSIC-PHOTO-HANDLE-BLACK` | ₹369 |
| mug-insulated-travel | `MUG-INSULATED-TRAVEL-COLOUR-SILVER` | ₹799 |
| | `MUG-INSULATED-TRAVEL-COLOUR-MATTE-BLACK` | ₹829 |
| mug-large-latte-15oz | `MUG-LARGE-LATTE-15OZ-HANDLE-WHITE` | ₹399 |
| | `MUG-LARGE-LATTE-15OZ-HANDLE-BLACK` | ₹419 |
| mug-magic-colour-change | `MUG-MAGIC-COLOUR-CHANGE-BASE-BLACK` | ₹449 |
| | `MUG-MAGIC-COLOUR-CHANGE-BASE-RED` | ₹449 |
| mug-two-tone-colour | `MUG-TWO-TONE-COLOUR-COLOUR-RED` / `-BLUE` / `-GREEN` / `-YELLOW` | ₹379 each |

Common to all 9:

- **No quantity tiers.** `hasPriceBreaks: false`, no `Quantity` option group, `quantityStepper: "units"`. The original's "Design it" dialog had no quantity select (`entryQuantityTiers: 0`).
- Price rule (`product-workflow/pricing.ts`): unit price = variant price + priced Studio adjustments (none for mugs), × quantity. The Studio's part colours and Size have **no** price effect.
- `dispatchDays` 2–3, `freeShippingThresholdCents` 199900 (₹1,999).
- The original Studio top bar showed the same base prices (survey `studioPrice`).

---

## 5. Existing Studio behaviour — CONFIRMED

| Aspect | Behaviour today | Where |
|---|---|---|
| Family / mode | `family: mug`, `mode: wrap`, `productView: mug` | `public/api/v1/studio/<slug>.json` |
| Workspace | Photo frame. Opens on the product photo when one exists, otherwise the flat print area with a note | `studio/workspace/workspace.ts` |
| Initial tool | Product options. The original's first panel was "Mug colors" | registry + survey |
| Sides | **Front** and **Back**, two independent surfaces. No "Same design on both sides" switch | profile `sides`, `NO_SAME_DESIGN` |
| Canvas per side | Each side gets the **full** product canvas (e.g. 2700 × 1050 px). See §7 | `studio/schema/create.ts` |
| Photo frame | 900 × 1086 frame. The paired photo (1448 × 1086) holds both sides: front = left 724 px drawn at x 0, back = right 724 px drawn at x 176 | `product-view-placements.json` → `mugs` |
| Artwork on photo | The whole flat canvas is drawn **flat** into the product's print box: `scale = min(maxWidth / w, maxHeight / h)`, centred on (450, centerY). No curvature, no wrap distortion, no occlusion | `studio/product-view/product-view.ts` `placeArtwork` |
| Part colours | Body / handle / inside & rim can be picked and are saved, but **the photo does not show them**. The Studio says so (`PART_COLOURS_NOT_SHOWN`) | `studio/workspace/workspace.ts` |
| Size | Presets + custom (1–100 cm) are recorded only. The canvas is **not** resized and there is no price effect ("Resizing the artwork to match is a later milestone") | `studio/commands/product.ts` `setProductSize` |
| 3D | None. `model3d: null` everywhere. The original had `preview3d: false` for all mugs | profiles, survey |
| Colour tint on photo | Not available for mugs (`COLOUR_KINDS` = umbrella, rainwear only) | `product-view.ts` |

Per-product print boxes in the 900 × 1086 frame, `[centerX, centerY, maxWidth, maxHeight]` — CONFIRMED (copied from the original bundle `3zkk7bvc_w-nw.js`):

| Slug | Photo named by the original | Box | Photo recovered? |
|---|---|---|---|
| gift-mug-custom-black | `custom-black.png` | 450, 515, 390, 245 | yes |
| gift-mug-custom-decorative | `custom-decorative.png` | 450, 505, 390, 245 | yes |
| gift-mug-magic-colour-change | `colour-changing-magic.png` | 450, 515, 390, 245 | yes (`recovered-additional`) |
| gift-mug-personalised | `personalised.png` | 450, 515, 390, 245 | yes |
| mug-classic-photo | `classic-photo.png` | 450, 515, 390, 245 | **no**, opens flat |
| mug-insulated-travel | `insulated-travel.png` | 450, 515, 365, 285 | **no**, opens flat |
| mug-large-latte-15oz | `large-latte-15oz.png` | 450, 505, 375, 255 | **no**, opens flat |
| mug-magic-colour-change | `magic-colour-change.png` | 450, 510, 395, 250 | yes (`recovered`) |
| mug-two-tone-colour | `two-tone-colour.png` | 450, 515, 390, 245 | **no**, opens flat |

These boxes are screen-placement values on a photo. They are **not** physical measurements.

---

## 6. Existing print-area data — CONFIRMED (values), NEEDS PRODUCTION CONFIRMATION (correctness)

Identical in the recovered original (`print-configs.json`, fetched 31 Oct 2026), the catalogue record and the Studio profile:

| Field | 6 standard mugs¹ | `gift-mug-custom-decorative`, `mug-large-latte-15oz` | `mug-insulated-travel` |
|---|---|---|---|
| `category` | `wrap` | `wrap` | `wrap` |
| Canvas (px) | **2700 × 1050** | **3000 × 1050** | **2700 × 1350** |
| DPI | 300 | 300 | 300 |
| Bleed (px) | 0 | 0 | 0 |
| Safe zone (px, every edge) | 60 | 60 | 60 |
| Trim | `rectangle`, corner radius 0 | same | same |
| Print-config mockups (front/back) | `null` / `null` | same | same |
| `model3d` | `null` | same | same |
| `printAreaSizeMultiplier` | 1² | 1² | 1² |

¹ `gift-mug-custom-black`, `gift-mug-magic-colour-change`, `gift-mug-personalised`, `mug-classic-photo`, `mug-magic-colour-change`, `mug-two-tone-colour`.
² Not present in the recovered print config. The importers default it to 1 (`import-catalogue.mjs:308`, `build-studio-profiles.mjs:120`).

**Canvas size at the declared DPI.** This is unit conversion of the digital canvas, not mug geometry. The original UI labelled it "Print area: 22.9 × 8.9 cm":

| Canvas | At 300 DPI | Shown by original / rebuild |
|---|---|---|
| 2700 × 1050 | 9.0 × 3.5 in | 22.9 × 8.9 cm |
| 3000 × 1050 | 10.0 × 3.5 in | 25.4 × 8.9 cm |
| 2700 × 1350 | 9.0 × 4.5 in | 22.9 × 11.4 cm |
| Safe zone 60 px | 0.2 in | 5.1 mm |

Whether the vendor's real printable area equals these numbers is **NEEDS PRODUCTION CONFIRMATION**. Nothing links them to measured mugs. The Studio Size presets (`22.9 × 8.9`, `25.4 × 8.9 cm`) are this same canvas label re-used as a "size", not a physical spec.

Existing print checks that run on these canvases (generic, not mug-specific): image placement at 150 DPI-equivalent, capped at 35 % of trim width and fitted to the safe area; resolution bands ≥ 300 DPI good, 150–299 acceptable, < 150 low (warns, does not block); safe-zone and edge warnings (`studio/assets/image-placement.ts`, `studio/preflight/print-checks.ts`).

---

## 7. Existing front/back behaviour — CONFIRMED (behaviour), UNKNOWN (physical meaning)

- Every mug has two Studio surfaces, **Front** and **Back**. Each holds its **own full-size canvas** (e.g. 2700 × 1050 px), its own elements and its own background colour.
- Both sides use the **same** print box on the photo. Only the photo half differs: front = handle on the left, back = handle on the right.
- There is no "Same design on both sides" switch (matches the original). The generic "copy front to back" rule exists in `studio/shell/side-rules.ts` / `commands/surfaces.ts`.
- Review/approval treats the two sides as one design. The original's Review listed "Front: 1 element / Back: 0 elements".
- **Contradiction (needs resolving):** `category: wrap` and copy such as "wrapped edge-to-edge" suggest one continuous band around the body. The data instead models **two independent full-width canvases**. Taken literally, that is twice the artwork width of a single wrap. How Front and Back map onto the one physical body is **UNKNOWN**: two side panels either side of the handle, one wrap split in half, or front-only printing with the back as an optional second panel.

---

## 8. Other existing behaviour — CONFIRMED

### 8.1 Mockup / photo assets

| File | Size | Notes |
|---|---|---|
| `../recovered/mugs-2d/custom-black.png` | 1448 × 1086 | Paired photo, black mug, **glossy** look (default variant is *Matte*) |
| `../recovered/mugs-2d/custom-decorative.png` | 1448 × 1086 | Paired photo |
| `../recovered/mugs-2d/personalised.png` | 1448 × 1086 | Paired photo, white glossy mug |
| `../recovered/mugs-2d/magic-colour-change.png` | 1448 × 1086 | Used by `mug-magic-colour-change` |
| `../recovered-additional/products/mugs-2d/colour-changing-magic.png` | 1448 × 1086 | Used by `gift-mug-magic-colour-change`. **A different file** from the one above (different SHA-256) |

- The business owner cleared rights for `mugs-2d/` on 13 Nov 2026 (`AARAPRINT_ASSET_INVENTORY.md`, `studio-rules.mjs` `ASSET_RIGHTS`).
- Missing: `classic-photo.png`, `insulated-travel.png`, `large-latte-15oz.png`, `two-tone-colour.png`. These were never recovered.
- The 5 `mug-*` product pages use **Unsplash stock photos** (`image.kind: "stock"`), not photos of our product.
- The photos are reference only. They are not usable as geometry sources and must not be treated as final production assets.

### 8.2 Original-site 3D (reference only, not to be reused)

The original's compiled bundle (`../glb-analysis.txt`) contains a procedural mug: `cylinderGeometry args [.38, .38, .72, 32]` with a flat colour material, rendered for `"mug"`. Its units are arbitrary. `AARAPRINT_IMPLEMENTATION_PLAN.md` also planned a generic "Cylinder" geometry. **Neither is to be reused** (milestone rule). No mug GLB exists. The only recovered model is `polo-shirt.glb`, which is unrelated. The project has **no** `three`, `@react-three/fiber` or `@react-three/drei` dependency today.

### 8.3 Product page

- "Design it" opens the Studio. It first saves the pending configuration so the Studio restores exactly that.
- An approved design is shown as "Design attached" with its thumbnail and **Add to cart**. If the design changed after approval, it must be approved again.
- Coming Soon products (`mug-magic-colour-change`) show a read-only panel and the Studio refuses to start a design. ⚠ This behaviour is in **uncommitted** working-tree changes (R14).
- Quantity is a plain unit stepper ("× N items").

### 8.4 Saved designs

- IndexedDB repository (`studio/persistence/repository.ts`): designs, versions and uploaded assets live **on this device only**.
- Saves are revision-checked: a conflict is reported if another tab saved first.
- `latestForProduct(slug)` restores the last design for a product. Old versions are pruned, but the **approved** version is never pruned.
- The design document stores both surfaces, `configuration.options` (catalogue variant selection), `configuration.studio` (part colours, size) and quantity.

### 8.5 Approval and cart

- `approvalBlockers` blocks on: invalid document, empty design, missing image/graphic, unfinished product choices, and choices that resolve to no variant. Print warnings (low resolution, near edge) do **not** block.
- The cart is in `localStorage` (`aaraprint-cart`). A line references the **approved version** (`designId:versionId`) and records variantId, SKU, quantity, unit/total price and the full configuration (part colours and size included).
- There is no order backend (checkout is Phase 6).
- Proofs (PNG/PDF) are exported from the artwork layer only. Print-ready files are "rendered server-side later", so **no print-file pipeline exists yet**.

---

## 9. Confirmed information (summary)

All of the following is **CONFIRMED FROM EXISTING DATA**. None of it is a statement of physical truth.

1. 9 products in the Mugs group. 8 are in the launch line. `mug-magic-colour-change` is a declared duplicate.
2. Slugs, product IDs, names, option groups, option value keys, variant IDs and SKUs (§1–§4).
3. INR prices ₹349–₹829. One single-axis option per product. No quantity tiers. Unit stepper.
4. Print canvases 2700 × 1050 / 3000 × 1050 / 2700 × 1350 px @ 300 DPI, bleed 0, safe zone 60 px, rectangular trim.
5. Two independent sides (Front/Back), each with the full canvas, shown flat on a paired product photo.
6. Studio part colours (body, handle, inside & rim; 12 + custom), saved but not visualised.
7. The Studio Size option records a choice only. It does not resize the canvas or change the price.
8. 5 of 9 mugs have a recovered, owner-cleared paired photo. 4 do not.
9. No 3D model for any mug, and no 3D dependency in the project.
10. Save, approve and cart flows are generic and already work for mugs.

---

## 10. Unknown information

### 10.1 Physical geometry (every mug, every blank)

| Item | Status |
|---|---|
| Height | **UNKNOWN** |
| Outer diameter (top / rim) | **UNKNOWN** |
| Body diameter (and bottom diameter, i.e. whether the body tapers) | **UNKNOWN** |
| Handle dimensions (height, projection, cross-section, attachment points) | **UNKNOWN** |
| Wall thickness | **UNKNOWN** |
| Base / foot profile, rim profile | **UNKNOWN** |
| Printable width | **UNKNOWN** (canvas implies 9.0 in or 10.0 in, NEEDS PRODUCTION CONFIRMATION) |
| Printable height | **UNKNOWN** (canvas implies 3.5 in or 4.5 in, NEEDS PRODUCTION CONFIRMATION) |
| Printable circumference / wrap | **UNKNOWN** |
| Distance of print area from rim and from base | **UNKNOWN** |
| Handle clearance (non-printable band at the handle) | **UNKNOWN** |
| Front print area | **UNKNOWN** (only an on-photo screen box exists) |
| Back print area | **UNKNOWN** (only an on-photo screen box exists) |
| Front/back are separate physical panels | **UNKNOWN** (data models them as separate, §7) |
| Artwork wraps continuously | **UNKNOWN** (`category: wrap` and copy suggest yes; data contradicts) |
| Seam position and overlap tolerance | **UNKNOWN** |

### 10.2 Material, finish, process

| Item | Status |
|---|---|
| Capacity | 11 oz (`gift-mug-personalised`, `mug-classic-photo`) and 15 oz (`gift-mug-custom-decorative`, `mug-large-latte-15oz`) are NEEDS PRODUCTION CONFIRMATION (copy only). **UNKNOWN** for the other 5 |
| Material | Ceramic (5 products, copy), stainless steel (`mug-insulated-travel`, copy): NEEDS PRODUCTION CONFIRMATION. **UNKNOWN** for both magic mugs and the two-tone mug |
| Finish | Matte/Glossy is an option on `gift-mug-custom-black` only. **UNKNOWN** for the others |
| Printing method (e.g. sublimation, UV, other) | **UNKNOWN**. Not in any data |
| Colour profile / ICC, black handling on black mugs | **UNKNOWN** |
| Magic mug: coating colour (Black/Red) when cold, reveal temperature, how much of the print is visible cold | **UNKNOWN** |
| Two-tone: which parts are coloured (exterior, rim, handle, interior) | Copy says exterior + rim coloured, interior white: NEEDS PRODUCTION CONFIRMATION |
| Handle colour options: which blanks offer a black handle | Catalogue option exists, NEEDS PRODUCTION CONFIRMATION |
| Travel mug: lid geometry, body shape, printable zone around lid band, Matte Black finish | **UNKNOWN** |
| Print-file format the printer accepts (PNG/PDF/TIFF, colour mode, mirroring) | **UNKNOWN** |

---

## 11. Production information required from vendor/printer

Ask for this **per blank** (a "blank" is a physical mug model). Several SKUs may share one blank.

**A. Blank identification**
1. Which physical blank each of the 9 products, and each variant SKU, is made on (e.g. one 11 oz white ceramic blank for Personalised, Classic Photo and their black-handle variants).
2. The supplier's model number and the dimensioned technical drawing (PDF/DWG/DXF) for each blank.

**B. Geometry (mm, with tolerances)**
3. Overall height. Rim outer diameter. Body diameter at top and bottom (taper, if any). Base diameter and foot/recess profile.
4. Wall thickness at rim and body. Interior depth.
5. Handle: overall height, projection from the body, inner opening, cross-section, upper and lower attachment heights.
6. Rim profile (rolled/flat/lip) and any colour band.

**C. Print area**
7. The official print template for each blank (file, not description), with printable width × height in mm, the position from the rim and from the base, and handle clearance on both sides.
8. Whether the print is **one continuous wrap** or **two panels** (front/back) and, if panels, each panel's width and angular position relative to the handle.
9. Seam position, required overlap/bleed at the seam, and edge bleed (top/bottom).
10. Safe margin the printer guarantees (mm).
11. For tapered bodies: the curved (arc/sector) template, or confirmation that a rectangular file is pre-distorted by the printer.

**D. Process and files**
12. Printing method per blank (sublimation, UV-direct, etc.), and minimum line/text size.
13. Required file format, resolution (DPI), colour mode/ICC profile, whether the file is mirrored, and file naming.
14. Colour constraints: printing on black/coloured mugs (white underbase?), magic mug coating behaviour, two-tone coloured areas (printable or not).

**E. Finish and colours**
15. Glaze finish per blank (gloss/matte) and real colour references (Pantone/hex or physical swatch photos) for body, handle, interior and rim for every catalogue colour option.
16. For the travel mug: material/finish of body and lid, lid colour options, printable band.

**F. Reference imagery**
17. Neutral, evenly lit photographs of each blank from the front, side and top (with a scale reference) to use for material look-dev. These are reference only, not geometry.

---

## 12. Recommended fresh 3D model specification

Applies once §11 is answered. **No values below are dimensions.** All dimensions come from the vendor drawing.

**Model scope**
- One master model **per physical blank**, not per product. Products and variants point at a blank plus a material state.
- Expected blank list (to confirm): 11 oz ceramic, 15 oz ceramic, coloured-glaze ceramic (black / two-tone), magic (thermochromic) ceramic, stainless travel mug with lid. The travel mug is a different construction and should be modelled separately, or deferred (see R6).

**Geometry**
- Real-world scale: 1 Blender unit = 1 m, modelled to vendor mm values, Y-up on export (glTF convention), standing on the origin plane.
- Body built by **revolving a profile curve** taken from the vendor drawing (outer wall, rim, inner wall, base recess). Taper comes from the profile, never from guessing.
- Handle as its own mesh, swept along a path from the drawing with the drawing's cross-section, then joined with clean blended geometry at the attachment points.
- Quad-dominant, manifold, no n-gons, no overlapping faces. Edge loops placed **exactly** on the print-area boundaries (top, bottom, handle clearance, panel edges if two-panel) so the print area is its own clean band of faces.
- Enough radial segments for a smooth silhouette at product-page zoom. Use smooth shading with weighted normals rather than raising the segment count.
- Wrap seam placed **behind the handle**, at the centre of the handle clearance, so it is never visible from front or back views.
- Fixed orientation convention: the handle on the viewer's **left** for the "Front" view, matching the existing paired photos (front half = handle left).

**Separate material regions (material slots / mesh parts)**
- `print_area` (outer printable band): receives the artwork texture.
- `body_outer` (non-printable outer areas: above/below band, handle clearance).
- `interior`
- `rim`
- `handle`
- `base`
- Travel mug only: `lid`, `lid_seal` and any steel parts.

These map directly onto the Studio's existing part colours (body, handle, inside & rim) and catalogue colour options (Handle Colour, Base Colour, Colour), so colour changes are per-material and need no texture work.

**Delivery**
- glTF 2.0 binary (`.glb`), PBR metallic-roughness.
- Meshopt or Draco compression. Agree a target size budget for mobile before modelling.
- No baked artwork, no logos, no sample prints. Optional baked ambient occlusion only, on a separate UV set.

---

## 13. Recommended Blender asset structure and UV/print mapping

### 13.1 Repository layout (proposal)

```
assets-src/3d/mugs/                       # source, not served
  specs/
    <blank-id>.json                       # vendor dimensions + print template values (mm), with source & date
  blender/
    <blank-id>.blend                      # one master per blank
  references/                             # vendor drawings, templates, reference photos (read-only)
  scripts/
    validate_<…>.py                       # checks: scale, manifold, UV island bounds, material names
    export_<…>.py                         # deterministic GLB export
public/models/mugs/
  <blank-id>.glb                          # served runtime asset
  manifest.json                           # blank → glb, materials, print UV, camera presets
```

`<blank-id>` examples (to be named after vendor confirmation): `ceramic-11oz-std`, `ceramic-15oz-std`, `ceramic-magic-11oz`, `steel-travel`.

### 13.2 Inside each `.blend`

```
Collection  MUG_<blank-id>
  ├─ GEO           body (print_area, body_outer, rim, interior, base slots), handle   → exported
  ├─ PRINT_GUIDES  print-area outline, seam marker, handle-clearance planes          → not exported
  ├─ DIM_GUIDES    vendor dimension empties / annotations                             → not exported
  └─ CAMERAS       front, back, three-quarter, top (match product-page views)         → exported as presets, or recorded in manifest
```

- Object and material names are stable API: the runtime looks them up by name (`print_area`, `handle`, `interior`, `rim`, `body_outer`, `base`).
- Custom properties on the root store `blankId`, the spec version and the spec file hash, so a GLB can be traced back to the vendor spec.

### 13.3 UV and print mapping

- **UV0 — print UV.** The `print_area` faces are unwrapped as **one rectangular island filling 0…1 × 0…1**. U runs around the circumference, measured by arc length from the seam. V runs top to bottom of the printable band. The island's aspect ratio must equal printable width ÷ printable height from the vendor template.
  - Two-panel printing: either one island with panels at known U ranges recorded in `manifest.json`, or two islands (`print_front`, `print_back`). Which one depends on vendor answer §11 C8.
  - Tapered body: a rectangle cannot unroll a cone without distortion. Use the vendor's curved template and map UV to its annular sector, or confirm the printer pre-distorts. Never stretch to fit.
- **UV1 — material/AO UV** for the whole mesh, non-overlapping, used for any baked AO or surface detail.
- **Runtime binding (future):** the Studio artwork for a side is rendered to a canvas at the print canvas aspect, then uploaded as a texture (sRGB, `flipY = false` for glTF, anisotropic filtering) on the `print_area` material only. The manifest tells the runtime how Studio Front/Back map onto U ranges. This replaces the current flat placement on the photo.
- **Canvas ↔ physical link:** once the vendor confirms printable mm, the Studio canvas size should be **derived from those mm at the agreed DPI**, so canvas, print file and UV island share one source (`specs/<blank-id>.json`). This is a data change for a later milestone, not this one.

---

## 14. Risks and unresolved questions

| # | Risk / question | Impact |
|---|---|---|
| R1 | **Front/back vs wrap contradiction.** Two full-width canvases per mug vs one physical body (§7) | Blocks the UV layout and the print-file pipeline. Highest priority |
| R2 | **Canvas sizes are unverified.** 2700/3000 × 1050 and 2700 × 1350 px may not match the printer's real area | Artwork may be cropped or misplaced in production |
| R3 | **Studio Size option** offers 25.4 × 8.9 cm (a 15 oz canvas) to 11 oz mugs and custom 1–100 cm on a fixed product, records it without resizing, and has no price | Customers can choose sizes that cannot be produced. Needs a product decision before launch |
| R4 | **Two sources of truth for colour.** Catalogue *Handle Colour* (priced, +₹20) vs Studio *Handle* part colour (free, 12 + custom). Catalogue *Base Colour* / *Colour* vs Studio *Mug body* part colour | Conflicting orders, wrong price. The 3D colour model must pick one source per part |
| R5 | **Possible undeclared duplicates.** `mug-classic-photo` ≈ `gift-mug-personalised` (same price, options, canvas, box). `mug-large-latte-15oz` ≈ `gift-mug-custom-decorative` (same price, options, canvas; boxes differ slightly) | Only `mug-magic-colour-change` is declared. Needs a business decision (keep both, or declare more duplicates). Products must not be deleted |
| R6 | **Insulated Travel Mug** is stainless, double-walled, lidded, with a taller canvas. It sits in the Mugs group and launch line but is physically closer to Drinkware | Needs its own blank and model, or deferral. Decide its 3D scope |
| R7 | **Missing photos for 4 mugs**, and 5 product pages use stock Unsplash images | No on-product preview for 4. Product imagery is not of our product |
| R8 | **Photo/variant mismatch.** The Custom Black photo is glossy but the default is Matte. The two magic mugs use different photo files | Reference only. The 3D materials must follow the vendor finish, not the photos |
| R9 | **Bleed 0 on a wrap product.** Seam and top/bottom tolerance unknown | Visible gaps or white edges at the seam |
| R10 | **Magic mug preview.** The design is hidden when cold. How should it be previewed (cold, hot, or toggle)? Reveal coverage unknown | 3D material needs a two-state design |
| R11 | **Uniform 60 px safe zone** ignores handle clearance | Artwork may be placed under the handle |
| R12 | **Taper unknown.** If the body tapers, a rectangular canvas distorts on the mug | Needs a curved template (§11 C11) |
| R13 | **No print-file pipeline** and no order backend (server-side print files are a later phase) | A fresh 3D preview does not by itself make orders producible |
| R14 | **Uncommitted launch work in this working tree.** `src/lib/catalogue/launch.ts` / `launch.test.ts` are untracked and 11 files are modified (catalogue listing, product page, Studio Coming Soon). They were not made by this milestone | Launch availability in this doc (8 available, 1 Coming Soon) depends on that work landing as-is |
| R15 | **No 3D stack installed** (`three`, R3F, drei) | Dependency and bundle-size decision needed in the 3D milestone |

Open questions for the business (not the vendor):
- Q1. Is `mug-insulated-travel` in the first Mug 3D milestone, or deferred?
- Q2. Keep, merge or declare duplicates for R5 pairs?
- Q3. Studio Size option for mugs: remove, restrict to the blank's real size, or keep?
- Q4. Handle/body colour: catalogue option or Studio part colour as the single source?
- Q5. Magic mug preview state(s).

---

## 15. Readiness verdict

**Not ready to start fresh Blender modelling.** Every physical value (height, diameters, taper, handle, wall, print template, panel layout, seam) is UNKNOWN. The only numbers available are digital canvas sizes, which by rule cannot be used as geometry. Modelling can start per blank as soon as §11 A–C is answered for that blank and R1 is resolved.

---

## Appendix — Implementation checklist for the future Mug 3D milestone

**Gate 0 — inputs (must be complete before any modelling)**
- [ ] Vendor technical drawing + print template received for each blank (§11 A–C)
- [ ] R1 resolved: continuous wrap vs front/back panels, with panel positions
- [ ] Printing method, file format, DPI and colour mode confirmed (§11 D)
- [ ] Finish and colour references per option value (§11 E)
- [ ] Business decisions Q1–Q5 recorded
- [ ] `assets-src/3d/mugs/specs/<blank-id>.json` written from vendor data, with source and date

**Gate 1 — Blender master (per blank)**
- [ ] Profile curve traced from the vendor drawing, revolved; handle swept from drawing path and section
- [ ] Real-world scale verified against spec (validation script)
- [ ] Clean quad topology, manifold, edge loops on print boundaries, seam behind the handle
- [ ] Material slots: `print_area`, `body_outer`, `rim`, `interior`, `handle`, `base` (+ travel-mug parts)
- [ ] UV0 print island 0…1, aspect = printable W ÷ H, arc-length linear; UV1 non-overlapping
- [ ] Guides and dimension collections excluded from export
- [ ] Deterministic GLB export (Y-up, compressed, within size budget) + `manifest.json` entry

**Gate 2 — runtime (React Three Fiber)**
- [ ] Add 3D dependencies (versions pinned), lazy-loaded so non-3D pages are unaffected
- [ ] Load GLB via manifest; look up materials by name
- [ ] Studio Front/Back artwork → canvas texture → `print_area` UV ranges per manifest
- [ ] Catalogue colour option and/or Studio part colour → material colour (single source per Q4)
- [ ] Finish (matte/gloss) → roughness/clearcoat; magic-mug cold/hot state per Q5
- [ ] 2D (existing photo) / 3D toggle; fallback to the flat print area when WebGL is unavailable
- [ ] Studio canvas size derived from the vendor printable mm @ agreed DPI (data migration, with resize of saved designs via `resizeSurface`)

**Gate 3 — verification**
- [ ] A printed test mug compared with the 3D preview of the same artwork (seam, top/bottom position, handle clearance)
- [ ] Every launch mug slug resolves to a blank and material state; no product left without a model or an explicit fallback
- [ ] Mobile performance (load time, frame rate) within budget
- [ ] Existing saved designs, approvals and cart lines still open and price correctly
- [ ] No changes to `../recovered` / `../recovered-additional`; no drinkware products touched

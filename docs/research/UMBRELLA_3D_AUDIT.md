# Umbrella 3D audit (read-only)

- **Date:** 2026-12-03
- **Branch:** `feat/mug-3d-v1` @ `0b709d6`. The tree was clean before this report.
- **Scope:** all umbrella products: catalogue, Studio profiles, recovered assets, live-audit captures, research notes, 2D Studio code. The Mug and Drinkware 3D code was used for reference only.
- **Method:** reading files, hashing and measuring images, and reviewing every Studio photo visually with its print box. Nothing was built, downloaded or changed. The live site was **not** visited again: its evidence comes from the local captures in `../live-audit-assets/` (product pages and images, 2026-11-04) and `docs/research/aaraprint-original/notes/survey-raw.jsonl` (live Studio survey, 2026-11-11).

**Evidence classes used in every table:**

| Class | Meaning |
|---|---|
| **VERIFIED** | Read directly from our catalogue or Studio data **and** identical in the live site's configuration or page. This is a *data* fact, not a physical measurement. **No physical umbrella value in this report is VERIFIED:** there is no supplier sheet, template or measured sample. |
| **SOURCE-DERIVED** | Stated in or computed from a source (description text, a UI label, the original code, a photo of unknown origin), but not a supplier specification. |
| **INFERRED** | Reasoning in this audit. Never to be quoted as an Aaraprint spec. |
| **UNKNOWN** | No evidence anywhere. |

---

## 1. Executive summary

- **There are 15 umbrella products.** All are in `umbrellas-rainwear` / `umbrellas`, and all are **Coming Soon**: none is in `src/lib/catalogue/launch.ts`. No other product is an umbrella. `flyer-canopy-tent` and the 20 rainwear products were excluded.
- **No physical dimension exists for any umbrella.** There is no canopy diameter, panel count, rib length, shaft or handle size, and no material. The only size-like data are marketing words: "30-inch" (two golf models) and "21 inch / 27 inch" (the Photo Print Umbrella's Canopy Size option). It is not stated what those inches measure.
- **The print data is a Studio canvas, not a template.** Every umbrella has one flat rectangle per side:
  - 1800 × 2400 px at 300 dpi = **152.4 × 203.2 mm** (12 products);
  - 1500 × 2000 px = **127.0 × 169.3 mm** (the 3 three-folds).
  - Every umbrella has no bleed, a 60 px (5.08 mm) safe zone, and "Print type: Wrap".

  The same 15.2 × 20.3 cm is used for a 30-inch golf umbrella and a compact two-fold. The Photo Print Umbrella's 21″ and 27″ sizes share one print area.
- **Custom Photo Umbrella (`umbrella-photo-custom`): the earlier observations are confirmed, but they contradict each other.**
  - Front = "Canopy panel", Back = "Inside panel", 15.2 × 20.3 cm per side: these are exactly what the original Studio shows. But they are generic labels and a computed canvas size, hard-coded for **all** umbrellas.
  - Its description promises a "full-canopy umbrella printed **edge-to-edge** … across **every panel**". The live product photo shows one continuous image over the whole canopy.
  - In the Studio, the Front box covers about **26 % of the canopy's width** (29 % of the visible canopy).
  - Its Studio Front and Back photos show **two different umbrellas**: a J-hook handle, and a straight foam handle with a wrist strap.

  A panel print and a full-canopy print are not physically equivalent. Only the supplier can say which one is made.
- **The 2D Studio is a flat approximation.** Artwork is fitted ("contain") into a fixed box on a stock photo, with no curvature, perspective or rotation. It is clipped to the print rectangle, not to the canopy, so on most Back photos it is drawn over ribs and the hub. Photos are shared between products, even across types: the Three-Fold Sun front is byte-identical to the Two-Fold front. Two "Back" photos show a **closed, folded umbrella**, not an inside panel.
- **Best candidate.** `umbrella-photo-custom` is the product to ask the supplier about first, but it is the **worst** product to model today. If a Reference V1 is approved, the safest product is **`umbrella-single-fold`**:
  - its own front and back photos, not shared with any other product;
  - the same straight foam handle in both views;
  - 8 ribs visible underneath;
  - a description ("full-size straight shaft, auto-open") that does not promise a full-canopy print.
- **Decision: WAIT FOR SUPPLIER DATA.** A reference model is technically feasible with the existing 3D architecture. But what is printed (one panel, every panel, full wrap, inside) is unknown and the sources conflict, so any UV layout chosen now may be wrong. No umbrella can be ordered yet, so a 3D preview has no customer value until the products launch.

---

## 2. Complete umbrella product inventory

All 15 have `isCustomizable`, dispatch in 2–3 days, `print.model3d: null`, Studio `family: umbrella`, `productView: umbrella` and `mode: wrap`. Each has two sides, `front` "Canopy panel" and `back` "Inside panel". Each side has a cleared 1122 × 1402 WebP photo and a cleared PNG mask. The live configurations (`live-print-configs.json`) and live product facts match the catalogue for all 15. Product-type wording comes from names and descriptions (**SOURCE-DERIVED**).

| # | Slug | Name | Type (from name/description) | Size info | Option groups | Colours (catalogue) | Variants · price (₹, incl. print) | Canvas | Front box (cx, cy, w × h) | Back box | Photo colour F / B |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `umbrella-photo-custom` | Custom Photo Umbrellas | Full-canopy photo print | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 649 / 1,249 / 2,049 / 3,249 for 1 / 10 / 25 / 50 | 1800 × 2400 | 562, 489, 279 × 372 | 561, 381, 242 × 323 | White / White |
| 2 | `umbrella-photo-print` | Photo Print Umbrella | Full-canopy photo print | **Canopy Size 21″ / 27″** (+₹80) | Canopy Size | none (no colour) | 2 · 649 / 729 | 1800 × 2400 | 565, 429, 179 × 239 | 561, 381, 242 × 323 | (none) |
| 3 | `umbrella-golf` | Golf Umbrella | Golf, "30-inch double-canopy, fibreglass" | "30-inch" | Canopy Colour | Black, Navy, Red | 3 · 899 | 1800 × 2400 | 563, 374, 170 × 227 | 559, 308, 182 × 243 | Black / Black |
| 4 | `umbrella-golf-classic` | Golf Umbrellas | Golf, "30-inch double-canopy, fibreglass" | "30-inch" | Canopy Colour, Quantity | Green, Black, Navy, Red | 16 · 899 / 1,499 / 2,299 / 3,499 | 1800 × 2400 | 564, 413, 213 × 284 | 559, 308, 182 × 243 | Black / Black |
| 5 | `umbrella-golf-bulk` | Bulk Golf Umbrellas | Golf, double-canopy, fibreglass | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 799 / 1,399 / 2,199 / 3,399 | 1800 × 2400 | 563, 374, 170 × 227 | 562, 356, 227 × 303 | Black / Black |
| 6 | `umbrella-golf-promotional-basic` | Basic Promotional Golf Umbrellas | Entry-level golf | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 599 / 1,199 / 1,999 / 3,199 | 1800 × 2400 | 560, 452, 193 × 258 | 564, 408, 248 × 331 | Black / Black |
| 7 | `umbrella-promotional` | Promotional Umbrellas | "Wide panel canopy built for full-bleed branding" | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 429 / 1,029 / 1,829 / 3,029 | 1800 × 2400 | 565, 429, 179 × 239 | 558, 353, 143 × 191 | White / **Royal Blue** |
| 8 | `umbrella-single-fold` | Single Fold Umbrellas | Full-size, straight shaft, **auto-open** | none | Canopy Colour, Quantity | **Blue**, Black, Navy, Red, Green | 16 (**no Blue variant**) · 499 / 1,099 / 1,899 / 3,099 | 1800 × 2400 | 560, 494, 193 × 258 | 559, 332, 250 × 333 | Black / Black |
| 9 | `umbrella-single-fold-bulk` | Bulk Single Fold Umbrellas | Full-size single-fold | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 399 / 999 / 1,799 / 2,999 | 1800 × 2400 | 562, 440, 153 × 203 | 559, 384, 100 × 133 | Black / Black |
| 10 | `umbrella-two-fold` | Two-Fold Umbrellas | Compact two-fold, "half the length of a full-size" | none | Canopy Colour, Quantity | Black, **Grey**, Navy, Red, Green | 16 (**no Grey variant**) · 449 / 1,049 / 1,849 / 3,049 | 1800 × 2400 | 560, 451, 171 × 228 | 560, 379, 179 × 239 | Yellow / Yellow |
| 11 | `umbrella-two-fold-bulk` | Bulk Two-Fold Umbrellas | Compact two-fold | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 369 / 969 / 1,769 / 2,969 | 1800 × 2400 | 559, 464, 149 × 199 | 555, **855**, 241 × 321 | Black / Navy |
| 12 | `umbrella-two-fold-sun` | Sun Two Fold Umbrellas | Two-fold, "UV-blocking canopy coating" | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 399 / 999 / 1,799 / 2,999 | 1800 × 2400 | 562, 416, 152 × 203 | 560, 379, 179 × 239 | Yellow / Yellow |
| 13 | `umbrella-three-fold` | Three-Fold Travel Umbrella | Pocket-sized three-fold | none | Canopy Colour | Black, **Pink** | 2 · 349 | **1500 × 2000** | 558, 380, 125 × 166 | 556, 379, 188 × 251 | Black / Black |
| 14 | `umbrella-three-fold-bulk` | Bulk Three-Fold Umbrellas | Pocket-sized three-fold | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 299 / 899 / 1,699 / 2,899 | **1500 × 2000** | 558, 380, 125 × 166 | 566, **845**, 238 × 317 | Black / Black |
| 15 | `umbrella-three-fold-sun` | Sun Three Fold Umbrellas | Three-fold, "UV-resistant canopy fabric" | none | Canopy Colour, Quantity | Black, Navy, Red, Green | 16 · 349 / 949 / 1,749 / 2,949 | **1500 × 2000** | 560, 451, 171 × 228 | 561, 379, 151 × 201 | Yellow / Yellow |

Notes:

- Every colour value has `priceDeltaCents: 0`. Quantity adds +₹600 / +₹1,400 / +₹2,600 for 10 / 25 / 50 pcs on every tiered product (stepper "sets"). Prices are VERIFIED against the live facts.
- **Catalogue defects (VERIFIED, upstream, also live):**
  - Single Fold lists **Blue** with no variant; there are only 16 variants for 5 colours × 4 tiers.
  - Two-Fold lists **Grey** with no variant.
  - Our Studio profiles still offer these swatches (Blue `#1f56b0`, Grey `#7d8188`).
  - Not fixed: catalogue data is out of scope.
- **Live entry dialog:** it asks for "Product orientation: Horizontal / Vertical" on all 15. Our family records "Live: umbrella ignored orientation".
- **Compact / golf / folding / mechanism:**
  - golf: 4 products (golf, golf-classic, golf-bulk, golf-promotional-basic);
  - single-fold: 2 (straight shaft, auto-open on `umbrella-single-fold`);
  - two-fold: 3;
  - three-fold: 3;
  - photo print: 2;
  - promotional: 1.
  - "Auto-open" is stated only for `umbrella-single-fold`. Manual or automatic is UNKNOWN for the other 14.
  - "Sun" models claim UV fabric or coating.
- **Shared physical blank? UNKNOWN for every pair.** Some products look alike, but there is no evidence they are the same blank:
  - `umbrella-golf` and `umbrella-golf-classic` have near-identical descriptions and the same ₹899 base price;
  - `umbrella-photo-custom` and `umbrella-photo-print` have near-identical descriptions and the same ₹649 base price;
  - every bulk/non-bulk pair.

  Per instructions, they are **not** combined. Shared *photos* (below) are not evidence of a shared blank: the photos are shared even across folding types.

**Photo sharing (SHA-1 identical files in `../recovered/umbrellas-rainwear-2d/`):** 30 photo refs, 23 unique photos; the masks follow the same pattern.

| Shared file | Used as |
|---|---|
| `e927af6178…` | `umbrella-golf-front` = `umbrella-golf-bulk-front` |
| `00f4cf36f0…` | `umbrella-golf-back` = `umbrella-golf-classic-back` |
| `14ed63d287…` | `umbrella-photo-custom-back` = `umbrella-photo-print-back` |
| `acd7801a08…` | `umbrella-photo-print-front` = `umbrella-promotional-front` |
| `fc6132c47d…` | `umbrella-three-fold-front` = `umbrella-three-fold-bulk-front` |
| `0215bf3708…` | `umbrella-three-fold-sun-front` = `umbrella-two-fold-front` (**a three-fold and a two-fold share one photo**) |
| `80323c7dd9…` | `umbrella-two-fold-back` = `umbrella-two-fold-sun-back` |

`umbrella-photo-custom-front` is unique to that product. `umbrella-single-fold` front and back are unique.

---

## 3. Physical geometry evidence table

No supplier data, drawing or measured sample exists for any umbrella. "Photo" means a recovered Studio photo of **unknown origin** (`RIGHTS_STATUS.md`: "Unknown. Not evidence of a real photo").

| Attribute | Evidence | Applies to | Class |
|---|---|---|---|
| Canopy diameter / radius | No value. "30-inch" in descriptions; it is not stated whether this is the diameter, arc or rib length. | golf, golf-classic | SOURCE-DERIVED (ambiguous) |
| | "21 inch / 27 inch" Canopy Size option; what is measured is not stated. | photo-print | SOURCE-DERIVED (ambiguous) |
| | Nothing. | the other 11, incl. **photo-custom** | UNKNOWN |
| | Treating the print boxes as if to scale gives inconsistent canopy widths: photo-custom 582 mm (front) vs 685 mm (back); golf 966 / 909 mm; two-fold 973 / 941 mm; three-fold-bulk front 1,115 mm (a "pocket-sized" umbrella wider than golf). **The boxes are not to scale.** | all | INFERRED (rules out the photos as a size source) |
| Panel count | 8 ribs visible underneath. | photo-custom back photo (shared with photo-print), single-fold back photo | SOURCE-DERIVED (photo) |
| | Tip spacing on the photo-custom front is roughly consistent with an 8-gore canopy seen from slightly above. The single-fold front has a centre seam ending between tips with no tip, so it is not physically consistent and is not countable. | fronts | INFERRED |
| | The original's disabled umbrella cone repeats one side 8 times (display code). | n/a | SOURCE-DERIVED (not a spec) |
| | The real product. | all | **UNKNOWN** |
| Ribs (count, material) | Count as above. "Fibreglass frame". | golf, golf-classic, golf-bulk | SOURCE-DERIVED |
| | Material. | others | UNKNOWN |
| Rib length | Possibly what the 21/27/30-inch figures mean. | n/a | UNKNOWN |
| Canopy depth and curvature | Photos show a domed, scalloped canopy. "Double-canopy" (vented) is stated for golf, golf-classic and golf-bulk. No numbers. | all | UNKNOWN (shape SOURCE-DERIVED from photo) |
| Open height | Nothing. | all | UNKNOWN |
| Closed length | "Collapses to half the length of a full-size umbrella" (two-fold), "pocket-sized" (three-fold). Two Back photos show closed folded umbrellas with a sleeve and strap, but no scale. | folds | SOURCE-DERIVED (relative only) / UNKNOWN |
| Shaft diameter | "Straight shaft" (single-fold); no value. | all | UNKNOWN |
| Handle type | **Conflict:** front photo is a J-hook; back photo is a straight foam grip with a wrist strap. The live product photo shows a wooden J-hook (origin unknown). | photo-custom | SOURCE-DERIVED, **conflicting** |
| | Straight foam grip in both views. | single-fold | SOURCE-DERIVED (photo) |
| | Short straight grip with strap. | folding photos | SOURCE-DERIVED (photo) |
| Handle dimensions | Nothing. | all | UNKNOWN |
| Runner / top notch | Visible in underside photos; no geometry. | all | UNKNOWN |
| Ferrule (top) | Black ferrule visible in photos; no size. | all | UNKNOWN |
| Tips | Black rib tips visible; no size. | all | UNKNOWN |
| Stretchers | Visible in underside photos; no lengths or joint positions. | all | UNKNOWN |
| Frame material | "Fibreglass" | golf ×3 | SOURCE-DERIVED |
| | Nothing. | others | UNKNOWN |
| Canopy material | "UV-resistant canopy fabric" / "UV-blocking coating" (sun models); fabric type (pongee, polyester…) never stated. | all | UNKNOWN (claims SOURCE-DERIVED) |
| Canopy thickness | Nothing. | all | UNKNOWN |
| Edge / binding | Nothing. | all | UNKNOWN |
| Mechanism | "Auto-open" | single-fold only | SOURCE-DERIVED |
| | Two-fold / three-fold. | folds (by name) | SOURCE-DERIVED |
| | Manual or automatic. | others | UNKNOWN |

---

## 4. Print-template evidence table

### 4.1 Values common to all umbrellas

Source: catalogue `print`, Studio profile `print`/`trim`, live `printConfig` and the live product page "Print specifications" block, which all agree.

| Item | Value | Class |
|---|---|---|
| Canvas (per side) | 1800 × 2400 px (12 products); 1500 × 2000 px (three-fold, three-fold-bulk, three-fold-sun) | VERIFIED (data) |
| DPI | 300 | VERIFIED (data) |
| Physical size per side | 152.4 × 203.2 mm (6.0 × 8.0 in); 127.0 × 169.3 mm (5.0 × 6.7 in). The original Studio computes the label as `canvasPx / dpi × 2.54`. | SOURCE-DERIVED (computed, not measured) |
| Bleed | 0 px. Whether production needs bleed is unknown. | VERIFIED (data) / UNKNOWN (production) |
| Safe zone | 60 px = 5.08 mm | VERIFIED (data) |
| Trim | Rectangle, corner radius 0 | VERIFIED (data) |
| `printAreaSizeMultiplier` | 1 | VERIFIED (data) |
| Category / "Print type" | `wrap` / "Wrap". The same word is used for mug and drinkware wraps. Here it does not describe a canopy wrap: the canvas is one rectangle. | VERIFIED (label) / INFERRED (meaning) |
| Front vs back size | Identical per side | VERIFIED (data) |
| One panel or full wrap | **Conflict:** the Studio has one rectangle per side; photo-custom and photo-print descriptions say "full-canopy … edge-to-edge … across every panel". | SOURCE-DERIVED both ways; real answer UNKNOWN |
| Front = outside? | Label "Canopy panel"; all 15 Front photos show the outside top of an open canopy. | SOURCE-DERIVED |
| Back = inside? | Label "Inside panel". 13 Back photos show the underside; **2 show a closed folded umbrella** (two-fold-bulk and three-fold-bulk, box on the sleeve at y ≈ 845–855). Whether anything is printed inside is unknown. | SOURCE-DERIVED (labels, photos), **conflicting**; printing UNKNOWN |
| Panel count / panel angle | Not in any print data. | UNKNOWN |
| Seam gap / overlap | Not anywhere. | UNKNOWN |
| Edge clearance (hem, tips) | Not anywhere. | UNKNOWN |
| Centre / shaft clearance (ferrule, top notch, runner) | Not anywhere. On Back photos the box crosses ribs and, on several, the hub (photo-custom: 8 % of the box is off the fabric). | UNKNOWN |
| Scaling rules | Artwork is fitted "contain" into the per-photo box, centred, uniform scale. Box aspect ≈ 0.75 = canvas aspect. Box sizes vary per photo and are not to scale (§3). | SOURCE-DERIVED (code) |
| Masks / paths | One 2D mask per photo. It marks the whole visible canopy, not per-panel, and the underside masks exclude ribs and shaft. They fit only their photo and cannot serve as a template or UVs. | SOURCE-DERIVED |
| Canopy size vs print area | Photo Print's 21″ and 27″ variants share one 152.4 × 203.2 mm area. | VERIFIED (data); physically implausible as a template (INFERRED) |

### 4.2 Custom Photo Umbrella: the earlier observations checked

| Observation | Evidence found | Verdict |
|---|---|---|
| Front = "Canopy panel" | Live Studio text: "Front print · Canopy panel" (`flow-*-umbrella*.json`, `survey-raw.jsonl`, survey screenshot `survey-shots/umbrella-photo-custom.jpg`). Original code (`recovered/_next/static/chunks/10tigen5gn4-f.js`): `"umbrella"===kind ? {front:"Canopy panel",back:"Inside panel"}`. | **Confirmed as a UI label.** It is hard-coded per product *kind* (all 15 umbrellas), not product data or a supplier statement. |
| Back = "Inside panel" | Same sources. | **Confirmed as a UI label**, with the same caveat. The photo-custom Back photo shows the underside, but it is a different umbrella from the Front (handle). |
| About 15.2 × 20.3 cm per side | 1800 × 2400 px @ 300 dpi; the live Studio shows "Print area 15.2 × 20.3 cm · front and back are designed separately". | **Confirmed as the Studio print area.** It is a canvas size computed from pixels, shared with 11 other umbrellas from golf to two-fold. Not a measured panel. |
| Live description suggests a full-canopy, edge-to-edge print | Catalogue and live: "A full-canopy umbrella printed edge-to-edge with your own photo or design across every panel". Meta: "Full-canopy umbrella with edge-to-edge photo print." Live product image (`…/umbrella-photo-custom/9f9b8a73….png`, 1376 × 636, origin unknown) shows one continuous landscape over the whole canopy, with a wooden J-hook handle. | **Confirmed as text and as a marketing image.** |

**Contradictions:**

1. In the Studio's own Front photo, the 279 × 372 px box covers **26.2 %** of the canopy's width (1,065 px) and **28.9 %** of its visible area. That is one area on the centre gore, not "edge-to-edge across every panel".
2. A full edge-to-edge print would cover the fabric, yet the product sells a **Canopy Colour** (4 SKUs per tier), and the Studio tints the canopy.
3. The Studio Front (J-hook) and Back (straight grip and strap) photos are two different umbrellas. The live photo (wooden J-hook) matches neither exactly.
4. An "Inside panel" print alongside an outside print is unexplained. It could be a separate inside print, show-through, or nothing.

**These four statements are not physically equivalent.** A 15.2 × 20.3 cm area per side and a full-canopy print are different products and probably different print processes (INFERRED). Only the supplier can say which one is sold.

---

## 5. Studio rendering audit (2D, as built)

| Topic | Behaviour | Where |
|---|---|---|
| Family | `umbrella`: surfaces `front` "Canopy panel" / `back` "Inside panel"; `productPicture: umbrella-photo`; `reviewPreview: on-product`; entry orientation ignored; colour `variant-colour`; size fixed; capabilities `onProduct`, `productColour`; **`preview3d: false`** | `src/features/product-workflow/families.ts:500-517` |
| Source photos | One WebP per side, 1122 × 1402 (`UMBRELLA_RAINWEAR_MOCKUP_SIZE` in the original). Served from `../recovered*` in development (`tooling/local-media.ts`) or `VITE_MEDIA_BASE_URL` in production. They are not in the repo. | `src/lib/media.ts` |
| Masks | PNG, RGB, 1122 × 1402, white = canopy fabric. Used only if its rights are `cleared`, the path is a library path, and its size equals the photo's. | `product-view.ts:122-143` |
| Tint formula | "Natural tint": canopy where mask red ≥ 128, edges softened (5 × 5 binomial); brightness from the 65th and 99th luminance percentiles; edge-preserving smoothing. Each pixel becomes colour × shade + fine detail, with highlights blending to white; extra relief for light photos (> 0.7). Frame, shaft, handle and tips are untouched. **No tint** when the side's `photoColour` equals the chosen label. | `product-view/tint.ts`, `tint-renderer.ts`, `tintFor()` in `product-view.ts:189` |
| Placement | `placeArtwork`: the finished print area (canvas incl. bleed) fitted "contain" into `{centerX, centerY, maxWidth, maxHeight}` and centred. The values are byte-for-byte the original's `umbrellaRainwearPrintRect` table. | `product-view.ts:94-99`; original table in `../umbrella-context.txt` |
| Coordinates / size | Photo px. Design units are print px (1800 × 2400). For photo-custom, scale is 0.155 photo px per print px. | profiles |
| Rotation / perspective / curvature | **None.** A flat rectangle over a curved canopy: a flat approximation, not mapped to a panel. | `product-view.ts:91-93` |
| Clipping | Artwork is clipped to the bleed rectangle, **not to the canopy mask**. On Back photos it is drawn over ribs and the hub. | `canvas/canvas-stage.tsx:80-83` |
| Colour change | The "Canopy colour" swatch is a **catalogue option** (role `product-colour`). It changes the variant and SKU (price delta 0) and re-tints **both** sides. Photo Print has no colour option, so no swatches and no tint. | `families.ts:515`; `product-colour.test.tsx` |
| Front/Back switch | Two independent surfaces; no "same design both sides". Each side has its own photo, mask, box and photo colour. | family + profiles |
| What the design saves | `DesignDocument.product`: `slug`, `productId`, `familyId: "umbrella"`, `variantId`, `sku`, `configuration`. The configuration holds `options` {group id → value id, incl. Canopy Colour and Quantity}, `quantity`, `orientation`, `studio: {}` and `sameDesignBothSides`. `surfaces`: front and back elements in print px. **No photo, mask, placement or 3D state is saved.** (The original saved `design.umbrellaRainwear.colorLabel`.) | `schema/types.ts:162-172`, `product-workflow/configuration.ts:22-36` |
| Preview / Review | 2D on-product only. `preview3DFor()` returns a model only for the mug and bottle, so umbrellas get no 2D/3D toggle. | `preview-3d/product-3d.ts:67-72` |
| Availability | All 15 are Coming Soon, so customers cannot open the Studio. Tests reach it through `openComingSoonStudio`. | `launch.ts`, `e2e/fixtures.ts` |

---

## 6. Asset inventory

No umbrella asset is in the repo's `public/` or `assets/`. Nothing was copied or modified.

### 6.1 Studio photos and masks

Path: `../recovered/umbrellas-rainwear-2d/`. 60 files: 30 photos and 30 masks, all 1122 × 1402.

- **Photos:** WebP (VP8), 23.9–69.2 KB.
- **Masks:** PNG RGB, 5.9–17.3 KB.
- **Used by the Studio:** yes, as the 2D product view and tint.
- **Rights:** profile and `studio-rules.mjs` say `cleared` (owner confirmation). `RIGHTS_STATUS.md` says the owner confirmed rights, but the **origin is unknown** and the files are not evidence of a real product.

| Product | Front photo (bytes · hash) | Front mask | Back photo | Back mask |
|---|---|---|---|---|
| golf | 27,718 · e927af6178 (shared) | 9,116 · 2377504803 | 40,520 · 00f4cf36f0 (shared) | 14,138 · 4eec2429a5 |
| golf-classic | 28,512 · 84de63cb95 | 7,840 · 67cbbb5f99 | 40,520 · 00f4cf36f0 (shared) | 14,138 · 4eec2429a5 |
| golf-bulk | 27,718 · e927af6178 (shared) | 9,116 · 2377504803 | 47,424 · 52ed8e612d | 16,293 · a171edaddd |
| golf-promotional-basic | 25,922 · 3644d2cf6e | 7,913 · 44cca7af16 | 48,072 · 133b05d0e1 | 14,769 · 684fc01cbb |
| **photo-custom** | **25,058 · 01bb846cf1 (unique, white, J-hook)** | 6,290 · edb870c4bf | 55,068 · 14ed63d287 (shared; white underside, straight grip, 8 ribs) | 14,423 · 0017f733e8 |
| photo-print | 23,934 · acd7801a08 (shared) | 6,434 · bf165d8607 | 55,068 · 14ed63d287 (shared) | 14,423 · 0017f733e8 |
| promotional | 23,934 · acd7801a08 (shared, white) | 6,434 · bf165d8607 | 57,874 · 9e9a73e730 (royal blue) | 10,247 · 7260b6c0b5 |
| **single-fold** | 27,954 · 137e52d865 (unique) | 7,893 · 6103943b3d | 44,586 · 2818fb469c (unique, 8 ribs) | 17,329 · 070511ff13 |
| single-fold-bulk | 25,352 · 4d95f15973 | 7,618 · 4289412368 | 42,646 · 96ad6ccf0e | 13,001 · 8affb8151d |
| two-fold | 26,728 · 0215bf3708 (shared with three-fold-sun) | 6,176 · 0deaee1680 | 67,340 · 80323c7dd9 (shared) | 8,155 · a56cfd0fb4 |
| two-fold-bulk | 36,722 · 377d0dc506 | 9,018 · 61bacbae1c | 53,254 · 94dfd2f527 (**closed umbrella**) | 9,531 · 6ff2505864 |
| two-fold-sun | 31,518 · 4840a97f28 | 5,981 · 16c4d4f24f | 67,340 · 80323c7dd9 (shared) | 8,155 · a56cfd0fb4 |
| three-fold | 28,062 · fc6132c47d (shared) | 7,789 · 87d5abf234 | 49,930 · cbc0c5d248 | 14,956 · 6071f2a158 |
| three-fold-bulk | 28,062 · fc6132c47d (shared) | 7,789 · 87d5abf234 | 69,168 · 8b59a386a9 (**closed umbrella**) | 7,923 · 65777e8602 |
| three-fold-sun | 26,728 · 0215bf3708 (shared with two-fold) | 6,176 · 0deaee1680 | 55,198 · 131b39fdee | 7,196 · a288edca75 |

### 6.2 Other umbrella assets

| Path | Type | Count · size | Purpose | Used by the Studio | Kind / rights |
|---|---|---|---|---|---|
| `public/api/v1/catalogue/products/umbrella-*.json` | JSON | 15 | Catalogue records | Yes | Data |
| `public/api/v1/studio/umbrella-*.json` | JSON | 15 | Studio profiles | Yes | Data |
| `src/data/generated/studio/product-view-placements.json` | JSON | 30 umbrella boxes, plus the palette and photo colours (`umbrellaRainwearColours`) | Source of the profiles | Build input | Extracted from original code |
| `src/data/generated/studio/product-families.json`, `profiles-meta.json` | JSON | 15 entries each | Family mapping | Yes | Data |
| `build/client/products/umbrella-*.data` | Build output | 15 | Prerendered data | No (generated) | Data |
| `../live-audit-assets/product-images/new/umbrellas-rainwear/umbrella-*/…png` | PNG | 14 · 1245–1536 × 636–1024 · 1.0–1.6 MB | Live product photos | No | Mostly "provided via Claude, origin unknown"; **two-fold labelled AI-generated (OpenAI)**. All UNKNOWN, audit/reference only, **production NO** |
| `../live-audit-assets/product-images/new/third-party-unsplash/umbrella-golf-classic/*.jpg` | JPEG | 2 · 758–801 KB | Live gallery | No | THIRD_PARTY, production NO |
| `../live-audit-assets/product-data/pages/products/umbrella-*.html.gz` and `categories/umbrellas-rainwear*.html.gz` | HTML captures | 15 + 2 | Live page evidence | No | Reference |
| `../live-audit-assets/product-data/live-print-configs.json`, `product-facts.json` | JSON | 15 umbrella entries each | Live configs and facts | No | Reference |
| `../live-audit-assets/studio/reference-js/*.js` | JS | 6 files mention umbrellas | Original Studio code | No | Reference |
| `../recovered/_next/static/chunks/10tigen5gn4-f.js`, `1mx9q60dex768.js` | JS | 2 | Original labels, placements, palette | Read by `extract-product-views.mjs` | Reference |
| `../recovered/pages/products/umbrella-*`, `categories/umbrellas-rainwear` | HTML | 15 + 1 | Recovered pages | No | Reference |
| `docs/research/aaraprint-original/survey-shots/umbrella-*.jpg` | JPEG | 15 · 776 KB total | Original Studio screenshots | No | Research |
| `docs/research/aaraprint-original/screens/*umbrella*.png` | PNG | 65 · 14 MB total | Flows, responsive, ours vs original | No | Research |
| `docs/research/aaraprint-original/notes/*umbrella*.json` | JSON | 6 | Flow, save and smoke recordings | No | Research |
| `../umbrella-context.txt` (17.6 KB), `../umbrella-sources.txt` (5.3 KB) | Text | 2 | Original code and HTML excerpts | No | Reference |
| `../umbrella-file-list.txt` | Text | 2 bytes (empty) | n/a | No | n/a |
| `../umbrella-test.webp`, `../umbrella-mask-test.png` | WebP, PNG | 27,718 / 9,116 bytes | Byte-identical copies of `umbrella-golf-front(.webp/-mask.png)` | No | Duplicate |
| 3D files | n/a | **0** | No umbrella GLB, OBJ or blend exists (`3d-inventory.md`) | n/a | n/a |

---

## 7. Live-site findings (from local captures; the site was not visited again)

- **Live print configs and facts match our data for all 15:** names, options, variant counts, prices, canvas, dpi, safe zone, bleed, mockup URLs, and `model3d: null`. The Blue and Grey variant gaps are live too.
- **Live product page:** a "Print specifications" block (Canvas 1800 × 2400 px · 300 dpi · Bleed 0 · Safe zone 60 px · Rectangle · Wrap) and the full-canopy description.
- **Live Studio (survey, 2026-11-11):**
  - title "· 15.2 × 20.3 cm (6.0 × 8.0 in)", or "12.7 × 16.9 cm (5.0 × 6.7 in)" for three-folds;
  - "Umbrella options: The colour you choose is the colour that is ordered. Front and back artwork are designed separately";
  - Product Umbrella · Front print Canopy panel · Back print Inside panel · Print area;
  - "The colour applies to the canopy fabric. The frame, shaft, handle and tips stay as photographed";
  - a "2D Edit" control, but no 3D view.
- **Live photos:** Custom Photo shows a full-canopy continuous photo print on a wooden J-hook umbrella. `BLENDER_PREPARATION.md` notes that Promotional's live photo shows a parasol on a stand, and `LIVE_ASSET_ACQUISITION_REPORT.md` lists `umbrella-promotional`'s images as not matching the product.
- **Original 3D:** a `ConeProductCanvas` for umbrellas exists in the original code but is **switched off** by a category block-list. It is a smooth open cone plus a base disc, with an edge length of 8 × the print width and one side's artwork repeated 8 times. It has no panels, ribs, shaft or handle (`3d-inventory.md`). **Display code, not a print specification.**
- **Earlier conclusions (still standing):**
  - `BLENDER_PREPARATION.md` §3: canopy size, geometry, materials and handle are UNKNOWN; print mapping has "conflicting evidence"; "UVs cannot be planned yet".
  - `LIVE_ASSET_ACQUISITION_REPORT.md` §10: "Leave the bottle and umbrella until their questions are answered".

---

## 8. 3D feasibility assessment

**Reusable architecture (from Mug and Drinkware V1, reference only):**

- a manifest plus a separate `print-mapping.json` per model, built by a headless Blender script;
- `preview3DFor` registry; `scene-kit` (frame, lights, camera rig, contact shadow);
- `ArtworkTexture` / `useArtworkCanvases` drawing each Studio side with the Studio's own renderer;
- a lazy chunk per model with an error boundary falling back to 2D;
- materials from the Studio colours.

None of this blocks an umbrella. The blocker is data.

### A. Reference V1, "Reference V1 — supplier dimensions/template pending"

- **Feasible technically.**
- **Product:** `umbrella-single-fold`. It has the most self-consistent evidence (§1) and claims no full-canopy print.
- **What it would be:**
  - a generic open straight umbrella: domed gored canopy, rib tips, top ferrule, straight shaft, straight foam grip;
  - built so that **gore count, canopy radius, depth and handle are parameters in the manifest**, not baked in.
- **Mapping:** Front artwork as one decal on one outside gore; Back as one decal on the opposite inside gore. Both come from a separate `print-mapping.json` that is changeable without a new model.
- **Colour:** canopy colour from the profile's `productColours` hex; frame, shaft and tips neutral.
- **Required assumptions, all INFERRED and to be labelled as such:**
  - 8 gores;
  - a canopy size (none is known);
  - the panel area sits on one gore;
  - Back = inside.
- **Risk:** every one of these may be wrong. The **mapping** is the part customers would read as a promise ("this is where my design goes"). It is also the part with conflicting evidence.

### B. Production-oriented V1

**Not possible.** There is no template, panel outline, dimension, material, Front/Back confirmation or handle confirmation for any umbrella.

### Safest first model (if the owner chooses to proceed before supplier data)

`umbrella-single-fold` only, with all geometry parametric. No other umbrella should reuse it until the supplier confirms they share the blank.

Do **not** choose the panel count as a fact: 8 is the most-supported default (two underside photos and the original's display code), but it is not confirmed.

Do **not** start with `umbrella-photo-custom`. Its print mapping, handle and photos conflict.

---

## 9. Artwork mapping recommendation

| Option | How it works | Fits current canvas (one 152 × 203 mm rectangle per side) | Front/Back | Template uncertainty | Future replacement | Performance | 2D ↔ 3D parity |
|---|---|---|---|---|---|---|---|
| **A. Separate Front/Back panel textures** | Each side is a decal on one gore (outside / inside) | Yes, directly | Natural: Front outside, Back inside | Wrong if the product is full-wrap or every-panel | Mapping is data; easy to move or resize | Cheap: 2 small textures | Good: 2D shows one box per side |
| **B. Full canopy wrap** | One image projected or unwrapped over all gores | **No.** The canvas is a single small rectangle; it would need a new Studio canvas | No meaning for Back unless printed inside | Right only if the supplier confirms full-canopy printing | Needs a new canvas and template | One large texture | **Breaks parity**: 2D shows a small box |
| **C. UV-mapped individual panels** | Every gore has its own UV island in a gore template | Only if each panel is a canvas; the Studio has 2 | Needs a panel-to-side rule | Robust to any template once known | Best: any future template maps onto islands | Moderate | Needs 2D changes for per-panel design |
| **D. Hybrid (recommended)** | Model built with per-gore UV islands (C). V1 binds Front and Back as panel decals (A) through `print-mapping.json`. B or per-panel added later by changing the mapping. | Yes | Yes | Contained: only the mapping file changes | Best balance | Cheap at V1 | Same as A now; B or C later only with matching 2D work |

**Recommendation: D.** Build the gore UVs once so the model never has to be rebuilt. Map today's two Studio sides as panel decals (A), and label them as reference placement. Switch to B (full wrap) only after the supplier confirms full-canopy printing **and** the Studio gains a matching canvas. Otherwise 2D and 3D would disagree about what is printed.

A flat 152 × 203 mm rectangle laid on a doubly curved gore will show curvature in 3D that the flat 2D box does not. On an 8-gore canopy of plausible size the rectangle fits inside one gore (INFERRED). Seam and centre clearances must come from the template.

---

## 10. Colour and variant behaviour

| Topic | Finding | Class |
|---|---|---|
| Catalogue colours | "Canopy Colour". The standard set is Black, Navy, Red and Green. Exceptions: Golf has no Green; Single Fold adds Blue (no variant); Two-Fold adds Grey (no variant); Three-Fold Travel has Black and Pink only; Photo Print has **no** colour. | VERIFIED |
| Studio hex (from the original's palette) | Black `#2b2b2d`, Navy `#243052`, Red `#b0262d`, Green `#1f6a3d`, Grey `#7d8188`, Blue `#1f56b0`, Pink `#e0679f`. Screen tints only, not matched fabric colours. No new colours are invented. | SOURCE-DERIVED |
| Studio-only colours | None selectable. Yellow and Royal Blue appear only as **photo colours** (the colour a photo was taken in). | VERIFIED |
| Tintable area | Canopy fabric only (mask). Frame, shaft, handle and tips stay as photographed. No tint when the photo colour equals the choice. Custom Photo's photos are White, which is not a catalogue colour, so it is **always tinted** (Black by default). | SOURCE-DERIVED (code) |
| Colour → SKU / price | Changes the variant and SKU. Price delta is 0 for every colour. | VERIFIED |
| Blue / Grey | Offered as swatches but no variant exists, so a design in these colours cannot resolve a SKU. Upstream catalogue defect, not fixed here. | VERIFIED |
| 2D and 3D sharing one source | Yes. The profile's `productColours` (option id → hex) can drive both the 2D tint and a 3D canopy material, as the bottle and mug already do with part colours. | INFERRED |
| Real canopy colour references (Pantone or fabric swatch) | Not available. | UNKNOWN |

---

## 11. Supplier questions

Ask per product, starting with `umbrella-photo-custom` and `umbrella-single-fold`. The answers decide which products share a blank.

**What is printed**

1. For **Custom Photo Umbrellas**, what is printed? Choose one:
   - (a) one panel;
   - (b) the same image on every panel;
   - (c) one image across the whole canopy, edge to edge;
   - (d) something else.
2. Is the **inside** of the canopy printed for any umbrella? If so, where and how large? What does "Back / Inside panel" mean in production?
3. For logo umbrellas (golf, single-fold, folding), how many panels can be printed, and which ones?
4. Please send the **print template** (vector, e.g. AI, PDF or SVG) for each product. It should show:
   - the panel or gore outline at 1:1;
   - the printable area;
   - safe zone and bleed;
   - seam allowance and seam or overlap position;
   - edge (hem) clearance;
   - centre clearance around the top ferrule.
5. Is a 152 × 203 mm (127 × 169 mm for three-folds) area per side correct? Does it change between Photo Print's 21″ and 27″ sizes?

**Canopy and frame**

6. Canopy: open diameter (flat and as-opened), arc length, rib length, open height, and canopy depth (apex to rim). What do "21 inch", "27 inch" and "30 inch" measure?
7. Panel (gore) count, and the panel dimensions (base width, centre height). Single or double (vented) canopy?
8. Ribs: count, material (steel, fibreglass), length, and tip size and style.
9. Stretchers and runner: positions, if available.
10. Shaft: diameter, length and material.
11. Closed length; for folds, folded length and sleeve size.
12. Handle: which handle does each product use (J-hook, straight foam, wood)? Dimensions and colour. Please send a photo of the **actual** product.
13. Mechanism: manual or auto-open, per product.
14. Ferrule and top notch: size and colour.

**Material and print process**

15. Canopy fabric (pongee, polyester, nylon), GSM or thickness, finish, and UV coating (sun models). Edge binding.
16. Print method: screen, heat transfer, sublimation or digital. Number of colours allowed. Can white or photographic prints go on dark canopies?
17. Colour references (Pantone or fabric swatch) for Black, Navy, Red, Green, Grey, Blue and Pink. Do Blue (Single Fold) and Grey (Two-Fold) exist?

**Files and blanks**

18. File requirements: format, colour mode, resolution, and whether a full-canopy design must be supplied per panel or as one image.
19. Which products are the **same physical blank**? In particular: golf vs golf-classic vs golf-bulk; photo-custom vs photo-print; each bulk vs non-bulk pair; sun vs standard.
20. Optional: is a UV or gore template, or a CAD or 3D file, available from the factory?
21. Please send matching front and underside photos of each real blank, with a ruler in view, and the rights to use them.

---

## 12. Unknowns and risks

| Unknown or risk | Impact |
|---|---|
| What is printed on Custom Photo (panel vs full canopy) | Decides the UV layout, the Studio canvas and the customer promise. **Biggest unknown.** |
| Any canopy dimension or panel count | The model's proportions and gore count would be guesses |
| Meaning of Back / "Inside panel"; two Back photos show closed umbrellas | 3D could show artwork where nothing is printed |
| Front/Back photos of different umbrellas (photo-custom); photos shared across types | 2D and 3D could disagree with each other and with the real product |
| Photo Print: two canopy sizes, one print area | The template may be wrong for one size |
| Canopy Colour on a full-canopy print product | Unclear what the customer is buying |
| Blue and Grey without variants | Studio swatches that cannot be ordered (pre-existing) |
| Photos and live images of unknown or AI origin | Must not be used for geometry or UVs |
| All umbrellas Coming Soon | No customer benefit from 3D before launch; low urgency |
| 2D flat box vs curved 3D panel | Visible mismatch, even with correct data |

---

## 13. Final recommendation

**WAIT FOR SUPPLIER DATA.**

- **Why not READY FOR REFERENCE V1:** unlike the mug and bottle, the umbrella's **print mapping itself** is unknown and contradicted by its own sources:
  - panel vs edge-to-edge;
  - inside vs nothing;
  - closed-umbrella "Back" photos.

  A reference model would have to guess what is printed, and that is exactly what a customer reads from a preview.
- **Why not NOT SUITABLE FOR 3D YET:** the architecture fits, and a parametric model with gore UVs (option D) can absorb whatever template arrives.
- **Minimum data to unblock a Reference V1 for one product:**
  - answers to questions 1–2 (what is printed; inside or not);
  - question 6 (canopy size and depth);
  - question 7 (panel count);
  - question 12 (handle), for `umbrella-single-fold` or `umbrella-photo-custom`.
- **If the owner nonetheless approves a Reference V1 now:**
  - **Product:** `umbrella-single-fold` only.
  - **Scope:** §8 A with mapping D.
  - **Assumptions, labelled INFERRED in the manifest:** 8 gores; generic canopy size; Front = one outside gore; Back = one inside gore.
  - **Limitations:** not to scale; not a print template; not reused for other umbrellas.
  - **Stays 2D-only:** the other 14 umbrellas; the closed-umbrella Back views; Photo Print; Custom Photo.

---

## 14. Proposed next milestone

**"Umbrella — supplier data request".** No code. Send §11 questions 1–21 (at minimum 1, 2, 4, 6, 7, 12, 19) for `umbrella-photo-custom` and `umbrella-single-fold`, and record the answers in `docs/research/`.

Only after the answers arrive: **"Umbrella Reference V1 — `<product>`"**. A fresh parametric canopy (gore count, radius and depth from the manifest) with gore UVs, plus a separate `print-mapping.json`, using the existing preview-3d pattern. The product and mapping are chosen from the answers.

Not started. No branch, commit or push.

No application code, catalogue data, assets, Blender files, GLB files, or recovered folders were modified during this audit.

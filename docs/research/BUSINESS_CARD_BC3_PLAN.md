# Business cards BC-3: Foil and Spot UV selection in the Studio

Status: **implemented** on branch `feat/business-cards-bc3-finishes` (from `a827f55`), after the owner's explicit implementation approval and answers to every open question (§0.1). §14 records what was built and where it differs from this plan. No catalogue, SKU, price, lab or asset file was changed.

## 0. Owner decisions (recorded)

| # | Decision | Where it applies |
|---|---|---|
| D1 | **One foil colour per order.** The catalogue's Foil Colour option (Gold, Silver, Rose Gold, Holographic) sets the foil for every foil element. | §3, §5.3, §6 |
| D2 | Spot UV **"Logo only"**: only customer-marked elements receive Spot UV. | §5.3 |
| D3 | Spot UV **"Front full coverage"**: the entire front receives Spot UV (flood). | §5.3, §7.2 |
| D4 | Spot UV **"Front & back"**: both complete sides receive Spot UV (flood). | §5.3, §7.2 |
| D5 | **Foil and Spot Gloss are front-only** until the supplier confirms back-side support. | §5.3, §6.1 |
| D6 | **Ink is knocked out under foil by default.** This is PROVISIONAL, pending printer confirmation, and is documented as such everywhere it shows. | §7.2, §9 |
| D7 | **Approval is blocked** for a foil product with no foil element marked. | §8 |
| D8 | Finish masks are **generated on demand from the editable artwork**. No mask images are stored. | §7.3 |
| D9 | Text, shapes, graphics and uploaded images stay **fully editable**. | §4, §5 |
| D10 | BC-3 starts from BC-2 commit **`a827f55`**, on the BC-2 branch lineage, not from a `main` that lacks BC-2. | §2, §13 |

### 0.1 Owner decisions U1–U11 (final, before implementation)

| # | Decision | Built as |
|---|---|---|
| U1 | Spot UV **"Logo only" is front-only** for now. | `finish-rules.ts`: `uv-logo` offers marked elements on `['front']` |
| U2 | **Block approval** when Spot UV "Logo only" or Spot Gloss has **no marked element** (as D7 for foil). | `approval.ts` blocker `finish-missing`; Print Check `finish-missing` (serious) |
| U3 | **No numeric production limits** until the supplier confirms them. | `finish-data.json` `specs.*` all `null`; measured checks dormant; one labelled "Provisional" advice instead |
| U4 | A finish on a **photo or an image without transparency: warn, never block.** | Print Check `finish-photo` (warning) and the same line in the Print finish section |
| U5 | The full-coverage Spot UV **boundary stays pending supplier confirmation. Do not assume bleed or trim.** | `finish-data.json` `flood.extent: null`; the plate fills the trim (which is coated either way) and **hatches** the bleed band as "pending supplier" |
| U6 | **Proof panels only;** no production plate download link yet. | Plate panels in the proof PNG/PDF; no download link |
| U7 | **No pre-marked templates and no keyboard shortcut** in BC-3. | None added |
| U8 | Unsupported-side finish assignments **stay stored, print as normal ink, and show a warning.** | Kept in the document; drawn and knocked out as normal ink; Print Check `finish-not-printed`, struck-through layer badge, callout with "Use normal print" |
| U9 | Create `feat/business-cards-bc3-finishes` from exact commit **`a827f55`**. | Done |
| U10 | **Normal artwork placed above a finish-marked element cuts the finish out** beneath it. | Plate view and proof plates: elements above the first finish element are drawn as white knock-outs |
| U11 | Use the **Business Card Lab foil colours** for the approximate on-screen appearance, **clearly labelled approximate.** | `finish-data.json` `foils.*` (lab `card-presets.json`, `approximate: true`); "Foil colour on screen is approximate" in the Studio, Preview and proof |

**Eligibility (owner):**
- Foil Business Cards: the order's foil colour.
- Spot UV Visiting Cards: by Spot UV Placement.
- Premium Matte Business Cards: Spot Gloss with "Matte + Spot Gloss".
- Raised Foil, Diamond Crystal-Edge Foil and unrelated products: no finish controls.
- No new product options.

**Supplier-dependent (owner):** BC-3 **invents no production specification**. This covers:
- minimum foil line width and gap;
- minimum text size;
- maximum coverage;
- Spot UV production limits;
- plate format, resolution and DPI;
- back-side support.

These show only as **clearly labelled provisional advice** until the supplier confirms them (§8). Earlier draft numbers (0.25 mm, 8 pt, 1 mm, 40 %, 1200 dpi) are **withdrawn**.

Labels used throughout:
- **VERIFIED:** read from the repository, the catalogue JSON, the card lab or the research screenshots.
- **CATALOGUE CLAIM:** stated in product copy. It is real catalogue data, but marketing text, not a supplier specification.
- **ESTIMATE:** a value I propose that needs supplier confirmation.
- **PROPOSED:** new work for BC-3.
- **OWNER DECISION:** a choice the plan cannot make from the data (§12).

---

## 1. Summary

- **Gap (VERIFIED):** Foil, Spot UV and "Matte + Spot Gloss" cards are sold and orderable today, but the Studio has no finish concept. Neither the original site's Foil Studio (`docs/research/aaraprint-original/survey-shots/business-card-foil.jpg`) nor ours lets a customer say *which* artwork is foiled or varnished.
- **Proposal:**
  - **Finish:** one optional `finish` field on each design element (schema v4). The artwork stays fully editable.
  - **Availability:** which finishes a design may use is derived, never stored. It comes from the product and its catalogue options, through a rule table like BC-1/BC-2's `card-model.ts`.
  - **Masks:** one 1-bit plate per finish per side. Masks are derived data, rendered by the same `Artwork` code that draws the editor, preview and proof, so they register pixel for pixel with the artwork.
- **Most important finding (VERIFIED):** the catalogue sells **one foil colour per order**: Foil Colour = Gold / Silver / Rose Gold / Holographic is a product option. No product offers Gold *and* Silver on the same card, and no product offers foil *and* Spot UV together.
  - So in the brief's list (Normal Print / Gold Foil / Silver Foil / Spot UV), each product shows only **two** of the choices: *Normal print* and *its one finish*. The finish is labelled with the colour the customer chose, e.g. "Gold foil".
  - Mixed foils on one card would be a new product option. That's not proposed (owner decision D1).
- **Biggest technical risk (VERIFIED):** the approval fingerprint hashes the whole document, `schemaVersion` included (`persistence/fingerprint.ts`, `approval/approval-status.ts`). A schema bump would turn **every approved design and cart item into "changed since approval"**. §5.4 keeps fingerprints of finish-free designs identical.

---

## 2. Starting point (VERIFIED)

| Item | State |
|---|---|
| Branch | `feat/business-cards-3d-bc2`, clean, at `a827f55` (BC-2). BC-1 is `bdc7689` (on `main`, deployed). BC-2 is not merged or pushed. |
| BC-3 base | **`a827f55`** (D10), on the BC-2 lineage. Proposed branch name `feat/business-cards-bc3-finishes`, created from `a827f55` (§12 U9). |
| Design schema | v3 (`schema/types.ts`). Elements: `text`, `shape` (8 kinds), `image` (upload or library graphic). Base fields: id, name, box, rotation, opacity, locked, hidden. |
| Parser | `schema/validate.ts` **rebuilds every element field by field**: a field it doesn't know is dropped silently. An older client would therefore strip a finish without warning. That is why BC-3 needs a schema bump (§5.2). |
| Migrations | `MIGRATIONS` map (v2 → v3 only). Restore, versions and imports all go through `parseDesign`. |
| Undo/redo | Snapshot history (`store/history.ts`), 100 steps. Any document command run through `actions.execute` is undoable. `updateElements(ids, patch)` already applies one patch to a multi-selection as one step. |
| Autosave | `persistence/save-controller.ts` saves the document (fingerprint-compared), with versions and approval. Nothing finish-specific is needed. |
| Selection UI | `shell/inspector.tsx`: one selected element shows `PropertiesPanel` (sections: quick actions, notices, type styles, position and size, appearance, arrange). **Several selected elements show only "N items selected"**, with no shared properties. `canvas/selection-toolbar.tsx` has floating quick actions (single selection, touch-first). `inspector/layers-panel.tsx` lists layers with lock and hide buttons. |
| Rendering | `canvas/artwork.tsx` `Artwork` is the one renderer for the editor, the 2D preview (`preview/preview-canvas.tsx`), the proof (`preflight/proof-render.tsx`) and the 3D artwork textures (`preview-3d/scene-kit.tsx`). |
| Export | `canvas/export.ts`: artwork layer → canvas over the bleed box at `resolution ×` print px. Its own comment: *"print-ready files are rendered server-side later"*. Today only **proofs** are produced (PNG and a hand-written one-page PDF, `preflight/proof-*.ts`). The proof waits for fonts and images before drawing. |
| Print Check | `preflight/print-checks.ts`: issues computed from the document, never stored, never blocking. Kinds: empty design and side, trim and safe zone, bleed background, resolution, missing image, graphic or font, sample text. |
| Approval | `approval/approval.ts`: blocks only an invalid or empty design, missing files, unfinished options and an unmakeable variant. Print warnings never block. |
| Product options in the Studio | The visiting-card family lists catalogue options as "other page" options (`product-workflow/families.ts`), so the Studio shows them with **"Change options"** going back to the product page. Option changes arrive as configuration changes (`setEntryOptions` / `syncProductVariant`). |
| 3D | Foil, Spot UV and Premium Matte "Matte + Spot Gloss" are outside the 3D card (BC-1). Spot gloss shows "The 3D preview doesn't show spot gloss yet". **BC-3 does not change 3D.** BC-4 consumes BC-3's masks. |

### 2.1 Visual reference (VERIFIED)
- **`survey-shots/business-card-foil.jpg`**, the original site's Foil Business Cards Studio:
  - top bar with "2D Edit / 3D Preview" and the price;
  - Front | Back switch;
  - Safety Area and Bleed chips;
  - tool rail (Text, Uploads, Graphics, Background, Templates, More);
  - **no finish control anywhere**.
- **`screens/tools-card-text-selected.png`**, the original's selected-element panel ("Edit design"): text content, font, size, colour, alignment, line spacing, centring, X/Y/W/H, opacity, rotation. No finish.
- **`recovered/product-media/visiting-cards/business-card-foil/1.jpeg`**, the catalogue photo. It shows what customers will try to make:
  - a foiled logo, wordmark and swooshes;
  - **thin foil divider rules** (minimum line width matters);
  - **round foil icon badges with paper-coloured pictograms inside them**: the pictogram must be *knocked out* of the foil (§7.2).

---

## 3. Product eligibility (VERIFIED from `public/api/v1/catalogue/products/*.json` and `src/lib/catalogue/launch.ts`)

### 3.1 Business cards with an element finish

| Product (orderable?) | Catalogue option | Finish to assign to elements | Notes |
|---|---|---|---|
| **Foil Business Cards** `business-card-foil` (orderable) | Foil Colour: `foil-gold` Gold (+₹0), `foil-silver` Silver (+₹0), `foil-rose-gold` Rose Gold (+₹5), `foil-holo` Holographic (+₹15). Quantity 100–1000. 16 variants. | **Foil**, in the order's colour: "Gold foil", "Silver foil", "Rose gold foil", "Holographic foil" (D1) | **Front only** (D5). CATALOGUE CLAIM: "Metallic foil stamping … over premium matte stock". |
| **Spot UV Visiting Cards** `business-card-spot-uv` (orderable) | Spot UV Placement: `uv-logo` Logo only (+₹0), `uv-front-full` Front full coverage (+₹40), `uv-both-sides` Front & back (+₹70). 12 variants. | `uv-logo`: **Spot UV** on customer-marked elements only (D2). `uv-front-full`: **whole front** (D3). `uv-both-sides`: **both whole sides** (D4). Flood options have nothing to mark. | Which sides "Logo only" may mark is **unresolved** (§12 U1). CATALOGUE CLAIM: "raised, glossy Spot UV coating applied exactly where you want emphasis … logo, name or a graphic detail". |
| **Premium Matte Business Cards** `business-card-premium-matte` (orderable) | Lamination: `lam-soft-touch` (+₹0), `lam-spot-gloss` "Matte + Spot Gloss" (+₹35) | `lam-spot-gloss`: **Spot gloss** (a spot UV plate) on customer-marked elements. `lam-soft-touch`: none. | **Front only** (D5). BC-1 keeps spot gloss off 3D. |

### 3.2 Not in BC-3 (VERIFIED)

| Product | Why |
|---|---|
| `business-card-raised-foil` | A **launch duplicate** of Foil (`LAUNCH_DUPLICATES`), Coming Soon. **No finish controls** (owner). |
| `business-card-diamond` "Crystal-Edge Foil" | An **edge** finish, not element artwork. |
| `business-card-glossy` "High Gloss UV" | A full-surface coating (BC-1 draws it as gloss), not a spot plate. |
| Other cards (standard, classic … extra thick) | No finish option. No finish UI appears. |
| Non-card products with a foil option: certificates, awards, note cards and paper ID cards ("Gold Foil"); `packaging-label-foil-stamped` (Gold / Silver); invitations ("Gold Foil Edge", an edge); `pkg-bag-shopping-metallic`; hang tags ("Metallic") | Outside business cards (out of scope). The design is product-agnostic, so a later phase can add them with rule-table rows only. |

**Not proposed (no catalogue support):**
- gold *and* silver on one card;
- foil *and* Spot UV on one card;
- emboss, deboss, white ink;
- per-element foil colour.

---

## 4. Architecture

```
catalogue product + configuration.options ──► finishOffers()  (pure, rule table; not stored)
                                                   │  which finishes, on which sides, element or flood
design document (schema v4) ── element.finish ─────┤
                                                   ▼
             ┌───────────────────── Artwork (one renderer) ─────────────────────┐
             │ mode 'print'   editor + preview: finish look (foil sheen, UV gloss) │
             │ mode 'ink'     CMYK plate: foil elements left out (D6, provisional)  │
             │ mode 'mask'    one finish: its elements solid, knockouts above      │
             └──────────────────────────────────────────────────────────────────────┘
                       │                           │                           │
              editor / preview             Print Check                   proof PNG/PDF
                              (coverage; provisional advice)       (+ finish plates)
                                                                              │
                                                       production handoff (Phase 6, server): same masks
```

- **One source of truth:** the document. Finish availability, masks and checks are recomputed from it. None of them is stored, so nothing can drift out of date.
- **Non-destructive:**
  - An element keeps its colour, font, image and position when it gets a finish; foil changes how it is *printed*, not what it *is*. Removing the finish brings back exactly what was there.
  - A finish the current product, option or side doesn't offer is **kept but not printed**. The element prints in normal ink, Print Check says so, and the finish returns if the option comes back.
  - **Example:** a customer switches Spot UV Placement from Logo only to Front full coverage and back again. Another: an element marked foil is copied to the back, where foil isn't offered (D5).

---

## 5. Data model (PROPOSED)

### 5.1 The element finish

```ts
// schema/types.ts (v4)
export const ELEMENT_FINISH_KINDS = ['foil', 'spot-uv'] as const;
export type ElementFinishKind = (typeof ELEMENT_FINISH_KINDS)[number];

/** How an element is printed besides ink. The colour of a foil comes from the order (Foil Colour), never from here. */
export interface ElementFinish {
  kind: ElementFinishKind;
}

interface BaseElement {
  // … unchanged v3 fields …
  /** Absent = normal print. Kept when the product or side doesn't offer it (then printed as normal ink). */
  finish?: ElementFinish;
}
```

- **Absent, not `null`:** a finish-free design serialises exactly as v3, which keeps fingerprints stable (§5.4).
- **An object, not a string:** a later field can be added without another migration (e.g. `colourKey` if mixed foils are ever sold, or `raised`).
- **Same field for every element type:** text, shapes, library graphics and uploads.

### 5.2 Schema v4 and migration
- `CURRENT_SCHEMA_VERSION = 4`; `MIGRATIONS` gains `3 → 4` as an **identity**, because no element has a finish yet.
- **Validator:**
  - `finish` is optional;
  - `finish.kind` must be in `ELEMENT_FINISH_KINDS`;
  - any other key inside `finish` is an error. An unknown finish means a newer Studio, which bumps the schema anyway.
- **Why bump at all:** without it, a tab still running the old Studio would open a v4 design and **silently drop every finish** (§2 "Parser"). With the bump, the old tab says "saved by a newer version … reload", as it does today.
- **Commands:**
  - `setElementFinish(document, surfaceId, ids, finish | null)` goes through `updateElements`: undoable, autosaved, one step for a multi-selection, label "Set gold foil" or "Remove finish".
  - Locked elements follow the existing rule (no edits while locked).
- **Other commands:**
  - `duplicateElement` and copy and paste keep the finish.
  - `copySurface` (copy front to back) keeps it. Foil and spot gloss aren't offered on the back (D5), so there it is kept but not printed (§4; confirm U8).
  - `resizeSurface` / `transformElement` don't touch it.
  - Templates: elements arrive without a finish. Foil-ready templates are unresolved (U7).

### 5.3 Derived availability (not stored)

```ts
// features/studio/finishes/finish-rules.ts (pure)
export interface FinishOffer {
  kind: ElementFinishKind;
  /** Customer wording, from the order: "Gold foil", "Spot UV", "Spot gloss". */
  label: string;
  /** Lab look key for the 2D and 3D look (gold, silver, rose_gold, holographic); null for spot UV. */
  look: 'gold' | 'silver' | 'rose_gold' | 'holographic' | null;
  /** 'elements': the customer marks elements. 'flood': the whole side is coated, nothing to mark. */
  mode: 'elements' | 'flood';
  sides: readonly string[];
  source: string; // where each fact comes from, as card-model.json
}
export function finishOffers(product: Product, options: Record<string, string>): FinishOffer[];
```

- **Rules match catalogue value keys,** never labels, like BC-1/BC-2's `CARD_RULES`:

| Product + option key | Offer | Sides | Decision |
|---|---|---|---|
| `business-card-foil` + `foil-gold` / `foil-silver` / `foil-rose-gold` / `foil-holo` | `foil`, mode `elements`, label "Gold foil" / "Silver foil" / "Rose gold foil" / "Holographic foil" | front | D1, D5 |
| `business-card-spot-uv` + `uv-logo` | `spot-uv`, mode `elements`, label "Spot UV" | **U1** (front only, or front and back) | D2 |
| `business-card-spot-uv` + `uv-front-full` | `spot-uv`, mode `flood` | front | D3 |
| `business-card-spot-uv` + `uv-both-sides` | `spot-uv`, mode `flood` | front, back | D4 |
| `business-card-premium-matte` + `lam-spot-gloss` | `spot-uv`, mode `elements`, label "Spot gloss" | front | D5 |
| `business-card-premium-matte` + `lam-soft-touch`; `business-card-raised-foil`; `business-card-diamond`; every other product | none (`[]`) | — | owner eligibility |

- **Back-side support** is data (`sides`), so the supplier's answer is a one-line change once confirmed.
- **A unit test pins this** to the catalogue: every Foil, Spot UV and Premium Matte variant maps as listed, and every other product maps to `[]`.

### 5.4 Approval fingerprint compatibility (PROPOSED, required)
- **Problem:** `designFingerprint` hashes `{…document} minus meta`, so `schemaVersion: 4` alone would change every fingerprint. Every existing approval and approved cart item would then read "changed: approve again", although nothing changed.
- **Fix:** fingerprint the **lowest schema that can express the design**. A design with no finish is fingerprinted as its v3 form (`schemaVersion: 3`, no `finish` keys), which is byte for byte what the v3 Studio fingerprinted.
- **Result:** designs with a finish get new fingerprints, which is correct because v3 couldn't express them.
- **Tests:**
  - a v3 approved record, opened and migrated, still reads `approved`;
  - adding then removing a finish returns to the same fingerprint.

---

## 6. UI proposal (PROPOSED)

The finish UI appears **only** when `finishOffers()` is non-empty. On every other product (all BC-1 and BC-2 cards, mugs and so on) the Studio is pixel-identical to today.

### 6.1 Properties panel (desktop sidebar; the inspector sheet on tablet and phone)
- **Placement:** a new section, **Print finish**, between the type's style section and Position & size.
- **Control:** a two-option radio group, **Normal print** | **Gold foil**. The second label comes from the offer ("Silver foil", "Spot UV", "Spot gloss").
- **Explanatory line:** "Gold foil is stamped on top of the card. Its own colour isn't printed." For spot UV: "A clear gloss coat over the printed colour."
- **Per-element advice, inline** (same text as Print Check, §8):
  - the **provisional** production advice (fine lines, small text, edges): general wording, no numbers, until the supplier confirms limits;
  - a photo or an image without transparency;
  - opacity below 100 %;
  - "Not printed on this side: foil is on the front only for now" (D5).
- **Back side:** for foil and spot gloss the section is not shown on the back (D5). It is replaced by one line: "Gold foil is available on the front only."
- **Locked layer:** the control is disabled, with the existing "This layer is locked" callout.

### 6.2 Several elements selected
- Today the panel shows only "N items selected". BC-3 adds the **Print finish** radio group under it, as the one shared property.
- A mixed selection shows neither option checked, with the caption "Mixed: 2 in gold foil, 1 normal". Choosing applies to all of them in **one undo step**.
- Typical use: shift-click the logo, the name and the divider rule, then choose Gold foil.

### 6.3 Canvas
- **Finish look in the editor and preview** (`Artwork` mode `print`):
  - **Foil:** the element is filled with a metallic gradient in the foil colour. It is drawn through the element's own shape (text glyphs, shape, or the image's alpha), so it looks like foil wherever the element is opaque.
  - **Foil colours:** from the card lab's `foils.*` (`card-presets.json`, flagged `assumption: true`): gold (1.0, 0.766, 0.336), silver (0.972, 0.96, 0.915), rose gold (0.98, 0.7, 0.6) linear RGB. Holographic gets a soft rainbow sheen.
  - **These colours are labelled approximate** (ESTIMATE until the supplier's sample photo). No new colours are invented. Using the lab's values on screen needs confirmation (U11).
  - **Spot UV:** the element keeps its printed colour, with a subtle gloss sheen and a thin dashed outline, so transparent-on-white varnish areas are still visible.
- **Finish view toggle:**
  - a third chip next to **Safety Area** and **Bleed**: **Finishes** (shown only on finish products), with three states: *Look* (default), *Plate*, *Off*;
  - *Plate* shows the side's mask (black on white) exactly as it is generated, so a customer can see what will be foiled, knockouts included;
  - *Off* shows plain ink colours.
- **Canvas toolbar (touch):** the floating selection toolbar gets a **Finish** toggle button (e.g. a sparkle icon) with `aria-pressed`, labelled "Gold foil". One tap marks or unmarks the selected element; the full control stays in the sheet.

### 6.4 Layers panel
- **Badge:** each finished layer shows a text badge, **Foil** or **UV**. The badge is text, not colour alone (WCAG 1.4.1).
- **Accessible name:** the layer's name gets ", gold foil".
- **Not printed:** a finish that isn't printed on that side shows a struck-through badge with the reason in its tooltip.

### 6.5 Product-level notices
- **Foil product, no foil marked yet:** an info banner above the canvas says "Choose what to print in gold foil: select text, a shape or a logo, then Print finish → Gold foil." It disappears once anything is foiled. Approval is blocked until then (D7).
- **Spot UV, flood placement:** a notice says "Your whole front is coated in Spot UV: there's nothing to mark" (Front full coverage, D3), or "Both sides are fully coated in Spot UV: there's nothing to mark" (Front & back, D4). The element control is hidden, and Plate view shows the flood.
- **Studio Product options panel:** the order's finish is listed, e.g. "Finish: Gold foil (2 elements on the front)".

### 6.6 Accessibility and responsiveness
- **Keyboard and labels:** the radio group follows the existing design-system `RadioGroup`, with arrow keys and visible focus. Toolbar buttons are labelled with their shortcut, if one is added (U7).
- **Announcements:** finish changes are announced through `canvas-announcer` ("Your name: gold foil").
- **Phones:** 44 px targets on coarse pointers, as elsewhere.
- **Layouts:** the section works the same at 1440 / 1280 / 820 / 390 / 360 px, docked sidebar or sheet.

---

## 7. Mask generation and export (PROPOSED)

### 7.1 Geometry: exact print size and DPI
- **Canvas:** a mask covers the **bleed box** of its side, exactly the artwork export's `artworkRegion` (`canvas/export.ts`). For every business card that is (1050 + 2 × 18) × (600 + 2 × 18) = **1086 × 636 px at 300 dpi** = 91.95 × 53.85 mm (trim 88.9 × 50.8 mm + 1.524 mm bleed).
- **Same origin:** masks use the same pixel grid as the artwork, so they register pixel for pixel (tested, §10).
- **Resolutions.** Vector elements are redrawn at each resolution; nothing is upscaled.
  - BC-3 fixes only the **artwork's own grid** (the design's DPI from the catalogue, VERIFIED).
  - The **production plate format, resolution and DPI are supplier-dependent and not decided here** (owner).
  - The generator takes a `scale` parameter, so the supplier's answer is a setting, not new code.

| Output | Scale | Size (card) | Use | Status |
|---|---:|---:|---|---|
| Print-grid mask | 1× (the design's 300 dpi) | 1086 × 636 | Registration with the artwork, coverage, Plate view, proof panels | VERIFIED grid |
| Production plate | supplier's resolution | — | Foil die and UV screen | **Pending supplier** (format, resolution, DPI, bitmap or vector) |
| 3D finish mask (BC-4, not BC-3) | 20 px/mm (lab contract) | 1839 × 1077 | 3D display only: lab handoff §3, **R = foil, G = spot UV**, linear, trim + bleed | Lab look-dev contract, not a production spec |

- **In-app encoding** (on screen and in proof panels; not a production file format):
  - black = finish, white = none;
  - thresholded to pure 0/255.
  - Any downloadable plate file waits for U6 and the supplier's format.

### 7.2 Rendering a mask (`Artwork` mode `mask`)
- **Pass:** a dedicated off-screen pass, reusing the proof's off-screen stages (`proof-render.tsx`), which already wait for fonts and images.
- **Order:** elements are drawn bottom to top, **hidden elements skipped**, background skipped:
  1. an element **with the finish** is drawn in its own shape (glyphs, fill and stroke, the image's alpha) with `source-over`;
  2. an element **without the finish** that sits **above** a finished one is drawn with `destination-out`. It **knocks out** the finish wherever it covers it. This handles the catalogue photo's white pictograms on foil badges, and normal text over a foil swoosh.
- **Threshold:** alpha ≥ 50 % → plate. This decides anti-aliased edges, opacity below 100 % and semi-transparent image pixels.
- **Clip:** to the bleed box, like the artwork.
- **Flood offers** (D3, D4) produce a full plate for the side. Whether the flood runs to the bleed edge or stops at the trim is a supplier question (U5); it is one data value.
- **Not offered:** a finish not offered for the product or side produces **no** plate.
- **CMYK plate** (`Artwork` mode `ink`): foil elements are **knocked out** (left out), so the foil lands on bare stock (**D6, PROVISIONAL, pending printer confirmation**). It is a single switch in the finish data, so the printer's answer needs no code change. Spot UV elements stay in the CMYK plate; the varnish goes on top.
- **Knockouts by elements above** (rule 2) keep the plate matching what the customer sees on screen. They are proposed, not yet decided (U10).

### 7.3 Where masks go
- **Proof (PNG and PDF):**
  - each side's panel is followed by its finish plate panels ("Front · Gold foil plate");
  - the footer adds "Gold foil on the front: 3 elements, 6.2 % of the card";
  - the proof layout scales as today. The page grows with the extra panels, within `PROOF_MAX_PIXELS`.
- **Review → Print check view:** the same plates, with the Plate chip.
- **Production handoff:** print files are server-side in Phase 6 (VERIFIED, `export.ts` comment). Masks are **derived and deterministic**, so the server renders them from the approved document with the same `Artwork` code (a headless browser). **No mask files are stored with designs** (D8).
  - BC-3 ships the generator, with tests, and the plates in the proof. It also ships a typed `finishPlates(document, side, scale)` API that Phase 6 calls.
  - If the owner wants printable plate files before Phase 6, a "Download finish plates" link in the proof section (owner or admin only) is a small addition (U6). Any such file is labelled provisional until the supplier's format is known.

---

## 8. Print Check, warnings and approval (PROPOSED)

**No production limit is invented** (owner).
- **Supplier values:** they live in one data file, `finish-specs.json`. Every production value ships as **`null`** with the source "pending supplier confirmation":
  - minimum line width and gap (foil and UV);
  - minimum text size;
  - maximum coverage;
  - Spot UV limits;
  - distance from trim;
  - registration tolerance.
- **Measured checks:** a check whose value is `null` is **dormant**. In its place the customer sees one **provisional advice** line, clearly labelled and without numbers (below). When the supplier confirms a value, filling it in switches the measured check on. The measuring code is built and unit-tested with test-only fixture values, which are never shipped as product values.

| Check (new `IssueKind`) | Level | Rule | Status in BC-3 |
|---|---|---|---|
| `finish-missing` | **serious** | A foil product with **no** foil element (D7). For Spot UV "Logo only" and Spot Gloss with nothing marked, see U2. | Active; **blocks approval for foil** (D7) |
| `finish-provisional-advice` | notice | One per side with a finish: "**Provisional:** very fine lines, small text and finishes close to the edge may not stamp or coat cleanly. Your printer will confirm the limits before production." | Active, labelled provisional |
| `finish-photo` | warning | Finish on an uploaded photo (JPEG, or an image with no transparent pixels): "The whole picture will be foiled as a solid block." | Active; block or warn is U4 |
| `finish-transparency` | notice | Finish on an element with opacity < 100 % or soft edges: "Foil can't be partly transparent: it will be solid where the element is at least half visible." (the plate threshold, §7.2; not a supplier limit) | Active |
| `finish-covered` | notice | A finished element fully covered by elements above it (empty plate) | Active |
| `finish-not-printed` | warning | A finish the product, option or side doesn't offer (e.g. foil on the back, D5): "Prints in normal ink" | Active; handling is U8 |
| `finish-thin-line` | warning | Plate parts thinner than the supplier minimum (morphological opening on a mask at a resolution chosen from that minimum; each mapped back to its element) | **Dormant** until the supplier's value |
| `finish-narrow-gap` | warning | Gaps narrower than the supplier minimum (closing) | **Dormant** |
| `finish-small-text` | warning | Finished text under the supplier's minimum size | **Dormant** |
| `finish-near-trim` | warning | Finish closer to the trim than the supplier's tolerance | **Dormant** |
| `finish-coverage-high` | notice | Plate coverage above the supplier's maximum | **Dormant** |

- **Coverage:** per side and per finish, shown in Print Check and the proof as information ("6.2 % of the card"), with **no** limit attached until the supplier gives one. It is counted over the trim box on the print-grid plate.
- **Approval:** one new blocker, `finish-missing`, for **foil products** (D7): "Choose what to print in gold foil before approving."
  - Spot UV "Logo only" and Spot Gloss with nothing marked: U2.
  - Every other finish issue stays advisory, like today's print warnings.
- **Performance:** checks run on demand, when Print Check or Review opens, never while dragging. The dormant measured checks run off the main thread if they prove slow once enabled.

---

## 9. Preview and proof (PROPOSED)

- **2D Preview** (`preview-canvas.tsx`): uses `Artwork` mode `print` (the finish look), plus a legend under the preview: "Gold foil · 3 elements on the front". The Finishes chip switches Look / Plate here too.
- **3D Preview:** unchanged in BC-3. The foil, Spot UV and spot-gloss cards stay 2D-only with their notices. BC-4 adds the 3D finish using §7.1's 20 px/mm packed mask.
- **Review:** the summary lists the finish ("Gold foil, front: 3 elements"), and the print-area view shows the plates.
- **Proof:** plates and coverage (§7.3). The footer keeps "This is a proof, not a print-ready file", plus "Foil colour on screen is approximate" and "Ink is left out under foil (provisional, pending printer confirmation)" (D6).

---

## 10. Test plan (PROPOSED)

### 10.1 Unit (Vitest)
- **Schema:**
  - v3 → v4 migration is the identity;
  - a v4 design with a finish round-trips;
  - unknown kinds and extra keys are rejected;
  - an "old client" simulation (v3 parser on v4) refuses rather than strips.
- **Fingerprint:**
  - a v3 approved design stays `approved` after migration;
  - add then remove a finish → same fingerprint;
  - a finish changes it.
- **Rules:**
  - every Foil (16), Spot UV (12) and Premium Matte (8) variant maps to its offer, with the sides of D5 (front only for foil and spot gloss) and the floods of D3/D4;
  - every other catalogue product → `[]`;
  - labels come from catalogue keys;
  - **SKU and price resolution are unchanged** for all of them.
- **Commands:**
  - set and clear on one or many elements is one undo step;
  - locked elements refuse;
  - duplicate, copy front→back and resize keep the finish;
  - hidden elements are excluded from plates.
- **Mask maths (pure):** threshold, coverage %; opening and closing on synthetic bitmaps with **test-only fixture limits** (a line narrower than the fixture fails, a wider one passes).
- **Specs file:**
  - every production value in `finish-specs.json` is `null` with a "pending supplier" source;
  - a `null` value keeps its check dormant;
  - the provisional advice is shown instead, labelled "Provisional".
- **Print checks:** each active kind with fixtures; no new issue on any non-finish product.

### 10.2 Component (Testing Library, in the full Studio)
- **Visibility:**
  - the Print finish section appears only on Foil, Spot UV "Logo only" and Premium Matte spot gloss;
  - **on the back only where allowed** (none for foil and spot gloss, D5; Spot UV per U1);
  - absent on all 13 BC-1/BC-2 cards, Premium Matte soft-touch, Raised Foil and Diamond;
  - flood options show the notice and no control.
- **Labels:** they follow Foil Colour ("Silver foil" for the silver variant).
- **Multi-select:** mixed caption; applying is one undo step.
- **Other surfaces:** layers badge and accessible name; banner; flood notice; "not printed on this side".
- **Approval:** the foil blocker appears with no foil marked and clears when one element is foiled (D7).
- **Undo/redo and autosave:** a finish change marks the design unsaved, saves, and survives reload.

### 10.3 Browser (Playwright, production build, desktop project with widths set per test)
- **Foil card journey:**
  1. add a heading, a rule (line) and a circle badge with white text above it;
  2. mark the heading, rule and circle as Gold foil;
  3. check that the **mask pixels**: are black inside the heading's glyph box, the rule and the circle, are **white where the white text knocks out** the circle, and are white everywhere else;
  4. check the **registration:** mask edges against the artwork export, pixel-exact on the print grid;
  5. check the **CMYK plate** has no ink under the foil (D6);
  6. check that on the Back side the control is absent and a copied foil element reports "not printed";
  7. undo/redo, reload, proof PNG contains the plate panel and the provisional footer.
- **Spot UV Logo only and Premium Matte spot gloss:** the plate is correct, and the CMYK artwork is unchanged (spot UV doesn't knock out ink).
- **Flood placement:** Front full coverage gives a full front plate and nothing on the back (D3); Front & back gives full plates on both sides (D4). In both cases the notice shows and there is no element control.
- **Provisional advice** shows, labelled, on every side with a finish. No measured limit fires while the specs are `null`.
- **Widths 1440 / 1280 / 820 / 390 / 360:** control reachable (sidebar or sheet), toolbar toggle, no sideways scroll, axe clean, no console errors.
- **Regressions:**
  - existing proofs for finish-free designs are **pixel-identical** to `a827f55` (the BC-2 comparison method: build the base commit in a temporary worktree and diff the proofs);
  - all existing Studio, card, mug, drinkware, umbrella and packaging specs stay green.

---

## 11. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| **Schema bump invalidates approvals** | Every approved design and cart item would need re-approval | §5.4: fingerprint the lowest schema that expresses the design; tested with a stored v3 approval |
| **Raster masks vs vector plates** | Foil die makers often want vector art; print-grid rasters step on fine type | Production format is supplier-pending. The generator scales to any resolution, and Phase 6 can emit vector (text and shapes are vectors in the document) from the same model. |
| **Browser text rendering differs** | A mask made in one browser may differ by a pixel from the server's | Production plates are made server-side from the document (§7.3); customer-side plates are for checking and proofing |
| **Supplier rules unknown** | Customers may submit lines, text or coverage the printer can't make | No invented limits. Labelled provisional advice now, measured checks switched on by data when the supplier answers. The printer's own pre-press check remains the safety net. |
| **Foil on photos** | Customers foil a JPEG → a solid foil rectangle | Inline warning; block or warn is U4 |
| **Ink under foil** | If the printer expects ink under foil, a knocked-out CMYK plate is wrong | D6 default, labelled provisional; a single switch in the finish data |
| **Back-side finishes** | A customer copies a foiled logo to the back and expects foil there | Control hidden on the back; "prints in normal ink" warning and badge (U8) |
| **Mixed foils expected by customers** | The brief lists Gold and Silver | The catalogue sells one colour per order. UI labels follow the order, and a change of Foil Colour relabels all foil at once without touching artwork. |
| **Holographic look** | No sample; a 2D sheen is a guess | Labelled approximate; same as BC-4's 3D risk |
| **Performance on phones** | High-resolution plates are large (a 4× plate is 11 MP) | Plates generated only for Plate view, the proof or a download, one at a time and freed after use |
| **Shared `Artwork` change** | The editor, preview, proof and 3D textures all use it | New modes are opt-in props; default mode output must be pixel-identical (regression test above) |

---

## 12. Decisions: resolved and unresolved

### 12.1 Resolved by the owner (see §0)

| Earlier question | Answer |
|---|---|
| Mixed foils | D1: one foil colour per order |
| Spot UV Placement meaning | D2 (Logo only = marked elements), D3 (whole front), D4 (both whole sides) |
| Back-side foil and spot gloss | D5: front only until the supplier confirms |
| Ink under foil | D6: knocked out by default, provisional |
| Block a foil design with no foil | D7: yes |
| Stored masks | D8: none; generated from the artwork |
| Raised Foil | Eligibility: no finish controls |
| Base | D10: `a827f55` |

### 12.2 Owner decisions before implementation (all answered: see §0.1)

Kept as asked, for the record. The owner's answers (U1–U11) are in §0.1; the build follows them, not the proposals where they differ.

| # | Question | Why it is open | Proposal |
|---|---|---|---|
| **U1** | **Spot UV "Logo only": which sides may customers mark?** | D5 covers foil and spot gloss only; D2 doesn't say which sides. | Front only, consistent with D5, until the supplier confirms. |
| **U2** | **Approval with nothing marked for Spot UV "Logo only" or Premium Matte "Spot Gloss"**: block, like foil (D7), or only warn? | D7 covers foil products only. | Block, as for foil: the order pays for a finish the design doesn't use. |
| **U3** | **Measured production checks before the supplier answers:** keep them dormant (labelled provisional advice only, no numbers), or use interim numbers the owner approves, each labelled "provisional"? | The owner forbade invented specifications but asked for provisional warnings. Both readings fit. | Dormant, with labelled advice only (§8). Any interim number needs the owner's explicit value. |
| **U4** | **Finish on a photo or an image without transparency**: block approval or warn? | Not covered. | Warn (inline and in Print Check). |
| **U5** | **Flood Spot UV extent** (D3, D4): to the bleed edge or to the trim? | A production detail (supplier); affects only the flood plate. | Ask the supplier. The value is one data setting, and the build waits for it or a stated interim. |
| **U6** | **Plate files before Phase 6:** add an owner/admin "Download finish plates" link now (print-grid PNG, labelled provisional), or proof panels only? | Not covered; the production format is supplier-pending. | Proof panels only in BC-3. Add downloads when the supplier's format is known. |
| **U7** | **Extras:** foil-ready templates; a keyboard shortcut for the finish toggle. | Not covered. | Neither in BC-3. |
| **U8** | **A finish where it isn't offered** (e.g. a foiled element copied to the back, D5): keep it and print it as normal ink with a warning, remove the finish, or block approval? | Not covered. Affects back sides and option changes. | Keep it non-destructively, print as normal ink, warn and badge it (§4, §8). |
| **U9** | **Branch:** a new branch `feat/business-cards-bc3-finishes` created from `a827f55`, or more commits on `feat/business-cards-3d-bc2`? | D10 fixes the base commit, not the branch. | New branch from `a827f55`. |
| **U10** | **Knockouts:** should a normal element placed **above** a foil or spot UV element cut the finish out (the catalogue photo's paper-coloured icons on foil badges)? | A design rule, not covered. Without it the finish would cover whatever sits on top. | Yes, knock out, so the plate matches the screen. |
| **U11** | **On-screen foil colours:** use the card lab's foil colours (flagged `assumption` in the lab), labelled "approximate", for the 2D foil look? | Earlier phases avoided invented colours; these are lab look-dev values, not supplier data. | Yes, labelled approximate. Holographic shows a generic sheen, also labelled approximate. |

### 12.3 Supplier confirmations (tracked; not blocking implementation)
Each value is shown as provisional, or kept dormant, until the supplier answers:
- minimum foil and Spot UV line width and gap;
- minimum text size;
- maximum coverage;
- Spot UV production limits;
- distance from trim and registration tolerance;
- plate format, resolution and DPI (bitmap or vector; black = finish?);
- back-side foil, spot gloss and Spot UV support (D5, U1);
- ink under foil (D6);
- flood extent (U5).

---

## 13. Implementation order (after explicit implementation approval and answers to §12.2)

| Step | Work | Touches |
|---|---|---|
| 1 | Schema v4 (`finish`), migration, validator, fingerprint compatibility, commands | `schema/*`, `persistence/fingerprint.ts`, `commands/elements.ts`, store |
| 2 | `finish-rules.ts` (D1–D5 table) + `finish-specs.json` (every production value `null`, "pending supplier"; knock-out switch D6) | new `features/studio/finishes/` |
| 3 | Print finish section, multi-select section, toolbar toggle, layers badge, banners | `inspector/*`, `shell/inspector.tsx`, `canvas/selection-toolbar.tsx`, `shell/canvas-workspace.tsx` |
| 4 | `Artwork` modes `print` (look) / `ink` / `mask`, Finishes chip | `canvas/artwork.tsx`, `canvas/drawing.ts` |
| 5 | Plate generator (print grid, `scale` parameter, threshold), coverage, provisional advice, dormant measured checks, new `IssueKind`s, foil approval blocker (D7) | `preflight/*`, `approval/approval.ts`, new `finishes/plates.ts` |
| 6 | Proof plates and footer, Review summary, Preview legend | `preflight/proof-*`, `approval/review-dialog.tsx`, `preview/*` |
| 7 | Tests (§10), visual QA screenshots at five widths, full checks | `e2e/studio-finishes.spec.ts` and unit and component tests |

**Out of scope:**
- 3D finishes (BC-4);
- catalogue, SKU, price or quantity changes;
- BC-1 and BC-2 behaviour;
- non-card products;
- Mug, Drinkware, Umbrella and Packaging Boxes;
- the homepage;
- installing packages.

One commit (or one per step, as the owner prefers). No push or merge without the owner's say-so.

---

## 14. As built (BC-3)

### 14.1 Files
| Area | Files |
|---|---|
| Schema v4, migration 3 → 4 (identity), validator | `schema/types.ts`, `schema/validate.ts` |
| Fingerprint compatibility (§5.4) | `persistence/fingerprint.ts` (`fingerprintVersion`) |
| Command and store action (one undo step, locked layers skipped) | `commands/elements.ts` (`setElementFinish`), `store/create-store.ts` (`setFinish`) |
| Offers (D1–D5, U1), finish data (U3, U5, U11, D6) | `finishes/finish-rules.ts`, `finishes/finish-data.json` |
| Drawing decisions (look, plate, ink; U8, U10, D6) | `finishes/finish-render.ts`, `canvas/artwork.tsx` (opt-in `finish` prop) |
| Wording, design summary, Print Check, proof | `finishes/finish-summary.ts`, `finishes/finish-checks.ts`, `finishes/finish-proof.ts`, `preflight/print-checks.ts`, `preflight/proof-*.ts(x)`, `approval/approval.ts` |
| Plate maths (threshold, coverage; dormant thin-line and gap checks) | `finishes/plate-maths.ts` |
| UI | `finishes/print-finish-section.tsx` (Print finish section and toolbar toggle), `finishes/finish-view-control.tsx` (Look / Plate / Ink), `inspector/properties-panel.tsx`, `shell/inspector.tsx` (several selected), `inspector/layers-panel.tsx` (badge and name), `canvas/selection-toolbar.tsx`, `shell/canvas-workspace.tsx` (reminder, flood notice, view), `canvas/viewport-store.ts` (`finishView`, view state), `preview/*` (look and legend) |
| Tests | `finishes/finishes.test.ts`, `finishes/finish-design.test.ts`, `finishes/finish-ui.test.tsx`, `e2e/studio-finishes.spec.ts`; schema-version expectations updated in four existing tests |

### 14.2 Differences from the plan
- **Finishes view is Look / Plate / Ink** (the plan said Look / Plate / Off). Ink shows the ink plate, with the provisional knock-out under foil (D6); without foil it is the plain artwork, which is what "Off" would have shown.
- **On-screen and proof plates keep anti-aliased edges.** Coverage is counted with the 50 % threshold (`plateFromRgba`, `plateCanvasCoverage`); no thresholded plate file is produced (U6).
- **No `finishPlates(document, side, scale)` export yet.** Plates are drawn by the same `Artwork` code (`finish.view = 'plate'`) that Phase 6 can render server-side; a production plate generator waits for the supplier's format, resolution and DPI (U6, §12.3).
- **`finish-covered` (a finish fully hidden by artwork above it) is not built:** it needs a rendered plate per element. The plate view and proof plate show it.
- **Measured checks:** the maths (`thinPixels`, `narrowGapPixels`, `plateCoverage`) and the switch (`activeMeasuredChecks`) are built and unit-tested with test-only fixture limits, but are not yet wired to a rendered plate in Print Check. With every supplier value `null` (U3) they would not run anyway; wiring them is part of switching a value on.
- **Photo detection (U4) is JPEG uploads only.** Other uploads (PNG, WebP, GIF, SVG) can't be classified as transparent or not without decoding them; they get no photo warning.
- **The flood plate fills the trim and hatches the bleed band** instead of choosing an extent (U5).
- **A coated side that is empty** gets no Print Check advice and no proof panel: empty sides are left out of checks and proofs, as before BC-3.
- **Not added:** the Product options line ("Finish: Gold foil (2 elements on the front)"), finish looks in the Preview's side thumbnails and in Review's print-area view. The Preview's flat view shows the look and a legend line ("Gold foil on the front: 2 elements · Foil colour on screen is approximate").
- **The Finishes view note is short** ("No ink under foil (provisional).") so the footer never changes height; Print Check, the proof and the plan carry the full wording ("pending printer confirmation").

### 14.3 Unchanged (verified)
- Every product without a finish offer: no finish UI, no new Print Check issue, no new approval rule (unit and component tests over the whole catalogue; browser test for Raised Foil, Diamond, Classic and soft-touch Premium Matte).
- Finish-free designs: the same fingerprint as before (an approval made at `a827f55` still reads approved).
- Pixels against `a827f55` (production builds compared in a temporary worktree, sample design, 1440 × 900): the editor canvas and the downloaded proof are identical for Classic, Extra Thick, soft-touch Premium Matte, Raised Foil, a photo mug, two bottles and a golf umbrella. For Foil, Spot UV Logo Only and Spot Gloss Premium Matte with nothing marked, the only differences are the intended ones: the editor canvas is shorter by the new "Finishes" footer control, and the proof's Print check line counts the new "nothing marked yet" warning; no finish panel or finish line is added until something is marked.
- Catalogue, SKUs and prices: read only (a test resolves every Foil, Spot UV and Premium Matte variant's SKU and price unchanged).
- 3D previews, Mug, Drinkware, Umbrella, Packaging Boxes, homepage, backend and checkout: not touched.

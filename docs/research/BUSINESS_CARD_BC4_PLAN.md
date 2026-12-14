# BC-4 — 3D Finish Preview: audit and implementation plan

Status: **IMPLEMENTED (BC-4), awaiting owner review.** §1–§14 are the approved audit and plan as
written before implementation; §15 records the owner's decisions and §16 what was built, measured
and where it differs from the plan.

Starting point: `365d998` (BC-3), on `feat/business-cards-bc3-finishes`, working tree clean.
BC-1 `bdc7689`, BC-2 `a827f55`. Built on `feat/business-cards-bc4-finish-3d`.

Labels used below: **VERIFIED** = read in the code, data or lab files at `365d998`;
**PROPOSED** = this plan; **DECISION** = needs the owner (§12).

---

## 1. Summary

BC-4 shows BC-3's finishes on the 3D business card: gold, silver, rose-gold and holographic foil,
Spot UV (logo only, front full coverage, front & back) and Premium Matte spot gloss.

- **One source of truth.** The 3D card reads the same finish offers (`finishOffers`) and the same
  per-element finish marks (`element.finish`) as the editor, and builds its masks by drawing BC-3's
  own **plate view** (`sideFinishDraw`, `Artwork finish={{ view: 'plate' }}`) at the 3D texture's
  pixel grid. There is no second selection system and nothing new is stored (D8).
- **Materials follow the card lab's web contract** (WEB-HANDOFF.md §4): foil = metal in the
  foil colour at the lab roughness; Spot UV = clear coat at roughness 0.03 over the matte card;
  holographic = thin-film iridescence on a 0.95 grey metal.
- **Foil is a separate layer, not a change to the paper material** (§5.2). The card's paper is
  calibrated with a dimmed environment (BC-1, `ENVIRONMENT_INTENSITY = 0.6`); three.js applies one
  environment strength per material, so foil drawn by the paper material would be dimmed too. A
  thin foil layer over the front cap gets its own light, and the paper stays pixel-identical.
- **Finish-free cards stay pixel-identical** to BC-3 in 3D (no new maps, layers or lights unless a
  side has a finish).
- **No new packages, no new asset files, no network requests.** Everything is generated in the
  browser inside the existing lazy `card-3d-preview` chunk.
- **What changes in BC-1 behaviour (by design, needs acknowledgement — DECISION F9):** Foil and
  Spot UV business cards gain the 2D | 3D choice, and Premium Matte "Matte + Spot Gloss" stops
  falling back to 2D. The BC-1 tests that assert the opposite are updated (listed in §10.2). Raised Foil, Diamond
  and every other card keep exactly their BC-1/BC-2 behaviour.

---

## 2. Audit findings (VERIFIED)

### 2.1 BC-3 masks

| Item | Where | Finding |
|---|---|---|
| Offers | `finishes/finish-rules.ts` `finishOffers(product, config)` | By catalogue value key. Foil → front, elements. `uv-logo` → front, elements. `uv-front-full` → flood, front. `uv-both-sides` → flood, front + back. `lam-spot-gloss` → front, elements. Everything else → none |
| Marks | `schema/types.ts` `BaseElement.finish?: { kind }` | Schema v4. Kept when unsupported; prints as ink (U8) |
| Plate rule | `finishes/finish-render.ts` `sideFinishDraw(surface, { view: 'plate' })` | White background; from the first printed finish element up: printed → black, other artwork at ≥ 50 % opacity → white (U10 knock-out); below the first → skipped. Flood: trim black, bleed hatched (U5) |
| Ink rule | same, `view: 'ink'` | Printed foil elements → paper when `inkUnderFoil.knockOut` (provisional, D6). Spot UV ink unchanged |
| Drawing | `canvas/artwork.tsx` `Artwork finish=…` | Konva; images are tinted in their own alpha (`tintImage`); plate is anti-aliased at element edges |
| Foil colours | `finishes/finish-data.json` `foils.*.rgbLinear` | Identical to the lab's `card-presets.json` `foils.*.rgb` (gold 1/0.766/0.336, silver 0.972/0.96/0.915, rose 0.98/0.7/0.6, holo 0.95 grey); all `approximate: true` (U11) |
| Proof | `finishes/finish-proof.ts` | Plate panels already rendered from the same rule; coverage measured from pixels |

**Consequence:** a 3D mask that is the plate view drawn at the 3D texture size *is* BC-3's mask,
knock-outs, opacity threshold, U8 and flood behaviour included. Nothing has to be re-derived.

### 2.2 The 3D card (BC-1, BC-2)

| Item | Where | Finding |
|---|---|---|
| Eligibility | `preview-3d/card-model.ts` `CARD_3D_PRODUCTS` | 13 products. **Foil and Spot UV are absent** (no 2D \| 3D toggle at all). Premium Matte `lam-spot-gloss` is `unsupported` ("doesn't show spot gloss yet" → 2D). Raised Foil absent |
| Products' fit | `public/api/v1/studio/business-card-{foil,spot-uv}.json` | `visiting-card`, rectangle trim, front + back, 1050 × 600 px at 300 dpi: `card3DSupport` would accept them |
| Geometry | `card-geometry.ts` | One mesh, groups 0 Front / 1 Back / 2 Edge. `uv` = artwork (trim box, `flipY = false`, back mirrored in u, head-to-head). `uv1` substrate (100 mm), `uv2` edge strip |
| Artwork → texture | `scene-kit.tsx` `ArtworkTexture` | Draws `Artwork clip="trim" blank="none"` (no finish prop) on an off-screen stage, reads it back with `stage.toCanvas` at `cardTextureWidth` = **1600 px long edge (≈ 18 px/mm)**, on every Konva redraw (rAF-throttled) |
| Face material | `card-3d-preview.tsx` `CardModel` | One `MeshPhysicalMaterial` per face (`AP_Front`, `AP_Back`, `AP_Edge`), dithered. Map = substrate colour + artwork, then the finish's HSV colour response on the CPU (`getImageData`). Scalars from `card-model.json` finishes (roughness, clearcoat, sheen). Linen: normal map on `uv1` |
| Light | `scene-kit.tsx` `StudioLighting` + card | `RoomEnvironment` through PMREM (generated, no file) as `scene.environment`, one directional light 0.6, `NeutralToneMapping`. The card sets `scene.environmentIntensity = 0.6` (measured so paper colours match the design) |
| Renderer | `scene-kit.tsx` `Preview3DShell` | R3F 9.8.2, three 0.187.0, `frameloop="demand"`, `dpr [1, 2]`, `powerPreference: 'low-power'`, antialias, context-loss → `onError` → 2D |
| Lazy loading | `renderer-3d.ts` | `card-3d-preview` chunk 9.7 KB (4.3 KB gz); shared three.js chunk 947 KB (247 KB gz). Loaded the first time 3D is chosen |
| Fallback | `preview-3d.tsx`, `support.ts`, preview dialog | No WebGL → "isn't available on this device" (2D). Chunk or drawing fails / context lost → "couldn't be loaded" (2D). Unsupported option → its message (2D). Design, approval and cart never depend on 3D |

### 2.3 three.js facts that shape the design (VERIFIED in `node_modules/three@0.187.0`)

- **Environment strength is per material.** `WebGLRenderer` sets `envMapIntensity =
  scene.environmentIntensity` for every standard/physical material whose own `envMap` is null. A
  material with its own `envMap` uses its own `envMapIntensity` and `envMapRotation`.
- **Map channels:** `roughnessMap` .g, `metalnessMap` .b, `clearcoatMap` .r,
  `clearcoatRoughnessMap` .g, `iridescenceMap` .r, `iridescenceThicknessMap` .g, `sheenColorMap`
  .rgb, `alphaMap` .g. Each map takes its own `channel` (uv set).
- **WebGL 2 only** since r163 (`WebGLRenderer` throws on WebGL 1). `support.ts` probes `webgl2 ??
  webgl`, so a WebGL 1-only browser passes the probe and then fails in the renderer → the "couldn't
  be loaded" message instead of "isn't available on this device". Pre-existing (BC-1/M7); see F10.
- Iridescence, clearcoat, sheen and alpha maps are core `MeshPhysicalMaterial` features: no
  extension, no added bundle size (shader variants are compiled on first use).

### 2.4 Card lab references (VERIFIED, read-only)

`aaraprint-3d-lab/business-cards/card-parametric/` — `WEB-HANDOFF.md` v1.1, `card-presets.json`
(schema 0.4), reference GLBs `card_lux-gold-raised-softtouch.glb`, `card_lux-holo-softtouch.glb`,
`card_stock-linen-gold.glb`, renders `06_foil_spotuv_overview.png`, `07_light_sweep_gold_softtouch.png`.

| Lab value | Content | Status in lab |
|---|---|---|
| `foils.gold/silver/rose_gold.roughness` | 0.16 / 0.14 / 0.16 | `assumption: true` |
| `foils.holographic` | rgb 0.95 grey, roughness 0.10; three.js: `iridescence 1`, `iridescenceIOR 1.3`, thickness range 250–600 nm | `assumption: true`, "real holo is a diffraction grating" |
| `foils.*.deboss_mm` | 0.03 | assumption |
| `spot_uv.flat` / `.raised` | roughness 0.03; height 0 / 0.05 mm | assumption |
| Spot UV colour response | map in spot areas × saturation 1.08, value 0.95 ("wet look") | lab contract §4 |
| Clear coat | `clearcoat = max(coat, spotMask)`; `clearcoatRoughness = mix(coat_roughness, 0.03, spotMask)` | lab contract §4 |
| Masks | linear, R foil, G spot UV, same size as artwork; **≥ 20 px/mm for close-ups** | §3 |
| Lighting | foil / gloss "read" only when a highlight passes; key light large, soft, above and slightly behind the viewer; "metal foil with no environment renders almost black"; "gold tone-maps toward cream under strong highlights" | §4, §8 |
| Textures | KTX2 not produced (needs an encoder that is not installed) | §9 |

None of these is a supplier value. BC-4 uses them as look-dev values, labelled approximate, as
BC-1 did for stocks and laminations.

### 2.5 Catalogue copy for the eligible products (VERIFIED, unchanged)

| Product | Copy | 3D base look (DECISION) |
|---|---|---|
| Foil Business Cards | "Metallic foil stamping in gold, silver or rose gold over premium matte stock." Options: Gold, Silver, Rose Gold, Holographic | F1 |
| Spot UV Visiting Cards | "Matte card stock with a **raised**, glossy Spot UV coating" | F2, F4 |
| Premium Matte | "440gsm … velvety soft-touch matte laminate on both sides." Lamination: "Soft-touch Matte" / "**Matte + Spot Gloss**" | F3 |
| Raised Foil | Same copy as Foil | Not in BC-3's eligibility → stays without 3D (F11) |

---

## 3. Architecture (PROPOSED)

```
Preview dialog ──(product, configuration)──▶ product-3d.ts cardModel.state()
                                              └─ card-model.ts cardAppearance()  ← adds Foil, Spot UV, spot gloss looks
                                                  └─ finishes: finishOffers(product, config)   (BC-3, unchanged)
Preview3DSlot ─▶ card-3d-preview.tsx (lazy chunk)
   ├─ ArtworkTexture  view 'ink'   (per side with a finish offer)   ─▶ art canvas   (map)
   ├─ ArtworkTexture  view 'plate' (per side whose plate has marks) ─▶ plate canvas (mask)
   ├─ card-finish-3d.ts (pure): which side gets what  → FinishLayerPlan
   ├─ card-finish-bake.ts (pure, typed arrays): mask, wet-look, relief
   └─ CardModel
        ├─ AP_Front / AP_Back  paper (BC-1, unchanged values) + spot coat maps when planned
        ├─ AP_Edge             (BC-2, unchanged)
        └─ AP_Foil             foil layer over the front cap only when planned
```

### 3.1 Data flow

1. `cardAppearance(product, configuration)` (pure, `card-model.ts`) returns, besides today's
   fields, `finishes: FinishOffer[]` from BC-3's `finishOffers` — the same call the editor,
   Print Check, approval and proof use. Foil / Spot UV / spot-gloss get a base look (§6, DECISIONS
   F1–F3) instead of "unsupported".
2. `cardFinishPlan(surfaces, offers)` (pure, new `card-finish-3d.ts`) decides per side, using
   BC-3's `sideFinish` / `floodOfferFor` / `finishPrinted`:
   - `none` — no offer on this side, or nothing printed (U8 marks on an unsupported side print as
     ink, exactly as in 2D);
   - `flood` — a whole-side coat (`uv-front-full` front; `uv-both-sides` front and back): scalar
     material values, **no mask texture**;
   - `elements` — foil or spot UV/gloss on marked elements: a mask texture from the plate view.
3. For a side with a finish offer, `ArtworkTexture` draws the **ink view**
   (`finish={{ view: 'ink', offers }}`) instead of the plain artwork, so ink is left out under foil
   exactly as the editor's Ink view and the proof say (D6, provisional). For Spot UV and spot gloss
   the ink view equals the plain artwork.
4. For an `elements` side, a second `ArtworkTexture` draws the **plate view** with the same
   stage transform and the same `textureWidth`, so its pixels line up 1 : 1 with the art canvas and
   with the face's `uv`. The geometry already mirrors the back's `uv`; the mask uses the same `uv`,
   so front/back orientation needs no extra handling.
5. `CardModel` builds the textures and materials (§5), disposes them when the plan or the design
   changes, and reports what it drew in `data-*` attributes for tests (§10.3).

### 3.2 Files (PROPOSED)

| File | Change | Shared with other products? |
|---|---|---|
| `preview-3d/card-model.ts` | Add `business-card-foil`, `business-card-spot-uv` rules; replace `lam-spot-gloss` "unsupported" with its look; `CardAppearance.finishes` | Card only |
| `assets/3d/business-cards/card-model.json` | New `finishLayers` section (lab values + sources, §6.3); `modelVersion` 1.1.0 → 1.2.0 | Card only |
| `preview-3d/card-finish-3d.ts` (new) | Pure plan + material parameters from data | Card only |
| `preview-3d/card-finish-bake.ts` (new) | Pure pixel maths on typed arrays: plate → mask, wet-look mix, height → normal | Card only |
| `preview-3d/card-3d-preview.tsx` | Ink/plate stages, mask textures, spot coat on the face material, foil layer, data attributes, footer text | Card only (lazy chunk) |
| `preview-3d/scene-kit.tsx` | `ArtworkTexture` gains an optional `finish?: ArtworkFinish` and an optional `key suffix` for the canvas id. **Default = today's exact output** | Mug, bottle, umbrella use it unchanged |
| `preview-3d/product-3d.ts` | Card description adds the finish ("…, gold foil (approximate)") | Card only |
| `preview/preview-dialog.tsx` | Show BC-3's finish legend in 3D too (today `!threeD`) | Card only by data |
| Tests | §10 | — |

No change to `finishes/*` (BC-3), the schema, persistence, approval, Print Check, proof, catalogue,
SKUs, prices, mug, drinkware, umbrella or packaging code.

---

## 4. Mask mapping (PROPOSED)

### 4.1 Which surface

| Finish | Front cap | Back cap | Edge |
|---|---|---|---|
| Foil (any colour) | elements mask | never (D5) — marks there print as ink (U8) | never |
| Spot UV Logo only | elements mask | never (U1) | never |
| Spot UV Front full coverage | flood | — | never |
| Spot UV Front & back | flood | flood (D4) | never (the edge keeps BC-2's strip) |
| Premium Matte spot gloss | elements mask | never (D5) | never |

The 3D card is the trim (no bleed), so the U5 question (does a flood coat run into the bleed?)
does not change anything drawn in 3D. The hatched bleed band of the 2D plate is outside the
3D texture's area.

### 4.2 From plate canvas to mask

- Plate canvas: black = finish on white, anti-aliased, sRGB 8-bit. Mask value
  `m = 1 − luminance` per pixel (exactly the proof's `onWhite` measure, kept fractional so edges
  stay smooth; the 50 % threshold is BC-3's *element* rule and is already applied by the plate).
- Stored as one RGBA `DataTexture`, linear (`NoColorSpace`), `m` in R, G and B, alpha 1, so the same
  texture can feed `clearcoatMap` (.r), `alphaMap` (.g) and `metalnessMap` (.b) without repacking.
  `flipY = false`, `channel = 0` (`uv`), mipmaps on, anisotropy as the art texture.
- An empty plate (all `m = 0`) never creates a texture: the plan already says `none`.
- If the plate canvas cannot be produced (read-back fails), the side cannot show its finish:
  **DECISION F7** (recommended: stay on 2D with a message, never a 3D card without its finish).

### 4.3 Resolution

| | Art texture today | Mask (PROPOSED) |
|---|---|---|
| Long edge | 1600 px | 1600 px, same grid as the art (required for 1 : 1 registration) |
| Density, 88.9 mm card | ≈ 18 px/mm | ≈ 18 px/mm |
| Lab recommendation | 10 px/mm default view, 20 px/mm close-up | below 20 px/mm only in Edge view close-ups |

Raising both art and mask to 2048 (≈ 23 px/mm) is possible but changes every BC-1 card's texture
(and its pixels). Not proposed. Hairline foil in Edge view will look slightly soft; Edge view is
about the edge, and the 2D editor remains the place to check fine detail.

---

## 5. Material design (PROPOSED)

### 5.1 Spot UV and spot gloss: the paper material gains a coat

Only on a side whose plan is `flood` or `elements` with a spot finish:

| Property | Value |
|---|---|
| `clearcoat` | 1 (flood) or 1 × `clearcoatMap` = mask (elements) — the base laminations of these products have `clearcoat 0` in `card-model.json`, so `max(coat, mask)` = mask |
| `clearcoatRoughness` | `finishLayers.spotUv.roughness` (lab 0.03) |
| `map` | the face as today, then in spot areas the lab wet-look response (saturation × 1.08, value × 0.95) mixed by `m` on the CPU in the existing `drawFace` pass |
| `normalMap` / `clearcoatNormalMap` | only if F4 = raised: a relief map from the mask (§5.4) |
| Everything else | unchanged BC-1 values |

The paper keeps its own roughness under the coat; the coat adds the sharp gloss reflection that
moves as the card turns, which is what makes spot UV read in photographs.

### 5.2 Foil: a layer over the front cap

A second mesh that shares the front cap's triangles (a sub-range of the same geometry, group 0),
drawn after the card, with its own `MeshPhysicalMaterial` `AP_Foil`:

| Property | Gold / Silver / Rose gold | Holographic |
|---|---|---|
| `color` | `FINISH_DATA.foils.<look>.rgbLinear` (BC-3's data, = lab) | 0.95 grey |
| `metalness` | 1 | 1 (lab: "metallic 0.95 grey base") |
| `roughness` | lab 0.16 / 0.14 / 0.16 | lab 0.10 |
| `alphaMap` | the mask (.g) | same |
| `transparent`, `depthWrite` | true, false | same |
| `polygonOffset` | factor −1, units −4 (no z-fighting; the cap is exactly coplanar) | same |
| `envMap` | the scene's PMREM environment, set on the material so its strength is its own | same |
| `envMapIntensity` | `finishLayers.foil.environmentIntensity` (start 1.0, tuned and measured, §5.3) | same |
| `envMapRotation` | `finishLayers.foil.environmentRotation` (tuned so a face-on card catches a bright, soft part of the room, §5.3) | same |
| `iridescence` | 0 | 1; `iridescenceIOR` 1.3; `iridescenceThicknessRange` [250, 600] nm (lab) |
| `iridescenceThicknessMap` | — | **DECISION F5**: none (lab exactly: one thickness, the colour shifts only with angle) or a generated low-frequency band map (256 × 256, `uv`) so the rainbow varies across the foil |
| `normalMap` | **DECISION F4**: none, or the lab's 30 µm deboss from the mask | same |
| `dithering` | true | true |

Why a layer and not the paper material's own maps (the lab's single-material recipe):
1. **Light.** The paper's environment strength (0.6) was measured so the design's colours print
   true (BC-1). One material has one strength. Foil at 0.6 renders as dull brown-gold face-on.
   The layer has its own strength and rotation; the paper's pixels outside the foil do not change.
2. **Layering is physical.** Foil sits on top of the lamination: the soft-touch sheen, a gloss
   laminate's coat and the linen grain belong under it, not on it.
3. **Regression safety.** Finish-free and spot-only cards never create the layer.

Anti-aliased mask edges blend foil over the ink-view paper (knocked out), so edges look like
stamped foil, not a halo of the element's own ink colour.

### 5.3 Lighting the foil (no change to the shared light)

- Paper and every finish-free card: exactly BC-1's environment, key light and tone mapping.
- Foil layer: its own environment strength and rotation (above). Tuned once in the browser on
  the four foils, face-on and in the 3/4 view, against `renders/06` and `07` from the lab, with the
  values and the measurements written into `card-model.json` (`source`), as BC-1 did for 0.6.
- Measured acceptance (Playwright, §10.3): face-on, the foil area's mean luminance is within a
  band of the paper's (neither black nor clipped white); turning the card 30° changes the foil's
  luminance by at least N× the paper's change (metal is view-dependent, paper is not). The numbers
  come from the tuning run and are recorded, not invented here.
- Gold toward cream under a highlight (lab §8) is expected; the footer says foil colour is
  approximate (U11).
- **No auto-animated light sweep** (DECISION F13): the card stays still until the customer turns
  it (`frameloop="demand"`, battery, reduced motion). The existing **3/4 view** button gives the
  sweep in one click.

### 5.4 Relief (DECISION F4)

If approved: height = `spot_uv.raised.height_mm` (0.05 mm, Spot UV product only) or
`−foils.*.deboss_mm` (0.03 mm) × mask, blurred [¼ ½ ¼], converted to a tangent-space normal map
(lab §5: n = normalize(−∂h/∂u, −∂h/∂v_up, 1)) at the mask's resolution, on the CPU. Visual only;
the geometry stays flat. Not on linen cards (none of the eligible products is linen; the linen
normal map would otherwise need merging). Cost: one more 1600-px RGBA texture and ≈ 20–40 ms of CPU.

### 5.5 Not modelled

Foil cracking, ink trapping or registration tolerance, foil coverage limits, minimum line width
(all supplier values, U3), real diffraction for holographic foil, raised foil (not eligible),
foil or coat on the card edge.

---

## 6. Base looks and data (PROPOSED)

### 6.1 Product rules (each a DECISION before implementation)

| Product / option | Recommended look | Alternative | Reason |
|---|---|---|---|
| Foil (all four colours) — F1 | `coated_350` + `matte_lam` | `coated_400` + `soft_touch` (the lab's `lux-*` presets) | BC-1 rule: where the copy names no lamination, the Standard card's default (matte lamination) is used. "Premium matte stock" names neither weight nor lamination |
| Spot UV (all three placements) — F2 | `coated_350` + `matte_lam` | `uncoated_350` | "Matte card stock"; a coat on matte lamination is the usual construction |
| Premium Matte, Matte + Spot Gloss — F3 | `coated_400` + `matte_lam` | `coated_400` + `soft_touch` | The option label contrasts "Soft-touch Matte" with "Matte + Spot Gloss"; the stock follows the product (BC-1) |

Thickness then follows BC-2's rule (caliper + 2 × film) and appears in the footer as today.

### 6.2 Data ownership

- Which finish, where, and its colour: **BC-3 data only** (`finishOffers`, `element.finish`,
  `finish-data.json` foils). The 3D card never chooses a finish.
- 3D-only material values (roughness, iridescence, coat roughness, relief heights, wet-look
  response, foil light): new `finishLayers` in `card-model.json`, each with `source` and
  `assumption: true`, validated by `parseCardModel`. A test asserts every BC-3 foil look has a 3D
  entry and that colours are taken from `FINISH_DATA` (never duplicated).

### 6.3 `finishLayers` (shape; values are the lab's)

```json
"finishLayers": {
  "foil": {
    "gold":        { "roughness": 0.16 },
    "silver":      { "roughness": 0.14 },
    "rose_gold":   { "roughness": 0.16 },
    "holographic": { "roughness": 0.10, "iridescence": { "ior": 1.3, "thicknessNm": [250, 600] } },
    "environmentIntensity": "measured in step 3",
    "environmentRotationDeg": "measured in step 3",
    "debossMm": 0.03,
    "source": "lab card-presets.json foils.* (assumption: true) …"
  },
  "spotUv": { "roughness": 0.03, "raisedMm": 0.05, "wetLook": { "saturation": 1.08, "value": 0.95 }, "source": "lab …" }
}
```

---

## 7. Performance budget (PROPOSED)

Measured on the production build; the first two rows are hard gates in tests.

| Item | Today (VERIFIED) | Budget with BC-4 |
|---|---|---|
| Page and Studio bundles | no three.js | **unchanged** (everything stays in lazy chunks) |
| `card-3d-preview` chunk | 9.7 KB / 4.3 KB gz | ≤ 24 KB / ≤ 10 KB gz |
| Shared three.js chunk | 947 KB / 247 KB gz | unchanged (core material features only) |
| New network requests | — | **none** (no files; masks and maps are generated) |
| GPU textures, finish-free card | 2 × art 1600 px (+ linen, edge strips) | unchanged |
| Extra GPU textures, finished card | — | Foil or spot "logo": 1 mask (1600 × 914 RGBA + mips ≈ 7.8 MB); + 1 relief map if F4 (≈ 7.8 MB). Flood: **0** |
| Total card texture memory | ≈ 16 MB | ≤ 32 MB |
| Extra off-screen Konva stages | 2 (front, back) | + 1 plate stage (front) for element finishes; flood: 0 |
| CPU bake per change (mask + wet-look, 1.46 Mpx) | colour response pass exists | ≤ 30 ms desktop; reported (not gated) at 4× CPU throttle |
| Draw calls | 1 card (3 groups) | + 1 foil layer (front cap only) |
| Rendering | on demand | unchanged: `frameloop="demand"`, `dpr ≤ 2`, `low-power` |

Re-baking happens only when the design or the plan changes (rAF-throttled, as the art today).
Textures are reused when the size is unchanged and disposed on unmount and on resize.

---

## 8. Mobile GPU compatibility (PROPOSED)

- WebGL 2 is required by three r187 (VERIFIED). All features used are WebGL 2 core; no float
  textures, no extensions beyond what BC-1 already uses.
- 1600-px textures are well under WebGL 2's guaranteed 2048 `MAX_TEXTURE_SIZE`.
- Precision: the physical shader requests `highp`; on GPUs that only offer `mediump` in fragment
  shaders, iridescence can band. Mitigation: dithering on; holographic tested on one mid-range
  Android device before sign-off (manual check, §10.4).
- Memory: ≤ 32 MB of card textures with mipmaps. A context loss (low memory) is already handled:
  back to 2D with "couldn't be loaded".
- Touch: unchanged rig (one-finger orbit, pinch zoom, `touch-action: none`).

---

## 9. 2D ↔ 3D and fallback (PROPOSED)

- **Same masks:** 2D (editor Look/Plate/Ink, flat preview, proof) and 3D all derive from
  `sideFinishDraw`. A change in the editor (mark, unmark, move, reorder for knock-out, opacity,
  hide, option change) re-draws the 3D art and plate stages on the next frame.
- **Same colours:** foil colours from `FINISH_DATA` in both. 2D Look shows a gradient
  approximation; 3D shows the lit metal. Both are labelled approximate.
- **Words:** the 3D footer shows BC-3's finish line ("Gold foil on the front: 2 elements · Foil
  colour on screen is approximate.") — today it is hidden in 3D. With nothing marked yet, the
  footer shows BC-3's reminder (`finishMissingText`) and the card shows no finish (DECISION F8).
  The 3D description adds the finish ("3D preview on a reference 88.9 × 50.8 mm business card,
  square corners, gold foil (approximate)").
- **U8 on the back:** a foil mark on the back prints as ink, so the 3D back shows ink, as the 2D
  ink view, proof and Print Check say.
- **Switching sides, Edge view, 3/4 view, zoom, reset, keyboard:** unchanged (BC-1/BC-2).
- **Fallback (unchanged paths):** no WebGL → 2D "isn't available on this device"; chunk or
  drawing fails, shader compile fails, context lost → 2D "couldn't be loaded"; option not drawn
  (Raised Foil etc.) → no 3D toggle. New: plate or mask cannot be built → F7.

---

## 10. Test plan (PROPOSED)

### 10.1 Unit (Vitest, pure)

- `card-model`: Foil × 4 colours, Spot UV × 3 placements, Premium Matte × 2 are `ready` with
  the decided looks; `finishes` equal `finishOffers` for every variant; Raised Foil, Diamond and
  all other non-BC-1 cards unchanged (`null` or their BC-1 result); every BC-1/BC-2 card's
  appearance is deep-equal to `365d998` apart from `finishes: []`; SKUs and prices unchanged.
- `parseCardModel`: `finishLayers` required fields, 0–1 ranges, sources, `assumption` flags; every
  BC-3 foil look has a layer; no colour is duplicated from `finish-data.json`.
- `cardFinishPlan`: every offer × side × mark combination, including U8 (back marks → `none`),
  hidden and < 50 % opacity elements, nothing marked, flood front, flood both sides, option
  switched away and back (marks kept, plan follows).
- `card-finish-bake`: plate → mask (black 1, white 0, grey fractional); empty plate → no mask;
  wet-look mix at m = 0 is identity and at m = 1 equals the lab response; relief normal of a step
  edge points the right way (raised vs deboss).

### 10.2 Component (Testing Library, stand-in 3D renderer)

- The 2D | 3D toggle appears for Foil and Spot UV and keeps working for Premium Matte spot gloss;
  stays absent for Raised Foil, Diamond, Circle, Kraft, Pearl.
- The stand-in receives the right `finishes` and surfaces; footer shows the finish line in 3D and
  the reminder when nothing is marked.
- The BC-1 assertions of the old behaviour are updated (F9), and only these: `card-model.test.ts` (spot gloss unavailable, foil `null` / unsupported, lines 32–34 and 172–178), `preview-3d.test.tsx` (spot gloss stays 2D at 615; foil in the no-3D list at 626), `e2e/studio-cardpreview.spec.ts` ("a finish the 3D card doesn't show (spot gloss)" and `business-card-foil` in "cards outside BC-1 offer no 3D"). Raised Foil stays in those lists.

### 10.3 Browser (Playwright, production build, real WebGL in Chrome)

New `e2e/studio-cardfinish3d.spec.ts`; measurements from canvas screenshots as in
`studio-cardpreview.spec.ts`; the card exposes `data-finish` (`front:foil-gold` …),
`data-finish-mask` (sides with a mask texture) and `data-textures` (`renderer.info.memory.textures`).

1. **Gold foil journey:** mark a filled rectangle and a text line → 3D face-on: the marked areas
   show gold hue (hue band from the lab colour), the rest matches the 2D colours as BC-1 measures;
   registration: the gold region's box equals the element's box scaled to the card within 1.5 % of
   the card width; knock-out: a normal element above the foil cuts it (paper/ink in the hole);
   3/4 view: foil luminance change ≥ the measured metal threshold, paper change small.
2. **Silver, Rose Gold, Holographic:** hue/saturation bands; holographic shows hue variation
   across the region (if F5 bands) or between two angles (lab exact).
3. **Spot UV logo only:** face-on colour ≈ the wet-look ink; at the 3/4 view the coated area
   gains a highlight the matte area does not; back has no coat.
4. **Front full coverage / Front & back:** whole front coated (and back for both sides); no
   mask texture created (`data-finish-mask` empty).
5. **Premium Matte spot gloss:** as 3; Soft-touch option: pixel-identical to BC-3.
6. **Unsupported side (U8):** a foil mark on the back → the back shows the element in ink.
7. **Nothing marked:** 3D opens, no finish layer, footer reminder; no console errors.
8. **Edits while open (Review):** unmark → foil disappears; undo → reappears; change Foil Colour
   → colour changes; no texture leak (`data-textures` returns to its value).
9. **Regression:** every BC-1/BC-2 card's 3D canvas is **pixel-identical** to the `365d998`
   build (temporary worktree comparison, as in BC-3), and so are mug, bottle and umbrella 3D.
10. **Fallbacks:** no WebGL; card chunk 404; forced context loss; plate read-back failure (F7).
11. **Widths:** 360, 390, 820, 1280, 1440 — fits, controls reachable, no sideways scroll, axe
    clean, reduced motion.
12. **Budget:** chunk sizes, no new network requests, texture count.

### 10.4 Manual visual review (owner)

Screenshots of each finish face-on, 3/4 and Edge view on desktop and a phone width, beside the
lab's `renders/06` and `07`; one mid-range Android phone for holographic banding and performance.

### 10.5 Full suite

Unit, component, TypeScript, lint, build, full Playwright (all projects).

---

## 11. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Face-on foil reads dull or black (flat mirror reflects the room behind the camera) | High without tuning | Foil layer with its own environment strength/rotation, measured acceptance (§5.3); 3/4 view button |
| Gold tone-maps toward cream in highlights | Medium | Expected (lab §8); "approximate" label; owner review |
| Holographic looks unlike real holo (thin-film ≠ diffraction) | High | Labelled approximate (U11); F5 bands; compare with a sample later |
| Coplanar foil layer z-fights | Low | `polygonOffset`, `depthWrite false`, drawn after the card; tested at all zooms |
| Changing `ArtworkTexture` alters mug/bottle/umbrella | Low | Optional prop, default unchanged; pixel regression of all 3D products (§10.3-9) |
| Mask soft in Edge view close-ups (18 px/mm < lab's 20) | Medium | Accepted (§4.3); 2D editor for detail |
| CPU bake jank on low-end phones | Medium | Only on change, rAF-throttled, reuse buffers; measured at 4× throttle |
| Plate read-back tainted (cross-origin image) | Low (uploads are local) | F7 fallback; tested |
| Mediump GPUs band iridescence | Medium | Dithering; manual Android check |
| WebGL 1-only browsers show the wrong fallback message | Low, pre-existing | F10 (optional one-line probe fix) |
| Base look (stock/lamination) differs from the real product | Medium | F1–F3 decided by the owner; supplier confirmation tracked |
| Lab values (roughness, relief) are assumptions | Certain | Every value carries `source` + `assumption`; one place to update |
| BC-1 tests changed | Certain | Only the assertions of the old foil/spot-gloss behaviour, listed in §10.2 (F9) |

---

## 12. Decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| F1 | Foil card base look | `coated_350` + matte lamination |
| F2 | Spot UV card base look | `coated_350` + matte lamination |
| F3 | Premium Matte "Matte + Spot Gloss" base | `coated_400` + matte lamination (not soft-touch) |
| F4 | Relief | Raised relief for the Spot UV product only (lab 0.05 mm, visual, labelled); spot gloss flat; foil deboss off |
| F5 | Holographic | Lab thin-film values **plus** a generated low-frequency thickness map so the rainbow varies across the foil; labelled approximate |
| F6 | Foil light | Foil layer with its own environment strength and rotation (paper light unchanged), values measured and recorded |
| F7 | A finish mask can't be built | Stay on 2D with a message; never a 3D card without its finish |
| F8 | Foil / spot product with nothing marked | 3D shows the card without a finish, with BC-3's reminder in the footer |
| F9 | Acknowledge the intended BC-1 behaviour change (Foil and Spot UV gain 3D; spot gloss no longer falls back) and the updated BC-1 assertions (§10.2) | Approve |
| F10 | Fix the pre-existing WebGL 1 message (probe `webgl2` only) | Optional; separate one-line change only if approved |
| F11 | Raised Foil stays without 3D (not BC-3 eligible) | Confirm |
| F12 | Footer wording in 3D | BC-3's finish line + "approximate"; description adds the finish |
| F13 | Automatic light sweep on opening | No (still card; 3/4 view button) |

Supplier confirmations (not blocking): foil colours and roughness, spot UV gloss and relief,
holographic pattern, base stocks and laminations of the three products, flood extent (U5).

---

## 13. Implementation sequence (after explicit approval and answers to §12)

1. Branch from `365d998` (`feat/business-cards-bc4-finish-3d`); verify state.
2. Data: `finishLayers` in `card-model.json` + `parseCardModel`; product rules for Foil, Spot
   UV, spot gloss (F1–F3); `CardAppearance.finishes`. Unit tests.
3. **Light spike (measure before building on it):** a foil layer on a test card; tune and record
   environment strength/rotation for the four foils; confirm paper pixels unchanged. Stop and show
   screenshots if the layer approach does not meet §5.3.
4. Pure modules: `card-finish-3d.ts` (plan), `card-finish-bake.ts` (mask, wet-look, relief).
   Unit tests.
5. `ArtworkTexture` optional `finish`; card ink and plate stages; mask textures; disposal.
6. Spot coat on the face material (flood and elements).
7. Foil layer (metal colours, holographic, F4/F5 as decided).
8. Footer, description and legend (F8, F12); data attributes.
9. Update the BC-1 tests (F9); component tests.
10. Playwright spec; regression comparison against `365d998` (all 3D products); budget checks.
11. Full QA (unit, component, TypeScript, lint, build, full Playwright); diff review; plan §14
    "As built".
12. One commit, no push or merge; stop for visual review.

---

## 14. Out of scope

Raised Foil, Diamond and other cards; foil or coat on the back other than "Front & back" flood;
2D changes; production masks or plate files (U6); supplier limits (U3); KTX2 compression (needs
an encoder not installed); new packages; catalogue, SKU or pricing; mug, drinkware, umbrella,
packaging boxes; homepage; backend; checkout.

---

## 15. Owner decisions (recorded)

Implementation approval: F1–F9 and F11–F13 as recommended in §12. **F10 deferred** (not in BC-4).

| # | Decision |
|---|---|
| F1 | Foil cards: `coated_350` + matte lamination |
| F2 | Spot UV cards: `coated_350` + matte lamination |
| F3 | Premium Matte "Matte + Spot Gloss": `coated_400` + matte lamination |
| F4 | Raised relief (0.05 mm, visual) on the Spot UV card only; spot gloss flat; no foil deboss |
| F5 | Lab thin-film values plus a generated thickness map |
| F6 | The foil layer has its own environment strength and rotation; the paper's light is unchanged |
| F7 | A finish mask that can't be drawn: back to 2D with a clear message |
| F8 | Nothing marked: no finish in 3D, BC-3's reminder in the footer |
| F9 | Acknowledged BC-1 change: Foil and Spot UV gain 3D; spot gloss no longer falls back; the §10.2 assertions updated |
| F10 | Deferred |
| F11 | Raised Foil stays without 3D |
| F12 | Footer and description carry the finish and "approximate" |
| F13 | No automatic light sweep |

Standing conditions: every material value labelled approximate; paper lighting and every
finish-free card pixel-identical to BC-1; Raised Foil and every other product unchanged; no new
saved design fields and no second finish-selection mechanism (BC-3's masks and data reused).

**Step 3 checkpoint (visual review), approved:** gold and rose gold as tuned; silver kept at the
lab values (natural metallic silver, not grey ink, not brightened); holographic kept at the lab
values (IOR 1.3, 250–600 nm), **not** the stronger alternative (IOR 2.0, 100–400 nm) shown for
comparison. Foil light as measured: environment 1.2, rotation [−50°, −30°, 0°].

---

## 16. As built (BC-4)

### 16.1 What was built

| Part | Where |
|---|---|
| `finishLayers` (foil looks, foil light, Spot UV coat), every value `approximate: true` with its source; `modelVersion` 1.2.0 | `assets/3d/business-cards/card-model.json` |
| Validation (`parseFinishLayers`: ranges, approximate flags, sources, holographic iridescence, no foil colour copied from BC-3) | `card-model.ts` |
| Product rules F1–F3; `CardAppearance.finishes` = BC-3's `finishOffers`; description wording (F12, `formatCardFinish`) | `card-model.ts`, `product-3d.ts` |
| What each side shows (BC-3's plate rule), material values, test descriptions | `card-finish-3d.ts` (pure) |
| Plate → mask, holographic thickness bands, Spot UV wet look, raised relief normals | `card-finish-bake.ts` (pure) |
| `ArtworkTexture` optional `finish` (ink / plate view); without it, unchanged | `scene-kit.tsx` |
| Masks keyed on each side's plate canvas; Spot UV/spot gloss coat on the face material; foil layer over the front cap; data attributes | `card-3d-preview.tsx` |
| F7: `Card3DFinishError`, `CARD_3D_FINISH_FAILED`, reason `finish` | `renderer-3d.ts`, `preview-3d.tsx`, `preview-dialog.tsx` |
| F8/F12: BC-3's finish line, or its reminder when nothing is marked, in the 3D footer | `preview-dialog.tsx` |

Material values in use (all approximate; foil colours are BC-3's `finish-data.json`, equal to the
lab's `card-presets.json`):

| Finish | Colour (linear) | Roughness | Other |
|---|---|---|---|
| Gold foil | 1, 0.766, 0.336 | 0.16 | metal, own light: environment 1.2, rotation [−50°, −30°, 0°] |
| Silver foil | 0.972, 0.96, 0.915 | 0.14 | as gold |
| Rose gold foil | 0.98, 0.7, 0.6 | 0.16 | as gold |
| Holographic foil | 0.95, 0.95, 0.95 | 0.10 | iridescence IOR 1.3, 250–600 nm, 3 generated thickness bands (F5) |
| Spot UV / spot gloss | — | coat 0.03 | wet look saturation × 1.08, value × 0.95; raised 0.05 mm on the Spot UV card only (F4) |

Test hooks: `data-print-finish` on the card (`front:foil-gold back:none`; the plan's
`data-finish` already existed for the lamination, so the new attribute has another name);
`data-finish-mask` and `data-textures` on the WebGL canvas.

### 16.2 Regression (production builds, real WebGL in Chrome, `365d998` vs BC-4)

Each configuration opened in Preview → 3D on both builds and the WebGL canvas compared pixel by
pixel (sample design, 1440 × 900).

| Product | Configurations | Views | Differing pixels |
|---|---|---|---|
| Business cards (finish-free) | 22: Standard (matte, gloss, uncoated), Classic, Bulk, Matte (300, 350 gsm), Glossy (gloss, high-gloss UV), Premium Matte (Soft-touch), Velvet Touch, Premium Plus (400, 600 gsm), QR Code, Rounded Corner (3, 6 mm), Square (default, 400 matte), Linen (natural white, ivory), Extra Thick (white core, black core) | face-on, 3/4, Edge | 0 in 65 of 66; 1 px once (below) |
| Mug | 2: personalised, custom black | face-on, turned | 0 |
| Aluminium bottle | 2: 500 ml, 1 L | face-on, turned | 0 |
| Single-fold umbrella | 1 (the only umbrella with 3D) | face-on, turned | 0 |

The one differing pixel (Linen Ivory, 3/4 view, x 1068 y 484, blue 230 vs 229) is run-to-run
variation of the baseline itself: six fresh captures of `365d998` gave the 229 variant once and the
230 image five times; six of BC-4 gave the 230 image (identical hash to the baseline's) six times;
rerun base vs BC-4, 0 pixels. Not a BC-4 change.

Console errors in the regression runs: 404s for `/media/products/...` 2D product photos on the
**baseline worktree only** (those files aren't in the worktree); none on BC-4.

A card with a Spot UV coat is a new 3D look, so it has no baseline; outside the coat its
pixels differ from the same card unmarked by at most one 8-bit level (the coat's shader path;
measured on the face-on logo-only card: 126 628 pixels at ±1, none larger outside the coat).
Cards without a coat never take that path.

**Rerun before the commit** (both builds rebuilt from source; the BC-4 card chunk byte-identical
to the one measured above): 27 configurations, 76 view comparisons (22 cards × 3 views, 5 mug,
bottle and umbrella configurations × 2 views), **0 differing pixels in all 76**; no console errors
on BC-4.

### 16.3 Performance (production build / Node 24, 1600 × 914 px texture)

Measured with a `react-router dev` server running on the machine (≈ 1.4–2.2 cores busy, not
ours to stop), so medians vary run to run; minimums are the undisturbed cost. 21 runs each.

| Step (once per design change, never per frame) | Median | Min |
|---|---|---|
| Plate → mask | 15–19 ms | 13 ms |
| Wet look, logo marked (photo-like art) | 25–27 ms | 20–23 ms |
| Wet look, whole side (flat card design; no mask needed) | 22–37 ms | 20–30 ms |
| Wet look, whole side (photo-like art, every pixel a new colour) | 75–98 ms | 66–81 ms |
| Relief, logo marked | 15–24 ms | 13–17 ms |
| Relief, whole card marked (worst case) | 44–61 ms | 37–49 ms |
| Holographic thickness map (256², foil only) | 8–9 ms | — |

Against the plan's §7 budgets (mask + wet look ≤ 30 ms; relief ≈ 20–40 ms):

| Case | Total (median / min) | Budget | Result |
|---|---|---|---|
| Foil (mask only) | 15–19 / 13 ms | ≤ 30 | within |
| Spot UV logo: mask + wet look | 40–46 / 33–36 ms | ≤ 30 | **over** by ≈ 5–15 ms |
| Spot UV logo: + relief | 55–70 / 46–53 ms | ≤ 30 + 20–40 | within the combined 50–70 ms, over 30 for the first part |
| Spot UV whole side, flat design | 22–37 / 20–30 ms | ≤ 30 | within at min, over at some medians |
| Spot UV whole side, photo-like art | 75–98 / 66–81 ms | ≤ 30 | **over** ≈ 2–3× |
| Relief, whole card marked | 44–61 / 37–49 ms | 20–40 | **over** at worst |

Optimised from the first build (flood 121 ms, relief 138 ms): the relief is computed only around
the marks, the wet look avoids per-pixel allocations and reuses the last colour's response. Each
fast path has a test proving its output equals the plain maths' exactly.

Bundle: `card-3d-preview` chunk 17.52 KB / 7.20 KB gzipped (budget ≤ 24 / ≤ 10 KB; BC-3 9.7 /
4.3 KB). No three.js in the Studio bundle; no new files or network requests (masks and maps are
made in the browser).

### 16.4 Deviations from the plan, and known issues

1. **Spot UV's gloss shows when the card is tilted towards the light**, not in the preset 3/4
   view: a clear coat reflects ≈ 4 % face-on, and the paper's light is BC-1's dimmed one (0.6,
   unchanged by decision). Tilted (drag up), the coated area brightens strongly (99 % of the
   marked rectangle's pixels by > 20 levels), the rest is unchanged. The test uses the tilt.
2. **Holographic shows no measurable rainbow** with the approved lab values: hue spread 7.2°
   against silver's 6.7°; it reads as pale silver face-on, as in the lab's own render. The test
   checks a pale, lit metal (saturation 0.017), not a rainbow.
3. **Pre-existing, not fixed (out of scope):** on every 3D product (mug, bottle, umbrella, cards)
   switching 3D → 2D shows "The 3D preview couldn't be loaded" — the WebGL context released on
   leaving 3D reports itself lost. Present on `365d998` (verified). BC-4 only guarantees that it
   never replaces the F7 finish message.
4. **Data attribute name:** `data-print-finish` (the plan's `data-finish` already names the lamination).
5. **Not covered by a browser test:** changing the Foil Colour option with the 3D view open (the
   Studio keeps a design's own variant, and Preview is modal; covered by unit tests: the side
   follows the option); one mid-range Android phone (owner's manual check, §10.4).
6. **F10** not done (deferred).

### 16.5 Tests and checks

| Check | Result |
|---|---|
| Unit + component (Vitest), full | 104 files, 1267 tests passed. Later reruns under heavy unrelated machine load (an ffmpeg encode, ≈ 4 cores): 2–3 catalogue-wide `product-workflow` tests hit Vitest's 5 s timeout, **the same on `365d998`** under the same load; they pass alone (29/29); they import no BC-4 code |
| BC-4 unit tests | `card-finish-3d.test.ts` 12, `card-finish-bake.test.ts` 11 (incl. fast path = plain maths), `card-model.test.ts` 30 (7 new BC-4, 3 updated for F9) |
| BC-4 component tests | `preview-3d.test.tsx`: 4 new (Foil reminder, Spot UV front & back lines, no line without a finish, F7 message kept over the lost-context report); 2 BC-1 tests updated (F9) |
| TypeScript, lint (oxlint) | clean |
| Production build | passes; card chunk 17.52 KB / 7.20 KB gz |
| BC-4 browser spec (`e2e/studio-cardfinish3d.spec.ts`) | 17 / 17 passed (gold journey: hue, registration within 1.5 %, knock-out, view dependence, no texture leak, unmark/undo; silver, rose gold, holographic; foil copied to the back prints as ink; nothing marked; F7; Spot UV logo tilt; flood front, front & back; spot gloss; Soft-touch; 5 widths with axe and reduced motion; bundle budget) |
| Full Playwright (desktop, mobile, tablet) | 564 passed, 639 skipped (project filters), 2 failed on timeouts while opening the Studio (mug workspace, phone product view); both spec files rerun twice: all pass |
| Pixel regression vs `365d998` | §16.2 |

### 16.6 Owner review of the BC-4 report (recorded)

1. Spot UV performance (§16.3) accepted as measured; no GPU optimisation in BC-4.
2. The mid-range Android manual check (§10.4) is deferred: **post-commit manual QA item**
   (holographic banding on a mediump GPU, 3D performance on a phone).
3. Gold, silver, rose gold and holographic material values stay as approved (§16.1).
4. F10 stays deferred.
5. The pre-existing 3D → 2D "couldn't be loaded" notice (§16.4, 3) stays documented; not fixed in
   BC-4, which changes no other product.

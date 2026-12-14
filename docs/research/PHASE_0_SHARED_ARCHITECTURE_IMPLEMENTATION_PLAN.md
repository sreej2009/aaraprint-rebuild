# Phase 0: shared architecture implementation plan

Status: **PLAN ONLY, awaiting owner approval.** Nothing implemented; no source, asset, catalogue or
profile changed. The only file added is this plan.

Prepared 14 Dec 2026 on `feat/business-cards-bc4-finish-3d` at `7fe5137` (BC-4), from the three
reports (`PRODUCT_CATALOGUE_COMPLETION_AUDIT.md`, `PRODUCT_2D_3D_EXISTING_ASSET_AUDIT.md`,
`25_PRODUCT_2D_3D_MASTER_ROADMAP.md`) and a fresh read of the code. Labels: **VERIFIED** = read in
code or data at `7fe5137`; **PROPOSED** = this plan; **DECISION** = owner.

**Phase 0 goal:** put the shared architecture in place — the product-kind map (the nine families)
and the shared sizing function — **with no visible change**: every product, every design, every
fingerprint, every proof and every 3D pixel stays exactly as at `7fe5137`. Rules that actually
change sizes arrive in Phase 1, one product at a time, each with owner-approved data.

---

## 0. Findings from the code that shape the plan (VERIFIED)

1. **Print geometry lives in the design.** Every `SurfaceDesign` stores its own `print`
   (`widthPx`, `heightPx`, `dpi`, `bleedPx`, `safeZonePx`, `trim {shape, cornerRadiusPx}`;
   `schema/types.ts`). The canvas, Print check, proof and 3D all read `surface.print`. The design
   is already the single persisted truth; what is missing is the single *computing* function.
2. **Today the print comes only from the profile.** `createBlankDesign` copies
   `surfacePrintFromProfile(profile)` into every surface (`schema/create.ts`). Product commands
   (`commands/product.ts`) change only `document.product`; **nothing ever changes a surface's print
   after creation**.
3. **Orientation is saved but never applied.** "Vertical" is stored in
   `configuration.orientation`, but no code swaps the print area (searched every read of
   `.orientation`). A vertical business card is designed horizontally, although `card-model.ts`'s
   comment assumes the swap. *New finding; owner decision O1.*
4. **Studio "format" options don't resize either.** Envelope and invitation format sizes
   (`resizesPrintArea: true` in `families.ts`) are saved and priced, but the surfaces keep the
   profile size.
5. **Profile size checks reveal wrong sizes.** `sizeCheck` in the profiles flags:
   `flyer-a5-heavyweight`, `flyer-a5-matte`, `flyer-a5-recycled`, `flyer-a5-standard` designed at
   105 × 148 mm (A6, not A5); `flyer-a6-mini` at 74 × 105 mm (A7, not A6); `stationery-notebook-a4`
   at 76 × 102 mm. **Correction to the catalogue audit:** flyer-a5-heavyweight, flyer-a5-recycled
   and flyer-a6-mini were counted "complete"; they are not (Flyers ready: 2 of 14, not 5).
6. **Profiles are generated data** (`scripts/studio/build-studio-profiles.mjs` from the recovered
   original). Size corrections must not edit them; they belong in a separate, owner-maintained rule
   file with sources (like `card-model.json`).
7. **The fingerprint covers the whole design** including `surfaces[].print`
   (`persistence/fingerprint.ts`): any size change invalidates an approval, correctly. BC-3's
   `fingerprintVersion` keeps unchanged designs' fingerprints stable across a schema bump; the same
   technique is needed if Phase 1 extends `SurfacePrint`.
8. **Designs are created in two places**: the product page session
   (`product-options/session.ts`, before the entry dialog) and the Studio (`shell/studio-app.tsx`).
   Entry choices (orientation, options) arrive later through `setEntryOptions` /
   `setProductOptions`. Size changes must therefore be applied **in those commands**, not only at
   creation.
9. **The nine families don't match any existing family field** (VERIFIED on all 158 launch
   records):

   | Launch product | Profile `family` / workflow family | Proposed kind |
   |---|---|---|
   | Flyers and Brochures | sign-poster / marketing-print (all 14) | flat-slab (9), folded-sheet (4), bound (booklet) |
   | Keychains | sign-poster / marketing-print (1), stationery / stationery (3) | flat-slab |
   | Paper Bags | 4 different pairs | packaging |
   | Bill Books / Notebooks | stationery / notebook | bound |

   The existing fields drive real Studio behaviour (workspace, initial tool, entry dialog) and must
   not change. The nine families become a **new, separate assignment**, named **product kind** to
   avoid confusion with the workflow `family`.
10. **3D support checks read the profile, not the design**: `mug3DSupport`, `bottle3DSupport`,
    `umbrella3DSupport` compare `profile.print` with the model canvas; `product-3d.ts` builds the
    card description from `profile.print`; the card model itself reads the design's `front.print`.
    Phase 0 leaves all of these alone; Phase 1+ moves them to resolved geometry product by product.

---

## 1. Architecture design (PROPOSED)

```
            catalogue product ─┐
 Studio profile (generated) ───┼──► resolveProductGeometry() ──► ResolvedGeometry
 configuration (options,       │        │   (pure, one place)          │
   orientation, studio) ───────┘        │                              ├─► createBlankDesign (new designs)
 geometry rules (owner data) ───────────┘                              ├─► applyProductGeometry command
 product kinds (owner data) ──► productKindOf(slug)                    │     (entry, option change; undoable)
                                                                       ▼
                                                     document.surfaces[].print   (persisted, fingerprinted)
                                                         │        │         │            │
                                                      canvas   Print check  proof    3D (ArtworkTexture,
                                                                                      card/mug/bottle/umbrella,
                                                                                      later per kind)
```

Principles:
- **One computing function** (`resolveProductGeometry`), **one persisted truth** (the design's
  surfaces). Consumers never compute sizes themselves; they read the design.
- **Additive modules.** New code lives in `src/features/product-geometry/`; existing modules keep
  their APIs.
- **Identity by default.** Without a rule, the resolver returns exactly what
  `surfacePrintFromProfile` returns today, for every product, side and configuration.
- **Data, not code, for product facts.** Kinds and size rules are JSON files with `source` and
  `provisional` on every value, validated at load (as `card-model.json`, `finish-data.json`).
- **Changing an existing design is explicit**: a single undoable command, never a silent rewrite
  on load.

---

## 2. Shared sizing function: interface and data contract (PROPOSED)

### 2.1 Types (`src/features/product-geometry/types.ts`)

```ts
/** The nine product families of the roadmap (named "kind" to stay apart from workflow families). */
export type ProductKind =
  | 'flat-slab' | 'folded-sheet' | 'bound' | 'large-format' | 'display-hardware'
  | 'wrap' | 'apparel' | 'packaging' | 'award';

export interface GeometryInput {
  profile: Pick<StudioProfile, 'slug' | 'print' | 'trim' | 'sides' | 'geometryOptions'>;
  /** Catalogue product (option keys); null when unknown — then options are ignored. */
  product: Pick<Product, 'slug' | 'optionGroups' | 'variants'> | null;
  configuration: Pick<ProductConfiguration, 'options' | 'orientation'>;
}

/** Phase 1+: folds, panels, windows, holes, dielines, in print px of the surface. Empty in Phase 0. */
export interface SurfaceGuide {
  kind: 'fold' | 'panel' | 'window' | 'hole' | 'dieline';
  /** Points in print px, trim origin; a line has 2, a polygon ≥ 3. */
  points: [number, number][];
  label?: string;
}

export interface ResolvedSurface {
  id: string;
  label: string;
  print: SurfacePrint;            // exactly the type the design stores today
  guides: SurfaceGuide[];         // [] in Phase 0
}

export interface ResolvedGeometry {
  slug: string;
  kind: ProductKind | null;       // null: not one of the 25 products (no new behaviour)
  surfaces: ResolvedSurface[];
  /** Physical facts for 3D; null until a rule supplies them (cards keep card-model.json). */
  physical: { thicknessMm: number | null };
  /** Which rule produced the result, and whether its data is provisional. */
  source: { rule: string | null; provisional: boolean };
  /** Options that change geometry but have no rule yet (from profile.geometryOptions). */
  unresolved: string[];
}

export function resolveProductGeometry(input: GeometryInput, rules?: GeometryRules): ResolvedGeometry;
```

### 2.2 Rule data (`assets/product-geometry/geometry-rules.json`, PROPOSED)

```json
{
  "schema": "aaraprint.product-geometry/1",
  "provisional": true,
  "source": "Owner/supplier data; each rule says where its numbers come from.",
  "rules": []
}
```

Phase 0 ships **an empty rule list** (identity). The rule shape, validated by
`parseGeometryRules` (Phase 0 code, Phase 1 data):

```json
{
  "id": "banner-vinyl-standard/size",
  "slug": "banner-vinyl-standard",
  "option": { "group": "Size", "values": {
    "size-3x2ft": { "widthMm": 914.4, "heightMm": 609.6 },
    "size-8x4ft": { "widthMm": 2438.4, "heightMm": 1219.2 } } },
  "dpi": 100,
  "bleedMm": 5, "safeMm": 10,
  "trim": { "shape": "rectangle" },
  "surfaces": ["front"],
  "source": "supplier spec …", "provisional": true
}
```

Later rule types (Phase 1, same file): `orientation` (swap per kind, behind decision O1), `named-size`
corrections (A5/A6 flyers, notebook covers), `outline` (circle/oval/die path; needs a `SurfacePrint`
extension and schema v5 — not in Phase 0), `surfaces` (pages, flap, dieline sheets).

### 2.3 Product kinds (`assets/product-geometry/product-kinds.json`, PROPOSED)

One entry per catalogue slug of the 25 launch products (158 records today), plus the 5 products
without records listed by name with their intended kind (`slug: null`). Every entry has a `kind`
and a `source` note. Non-launch products have no entry → `kind: null` → no behaviour.

Proposed assignment (verified against the records):

| Kind | Records |
|---|---|
| flat-slab | 26 cards, 9 flat flyers (a4, a5 ×4, a6, dl, standard, bulk), 4 letterheads, sticker, 2 roll labels, industrial label, 4 keychains; Acrylic/Machine Nameplates, Laser Tags (no records) |
| folded-sheet | 4 brochures (bifold, trifold, zfold, flyer-brochure), 2 envelopes |
| bound | flyer-booklet, bill book, 3 notebooks |
| large-format | vinyl banner |
| display-hardware | 4 standees, QR stand |
| wrap | 8 mugs, 49 pens |
| apparel | 13 T-shirts, 11 caps |
| packaging | 5 paper bags, 2 gift boxes, 6 cartons |
| award | Trophies, Medals (no records) |

Total 158 records + 5 named products = 25 products. Letterhead pads stay flat-slab until pads are
modelled (Phase 4 may move them to bound).

### 2.4 Identity contract (the Phase 0 guarantee)

For every profile in `public/api/v1/studio/` (532; the 533rd catalogue product, a card holder, is not customisable and has none), every catalogue variant of every launch record,
and both orientations:

`resolveProductGeometry({profile, product, configuration}).surfaces` deep-equals
`profile.sides.map(s => ({ id, label, print: surfacePrintFromProfile(profile), guides: [] }))`.

`unresolved` equals `profile.geometryOptions` (so `printFactNotes` can later read it unchanged).

---

## 3. Data flow: 2D, proof, 3D

| Step | Today (VERIFIED) | After Phase 0 | After Phase 1+ |
|---|---|---|---|
| New design | `createBlankDesign` → `surfacePrintFromProfile` | `createBlankDesign` → resolver (identical output) | resolver with rules |
| Entry dialog / option change | `setEntryOptions` / `setProductOptions` change `product` only | unchanged | + `applyProductGeometry` in the same undo step when the resolved geometry differs |
| Restored design | used as saved | unchanged | resolver compared with the design; a difference shows in Print check and blocks approval until the customer applies it (never silent) |
| Canvas, Print check, proof | read `surface.print` | unchanged | unchanged (+ guides drawn from `ResolvedSurface.guides`) |
| 3D | `ArtworkTexture` reads `surface.print`; card reads `front.print`; mug/bottle/umbrella support reads `profile.print` | unchanged | support checks and descriptions read resolved geometry; new kinds read it for dimensions |
| Approval | fingerprint of the whole design | unchanged (identical documents → identical fingerprints) | a size change changes the fingerprint (re-approval), as today for any edit |

---

## 4. Product-family (kind) integration strategy

1. **Phase 0:** the kind map exists and is tested; nothing reads it except tests and the resolver's
   `kind` field.
2. **Phase 1 (2D):** rules per product, in this order of risk: named-size corrections and option
   sizes for products whose 2D is otherwise complete; then orientation (if O1 approves); then sides
   (double-sided back, magnetic front-only); then outlines (schema v5) and multi-surface.
3. **Phase 2 (3D foundations):** `preview3DFor` keeps its entries; new kinds register through the
   same registry, reading `ResolvedGeometry.physical` and the design's surfaces.
4. **Existing workflow families and profile families are never renamed or reassigned.**

---

## 5. Existing component reuse map

### 5.1 Reused as is (no change in Phase 0)

| Component | Path | Role |
|---|---|---|
| `SurfacePrint`, `SurfaceDesign`, schema v4 | `studio/schema/types.ts` | output type of the resolver |
| `surfacePrintFromProfile` | `studio/schema/create.ts` | identity baseline (kept, used by the resolver) |
| Profiles + `geometryOptions`, `sizeCheck` | `studio/profile/types.ts`, `public/api/v1/studio/*.json` | resolver input |
| Workflow registry, configuration, commands | `product-workflow/*`, `studio/commands/product.ts` | option/orientation source |
| Print status notes | `studio/preflight/print-status.ts` (`printFactNotes`) | later reads `unresolved` |
| Canvas, proof, Print check | `studio/canvas/*`, `studio/preflight/*` | consumers of `surface.print` |
| 3D kit and models | `studio/preview-3d/*` | consumers |

### 5.2 Must remain unchanged in Phase 0 (byte-for-byte)

- BC-1/2/3/4: `preview-3d/card-*.ts(x)`, `assets/3d/business-cards/*`, `studio/finishes/*`,
  `finish-data.json`.
- Mug, bottle, umbrella: `preview-3d/{mug,bottle,umbrella}-*`, `assets/3d/{mugs,drinkware,umbrellas}/*`.
- 3D shell: `scene-kit.tsx`, `renderer-3d.ts`, `preview-3d.tsx`, `product-3d.ts`, `support.ts`.
- Persistence and approval: `persistence/*` (fingerprint), `approval/*`, `src/features/cart/*`.
- Catalogue and status: `public/api/v1/catalogue/**`, `public/api/v1/studio/**`,
  `src/data/generated/**`, `src/lib/catalogue/launch.ts`.
- Schema version (stays 4), design format, all e2e specs.
- Packaging spike worktree and branch; both labs.

---

## 6. Test strategy and regression coverage

| Test | What it proves | Where |
|---|---|---|
| Identity, all profiles | resolver = `surfacePrintFromProfile` for 532 profiles × default configuration × both orientations | `product-geometry/resolve.test.ts` |
| Identity, every launch variant | same for every variant of the 158 launch records | same file (explicit timeout; plain loops, no DOM) |
| Blank designs unchanged | `createBlankDesign` output and `designFingerprint` equal the pre-change function for every launch profile (old function kept in the test as reference) | `schema/create.test.ts` (new cases) |
| Rule parser | empty file valid; malformed rules rejected (missing source, non-positive sizes, unknown slug/option) | `product-geometry/rules.test.ts` |
| Kind map | 158 launch slugs each have exactly one kind; 5 named products present; no non-launch slug; all nine kinds used; no slug duplicated | `product-geometry/kinds.test.ts` |
| Unresolved options | `unresolved` = `profile.geometryOptions` for every profile | resolve test |
| Full unit/component | 1,267 existing tests green | `npm test` |
| TypeScript, lint, build | clean; Studio chunk growth ≤ 3 KB gz; no three.js in the Studio chunk | CI commands, `studio-cardfinish3d` budget test |
| Browser | full Playwright (desktop, mobile, tablet) green | `npm run test:e2e` |
| 3D pixel regression | 27 configurations, 76 comparisons, all 0 differing px vs `7fe5137` | scratch script used for BC-4 (temporary worktree) |
| Customer journey | 158 launch records: product page → design → upload → preview → proof → approve → cart; phone 158 | audit journey/phone runners (scratch, no repo change) |

---

## 7. File-by-file implementation sequence (Phase 0)

| # | File | Change | Risk |
|---:|---|---|---|
| 1 | `src/features/product-geometry/types.ts` | new: types of §2.1 | none |
| 2 | `assets/product-geometry/geometry-rules.json` | new: empty rule list | none |
| 3 | `src/features/product-geometry/rules.ts` + `rules.test.ts` | new: `parseGeometryRules`, `GEOMETRY_RULES` | none |
| 4 | `assets/product-geometry/product-kinds.json` | new: 158 slugs + 5 named products (§2.3) | none (read only by tests) |
| 5 | `src/features/product-geometry/kinds.ts` + `kinds.test.ts` | new: `productKindOf(slug)`, validation against the launch list | none |
| 6 | `src/features/product-geometry/resolve.ts` + `resolve.test.ts` | new: `resolveProductGeometry` (identity; rule hooks inert with empty rules) | none |
| 7 | `src/features/product-geometry/index.ts` | new: public API | none |
| 8 | `src/features/studio/schema/create.ts` | `createBlankDesign` takes its surfaces from the resolver (identity); `surfacePrintFromProfile` kept and exported | **low**: covered by identity + fingerprint tests |
| 9 | `src/features/studio/schema/create.test.ts` | new cases of §6 | none |
| 10 | `docs/research/PHASE_0_SHARED_ARCHITECTURE_IMPLEMENTATION_PLAN.md` | "As built" section | none |

Not in Phase 0 (each is its own approved step later): `applyProductGeometry` command and its wiring
into `setEntryOptions`/`setProductOptions`; any rule data; orientation swap; outlines/schema v5;
guides; 3D support checks reading resolved geometry; mismatch detection in Print check.

One commit for Phase 0 after all tests pass, on the current branch (or a new branch from it, if
the owner prefers — decision O5).

---

## 8. Rollback strategy

- **Additive code, one wiring line.** Rolling back is `git revert` of the Phase 0 commit; nothing
  else depends on it.
- **No stored-data change.** No schema bump, no profile/catalogue edit, no migration: designs,
  approvals, carts and fingerprints saved before or after Phase 0 are identical, so a revert can't
  strand any customer data.
- **Fast switch-off without a revert:** step 8 can be reverted alone (one function back to
  `surfacePrintFromProfile`), leaving the unused modules in place.
- **Gate:** if any identity, fingerprint, pixel-regression or journey check differs, Phase 0 is not
  committed.

For later phases (not Phase 0): every rule is data with an id; removing a rule restores the
previous size for **new** designs; existing designs changed by `applyProductGeometry` keep their
saved size (undo available in the session; no automatic reversal of saved designs).

---

## 9. BC-4 regression risks

| Risk | Where | Mitigation |
|---|---|---|
| Card surfaces differ after wiring (e.g. a shared `trim` object instead of a copy) | step 8 | deep-equality + fingerprint tests for all 26 cards; per-surface copies kept |
| Card 3D reads `front.print` | `card-3d-preview.tsx`, `cardShape` | no change to print values → pixel regression 0 |
| Card description reads `profile.print` | `product-3d.ts` | untouched in Phase 0 |
| BC-3 plate/ink views, BC-4 masks | `finishes/*`, `card-finish-*` | untouched; plate views depend only on `surface.print` |
| Fingerprint of finish designs (v4 vs v3 rule) | `persistence/fingerprint.ts` | untouched; tests compare fingerprints |
| Bundle | Studio chunk grows by the resolver | budget check; no three.js imported |
| Catalogue-wide tests timing out under load | new identity tests | plain loops, explicit timeout, measured |

---

## 10. Owner decisions

| # | Decision | Recommendation |
|---|---|---|
| O1 | Orientation: apply "Vertical" (swap the print area) for kinds where the original swapped (cards), and what happens to existing vertical designs | Apply in Phase 1 for new designs and on entry; existing designs get a Print check notice and the explicit Apply step |
| O2 | When a size changes, resize artwork proportionally (as the original's format change) or keep positions | Proportional, one undo step |
| O3 | Correct the A5/A6 flyer and notebook sizes in Phase 1 with supplier-confirmed sizes | Yes, as rules (profiles untouched) |
| O4 | Rule files in `assets/product-geometry/` (owner-maintained JSON with sources) | Yes |
| O5 | Phase 0 commit on the current branch or a new branch from `7fe5137` | New branch `feat/shared-product-geometry` from `7fe5137` (keeps BC-4's branch exactly as approved) |
| O6 | Record the catalogue-audit correction (flyers ready 2 of 14) in that report | Yes, as an addendum when Phase 0 is committed |

Nothing is implemented until the owner approves.

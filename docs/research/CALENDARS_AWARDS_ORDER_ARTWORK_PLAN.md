# Calendars, Acrylic Awards and Standees, and Order Artwork: Gap Analysis and Plan

Branch: `feat/calendars-awards-order-artwork` (worktree `aaraprint-calendars-orders`), based on
`main` at `e39276a`. `main` already contains every verified product branch: Phase 1 flat
products, product image coverage, BC-1 to BC-4 and the premium homepage.

Status: M2 (artwork cutline engine) and M5 (order snapshot and email outbox foundation) are
implemented; see `CALENDARS_M2_M5_IMPLEMENTATION_REPORT.md`. M3 (Studio cutline UI) is
implemented; see `CALENDARS_M3_STUDIO_CUTLINE_REPORT.md`. Every other milestone waits for the
decisions in §6.

## 1. Summary

| Area | Current state | Gap |
| --- | --- | --- |
| Six new products | None exists. Related records exist (12 calendars, awards, plaques, acrylic photo blocks, standees), but none matches the requested sizes or construction | New catalogue records, options, Studio profiles and kinds. Prices, quantities and supplier specifications are missing |
| Die-cut to the artwork's silhouette | Studio supports fixed die-cut outlines only (`product-geometry/outlines.ts`: ticket, arch, tag, leaf) | Outline detection from the artwork, an editable cutline, cut offset and safe margin, a cutline preview, and a cutline kept apart from the print artwork |
| Order email with artwork | Checkout, orders and accounts are Phase 6 placeholder routes (`routes/planned.tsx`). No backend, database, private storage or mail provider. Designs and approvals live only in the customer's browser (IndexedDB) | The Phase 6 backend: order creation, frozen order snapshots, private artwork storage, production-file generation, email with delivery tracking |
| Production files | The browser exports a proof PNG/PDF that is labelled "not a print-ready file" (`studio/preflight/proof-pdf.ts`). The plan places print files server-side (implementation plan §11) | A print-file generator, with the print artwork and the cutline as separate outputs for die-cut products |

## 2. Existing architecture that will be reused

- **Catalogue records:** `public/api/v1/catalogue/products/<slug>.json` (mock API), imported by
  `scripts/catalogue/import-catalogue.mjs`. Prices are integer cents per variant, sizes are option
  groups, and `print` holds the canvas size, DPI, bleed, safe zone and trim shape.
- **Availability:** `src/lib/catalogue/launch.ts` is the single source of truth. A product that is
  not in `LAUNCH_LINES` is Coming Soon: browsable and searchable, but it can't be designed or
  ordered. `MISSING_LAUNCH_LINES` already lists **Custom Trophies** (Awards) with no record.
- **Product kinds:** `src/features/product-geometry/kinds.ts` already has an `award` kind and a
  `display-hardware` kind.
- **Studio profiles:** `scripts/studio/build-studio-profiles.mjs` builds one profile per
  customisable product. Workflow families and options live in `src/features/product-workflow`.
- **Die-cut outlines (schema v5):** `TrimOutline` is a closed polygon in the trim box's 0–1
  coordinates, and one outline drives the 2D clip, Print check, the proof and the 3D slab. A
  per-design silhouette cutline can use the same representation, stored per design and not per
  product.
- **Uploads:** customer images are stored on the device (`persistence/repository.ts`, M12).
- **Approval:** `studio/approval/approval.ts` blocks approval for empty designs, missing files,
  unfinished choices and missing finishes. The save controller keeps an `approved` version, and
  the cart line is built only from the approved version, variant, SKU and quantity
  (`cart/line.ts`). New blockers (for example, "cutline not confirmed") fit this list.
- **Shape offsetting:** `studio/geometry/shapes.ts` offsets the standard trim shapes (`offsetShape`: rectangle, rounded rectangle, circle). Offsetting a free polygon is new work (M2).
- **Proof export:** `preflight/proof-export.ts`, `proof-layout.ts`, `proof-pdf.ts`.

## 3. New products: requirements and open points

Sizes are height × width, as provided by the customer. Metric values are exact conversions
(1 in = 25.4 mm) for reference only.

| Product | Sizes | Existing related records | Open points |
| --- | --- | --- | --- |
| Acrylic Calendar | 8×6, 12×8, 15×10, 18×12 in (203.2×152.4 … 457.2×304.8 mm) | `gift-acrylic-photo-block`, `gift-frame-acrylic-photo`, desk calendars | Acrylic thickness, print method (direct UV, reverse print, white underlay), how the pad is attached, number of pad sheets and starting month, standing or wall mounting |
| Normal Calendar | 15×10, 18×12 in | `gift-calendar-wall` (A4/A3), `gift-calendar-poster`, `gift-calendar-wall-four-sheeter` | Wall or table format, number of sheets (12 months plus a cover?), binding (wiro, top strip), paper stock |
| Custom Die-Cut Calendar | 12×8, 15×10, 18×12 in | none | Substrate (board, foam board, acrylic), where the date pad sits, minimum cut radius and minimum bridge width, cut offset from the artwork |
| Table Calendar | 6–10 in | `gift-calendar-desk*`, `stationery-desk-calendar`, `gift-calendar-flip-desk` | Discrete sizes or any size in the range; the reference appears to print the dates on the shaped board itself. Confirm this, and the board material and stand |
| Acrylic Award | 8–14 in | `stationery-awards-*`, `stationery-plaques-recognition`, `stationery-mementos-customised`; launch line "Custom Trophies" has no record | All acrylic, no wooden base. Discrete heights or any height, acrylic thickness, base construction (slot-in or bonded), engraving or print, whether it fills the "Custom Trophies" launch line |
| Acrylic Standee | 4–9 in | `gift-acrylic-display-stand`, `sign-standee-tabletop` (a roll-up, unrelated) | All acrylic, cut to the artwork's outer silhouette, integrated acrylic base. Discrete heights or any height, base slot design, thickness, printing on one or both sides |

**Rules applied:**

- No prices, materials or supplier specifications are invented. Every construction detail above
  is marked PROVISIONAL until the supplier confirms it.
- Existing records, prices, SKUs and availability are not changed. The new products are new
  records.
- A product without confirmed prices stays Coming Soon. It can be browsed, but it can't be
  designed or ordered, which is how Coming Soon already works.

## 4. Die-cut to the artwork's silhouette (Die-Cut Calendar, Acrylic Standee)

Design:

1. **Detection.** The customer uploads complete artwork. Its alpha channel, or the union of every
   element on the side, is rasterised and traced (marching squares). Only the outer contour is
   kept and inner holes are filled. The contour is simplified (Ramer–Douglas–Peucker) and offset
   outward by the cut offset. The detected outline is a suggestion only.
2. **Manual correction.** The cutline is an editable polygon on its own layer: move, add and
   remove points, smooth it, change the offset, or reset to the detected outline. The customer
   must confirm the cutline before approval (a new approval blocker).
3. **Checks.** Print check warns when artwork crosses the safe margin inside the cutline, when a
   neck is narrower than the minimum bridge, and when a curve is tighter than the minimum cut
   radius. These values are PROVISIONAL until the supplier provides them.
4. **Separation.** Print artwork and the cutline are separate layers in the document and separate
   outputs in production (a print PDF plus a vector cutline file, or a named spot-colour cut layer;
   the format is decision D8). The cutline is never drawn into the print artwork.
5. **Preview.** The 2D canvas and the proof show the cutline. The 3D preview is out of scope for
   this phase.

The cutline is stored per design as a `TrimOutline`-style polygon in trim coordinates, so the
existing clip, Print check and proof code keep one outline everywhere. Saved designs of existing
products are unaffected: the field is optional and absent for them.

## 5. Order email and print-ready artwork

Required behaviour:

- **Order snapshot.** When an order is placed, the approved design version, the configuration,
  the variant, SKU, quantity, the price, the customer details and a content hash are frozen. Later
  edits create new versions and never change an ordered snapshot.
- **Production files.** These are generated from the frozen snapshot: the print artwork at the
  product's real size with bleed, and the cutline separately for die-cut products. A manifest ties
  the files to the order ID and the snapshot hash.
- **Private storage.** Artwork goes to private storage and is shared only through short-lived
  signed links. There are no public URLs.
- **Email.** The email carries the order ID, product, size, quantity, selected options, customer
  details and a secure link to the approved artwork.
  - It is sent through an outbox: the order is committed first, then an email job keyed by the
    order ID is queued.
  - The job retries with backoff. Duplicates are prevented by the idempotency key.
  - An email counts as "sent" only when the provider confirms acceptance. A failure leaves the
    order intact and visible for a manual resend.

**Blocker:** none of this can run on the current hosting. GitHub Pages serves static files only: it
can't create orders, store private files or send email. It needs the Phase 6 backend (decision D6),
which the implementation plan already lists as an open decision (§16, item 4).

What can be built and tested before that decision, behind interfaces with in-memory adapters:

- the order snapshot model and its immutability rules;
- the production-file generator (print PDF and a separate cutline file) as shared code;
- the email content builder and the outbox state machine (pending, sent, failed, retry), with
  idempotency.

## 6. Decisions needed from the owner

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | Prices, quantity tiers and dispatch times for the six products | Until they are provided, the products are added as Coming Soon |
| D2 | New records, or reuse of the existing calendar, award and standee records | New records. Existing ones stay unchanged |
| D3 | Size ranges (Table Calendar 6–10 in, Award 8–14 in, Standee 4–9 in): fixed steps or any size | Fixed steps, for example every 1 in, confirmed with the supplier |
| D4 | Construction details in §3 (thickness, print method, pad, base, binding) | Marked PROVISIONAL until the supplier confirms them |
| D5 | Whether the Acrylic Award fills the "Custom Trophies" launch line | Keep it a separate product unless the owner says so |
| D6 | Backend platform for orders: hosting with a server runtime, database, private storage and mail provider | Owner's choice. It decides when §5 can go live |
| D7 | How a customer pays at checkout (pay on delivery is not offered) | Owner's choice. Without payment, an order could be an "order request" that the team confirms |
| D8 | Production file format the printer accepts (PDF with a CutContour spot colour, separate SVG/DXF/PDF cutline, colour profile) | Ask the supplier. The generator is written so that only the output format changes |

## 7. Milestones

Each milestone is committed and pushed to `feat/calendars-awards-order-artwork` only. Each one
runs typecheck, lint, unit tests, a production build and the Playwright suites for the existing
products (business cards, mugs, bottles, umbrellas).

| Milestone | Scope | Needs |
| --- | --- | --- |
| M1 | Six catalogue records (Coming Soon), sizes as options, provisional specifications marked, kinds, Studio profiles at 300 DPI with bleed and safe zones | D2, D3 (D1 only to make them orderable) |
| M2 | Silhouette cutline engine: tracing, outer contour, simplification, offset, safe margin, bridge and radius checks, as pure functions with unit tests | none |
| M3 | Studio cutline layer: detect, edit points, offset, reset, preview, Print check warnings, a "confirm cutline" approval blocker, the cutline in the proof | M2 |
| M4 | Production-file generator: the print PDF at real size and a separate vector cutline, plus a manifest with the snapshot hash | D8 for the final format |
| M5 | Order snapshot model, email content, the outbox state machine with idempotency and retries, and provider and storage interfaces with in-memory adapters | none |
| M6 | Backend integration: order API, private storage with signed links, the mail provider adapter, checkout and confirmation pages | D6, D7 |
| M7 | Playwright regression across new and existing products, screenshots at 1440, 1280, 768 and 390 px, and the implementation report | each milestone |

Not in this phase: product image integration and 3D previews for the new products.

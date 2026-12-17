# M2 and M5 Implementation Report

Branch: `feat/calendars-awards-order-artwork`. Plan: `CALENDARS_AWARDS_ORDER_ARTWORK_PLAN.md`
(commit `3e584fb`). Approved scope: M2 (artwork cutline engine) and M5 (order snapshot and email
outbox foundation) only.

Not in this work: catalogue records (M1), Studio integration (M3), checkout and payment, the
backend and providers (M6), product images and 3D. No existing product record, design, order or
approval is changed.

## M2: Artwork cutline engine

Module: `src/features/cutline/`. It is pure TypeScript, with no UI, no DOM and no network, and
nothing in the existing app imports it yet. M3 will connect it to the Studio.

| File | Purpose |
| --- | --- |
| `types.ts` | Artwork input, ink rule, mask, settings, issues, detection result, editable cutline, check report |
| `mask.ts` | Validates RGBA artwork and reads it into a separate ink mask (by transparency, or by a background colour the customer picks) |
| `raster.ts` | Analysis grid, exact Euclidean distance transform, grow and shrink, hole filling, 4-connected pieces, polygon rasterisation |
| `polygon.ts` | Tracing a region's outer outline, simplification (Ramer–Douglas–Peucker), smoothing (Chaikin), area and self-intersection checks |
| `settings.ts` | Settings validation and engine-only defaults |
| `detect.ts` | `detectCutline`: the outer silhouette with the cut offset |
| `check.ts` | `checkCutline`: the same checks for detected and edited cutlines |
| `edit.ts` | The editable cutline: move, insert, remove, replace, smooth, reset, confirm |
| `outline.ts` | `toTrimOutline`: the cutline as a schema v5 die-cut outline, for M3 |
| `index.ts` | Public API |
| `cutline.test.ts` | 27 unit tests |

### How it works

1. **Input.** RGBA pixels at print resolution: a decoded PNG, JPEG or WebP, or a design side
   rendered to pixels. Vector artwork has to be rendered to pixels first. The input is validated:
   its size, the pixel data length and format, the print resolution, and limits of 20 000 px per
   side and 120 million pixels.
2. **Ink.** By default, ink is any pixel at or above an alpha threshold. For artwork without
   transparency, the customer can pick the background colour and a tolerance. The engine never
   guesses the background, because white in the artwork can't be told apart from a white
   background.
3. **Silhouette.** The ink is laid on an analysis grid of at most 2048 px per side by default. A
   cell counts as ink if any ink pixel overlaps it, so the reduction never shrinks the artwork. Then:
   - specks below 1 mm² are left out and reported;
   - the ink is grown by the cut offset (exact distance), and inner holes are filled;
   - the result must be one piece;
   - the outer outline is traced, simplified and mapped back to artwork pixels.

   Before simplification the region is grown by the simplification tolerance as well, so the
   simplified cut never runs closer to the artwork than the offset.
4. **Checks** (`checkCutline`, also run by detection):
   - **Errors:** fewer than three points, missing positions, no enclosed area, a crossing or
     folded cutline, or more than 4000 points.
   - **Warnings:** artwork outside the cutline (with its area and location), and artwork closer
     to the cut than the safe margin.
   - **Clearance:** the least distance from the artwork to the cut is reported. It is negative
     when the cutline cuts into the artwork.
   - **Cutter limits:** narrow necks (opening by half the narrowest cuttable width) and tight
     gaps or inside corners (closing by the tightest inside radius) are checked only when the
     supplier's limits are given. Otherwise they are reported as pending.
5. **Editing.** Each edit returns a new frozen cutline with a higher revision. The detected outline
   is kept for "reset". Confirmation runs the check itself and records the confirmed revision.
   Any later edit makes the cutline unconfirmed again.
6. **Separation.** The cutline holds geometry only. The mask is a copy of the artwork, and a test
   confirms the artwork's pixels are unchanged after detection and checking.

### Detection results

| Code | Severity | When |
| --- | --- | --- |
| `invalid-image`, `invalid-settings` | error | The input or the settings can't be used |
| `empty` | error | No ink, or only specks |
| `disconnected` | error | Pieces the offset doesn't join, including pieces that touch only at a corner. Each piece's location is given |
| `self-intersecting`, `invalid-cutline`, `too-complex` | error | The cutline can't be used or checked |
| `no-transparency` | warning | Every pixel is ink, so the cut follows the image rectangle |
| `touches-edge` | warning | The artwork reaches the image edge and may have been cropped there |
| `specks-ignored` | warning | Small marks are left out of the cutline and would be cut off |
| `offset-below-safe-margin`, `inside-safe-margin` | warning | The cut runs closer to the artwork than the safe margin |
| `artwork-outside-cutline` | warning | An edit cuts into the artwork |
| `narrow-neck`, `tight-inner-corner` | warning | The shape is beyond the supplier's cutter limits |
| `supplier-limits-pending` | info | The cutter limits aren't confirmed, so those checks weren't run |

### Assumptions and open points for M2

- **No defaults for product decisions.** The cut offset and the safe margin have no defaults: each
  product sets them in M1 or M3.
- **Cutter limits come from the supplier (D4, D8).** Without them, the narrow-neck and
  tight-corner checks are reported as pending, never as passed.
- **The defaults are for precision only.** Simplification at 0.1 mm, a 2048 px analysis grid and
  1 mm² specks are not production rules. At 2048 px, an 18 × 12 in side is analysed at about
  0.22 mm per cell.
- **Holes are not cut.** Only the outer silhouette is cut, as the brief requires.
- **Separate pieces are refused.** They are never joined automatically. The customer joins them in
  the design or uses a larger offset.
- **No export format.** There is no cutline export format (SVG, DXF, PDF CutContour) until D8 is
  decided.
- **Who rasterises.** The engine takes pixels. M3 decides how a Studio side is rendered for it (the
  proof renderer already draws each side).

## M5: Order snapshot and email outbox foundation

Module: `src/features/orders/`. It doesn't depend on any backend and nothing in the app uses it
yet. It sends no email, calls no mail provider and takes no payment. Its only adapters are
in-memory ones for tests and development. Orders are **not** live.

| File | Purpose |
| --- | --- |
| `types.ts` | Snapshot input and output, production file references, email message and attachment types |
| `hash.ts` | SHA-256 (Web Crypto, so it runs in the browser and on a backend), content hashing over canonical JSON, deep-frozen copies |
| `snapshot.ts` | `createOrderSnapshot`, `verifyOrderSnapshot`, `matchesOrderedDesign`, input validation, private storage key rules |
| `artwork-store.ts` | The private artwork store contract (write once, expiring access tokens, no URLs) and an in-memory adapter |
| `manifest.ts` | The production manifest (print and cut layers, file names, pending decisions) and the choice between attachment and link |
| `email.ts` | The customer order confirmation and the production notice: text and HTML, escaped |
| `outbox.ts` | The email outbox (states, retries, idempotency, leases), plus an in-memory store and transport with failure simulation |
| `record.ts` | Save the order first, then queue its emails idempotently. Includes an in-memory order repository |
| `index.ts` | Public API |
| `orders.test.ts` | 34 unit tests |

### Order snapshot

- **Built on existing records.** It is built from what the app already has: the cart line
  (`CartLine`), its approval (`DesignApproval`) and the stored approved version.
- **Must match the approval.** The cart line has to match the approval: the version, the
  fingerprint, the variant, the SKU and the quantity. The stored version has to be the approved
  one. Otherwise the snapshot is refused, with every reason.
- **Nothing is invented.**
  - The order id comes from the order backend (M6). Only its characters are checked, so that it is
    safe in storage keys, file names and subjects.
  - The customer details, the delivery address (or null until checkout collects one) and the
    selected options in words are all required input.
  - Totals are only the sum of the line totals. Shipping and taxes belong to checkout.
- **What is frozen.** The approved document is frozen as a SHA-256 of its canonical JSON, so key
  order doesn't matter. Every production file is frozen as a private storage key, a SHA-256, a size,
  a media type and a format, which stays null while D8 is pending.
- **Production files.** Die-cut lines need a cutline file for every printed side. Other lines may
  not have one. Storage keys that are URLs, absolute paths, contain `..` or use backslashes are
  refused.
- **Integrity.** The snapshot is a deep-frozen copy that shares nothing with its input. Its
  `contentSha256` covers everything else, so `verifyOrderSnapshot` detects any later change.
  `matchesOrderedDesign` tells the ordered version apart from later edits.

### Private artwork storage

- Write once: the same bytes again are accepted, and different bytes under the same key are refused
  (`ArtworkConflictError`). Ordered artwork can't be replaced.
- Reads return copies. Access goes only through tokens that expire within 24 hours. Turning a token
  into a download link, behind authentication, is the backend's job (M6).

### Manifest and emails

- **Manifest.** It lists every file with its layer (`print` or `cut`), side, hash, size, format and
  delivery file name, tied to the order id and the snapshot hash. While any format is unconfirmed,
  it records "D8" as pending.
- **Delivery.** Files are attached within a total size budget, and sent as secure links beyond it.
  A linked file must have an https link that hasn't expired and doesn't contain its storage path.
  Otherwise the email isn't built.
- **Customer confirmation.** It contains:
  - the order id and the time of the order (India time);
  - each product with its options, including the size, its quantity and its price;
  - the items subtotal;
  - the customer's details and the delivery address;
  - the approved print artwork.

  It says nothing about payment, delivery dates or dispatch. Storage keys never appear in it.
- **Production notice.** It is sent to a team address supplied by configuration (none is
  configured yet). It lists print and cut files separately, marks cutlines "cut only, do not
  print", and includes the design and version ids, the hashes and any pending decisions.

### Outbox

- **States.** `pending` → `processing` → `sent`, or back to `pending` with exponential backoff, or
  `failed`. A failure is permanent after a permanent rejection or the last attempt. The defaults are
  6 attempts, from 1 minute up to 1 hour, and a 5-minute lease. These are starting values, not
  provider requirements.
- **Idempotency.** The job id is `<order id>:<kind>`. Queuing it again returns the existing job, and
  different content under the same key is refused. Every attempt passes the same idempotency key to
  the provider.
- **Sent means confirmed.** A job is marked sent only when the provider accepts it with a message
  id. An acceptance without one is retried.
- **No duplicate sends.**
  - Workers claim jobs under a lease and a claim id, so only one worker sends a job at a time.
  - A worker that stops answering loses the job when its lease expires.
  - If its result arrives late, it is ignored, but a confirmed send is still recorded.
- **Recovery.** `retryFailed` puts a failed job back in the queue and keeps its history.
  `recordOrderAndQueueEmails` saves the order before queuing:
  - if saving the order fails, nothing is queued;
  - if queuing fails, the order stays saved and running it again queues only what is missing;
  - a different order under an existing id is refused.

### What M6 still has to provide

- An order backend that issues order ids, stores snapshots and runs the outbox worker.
- Private object storage, and an authenticated download endpoint for access tokens.
- A real mail transport, chosen in D6, with an idempotency key on every send.
- Checkout, and the payment method chosen in D7.
- The production team's address.
- The production file generator (M4 in the plan; its format is D8).

## Test results

Run in the worktree on 17 Dec 2026.

| Check | Result |
| --- | --- |
| `npx vitest run src/features/cutline` | 27 passed |
| `npx vitest run src/features/orders` | 34 passed |
| `npx vitest run` (full suite) | 1424 passed, 1 failed: `text-inspector.test.tsx` timed out at 20 s under machine load, and passed alone (11/11). It is a known load-sensitive test, and the code under test is unchanged |
| `npm run typecheck` | Clean |
| `npm run lint` | Clean |
| `npm run build` | Succeeded |
| Playwright, desktop: business cards (preview, edge, 3D finish), mug (3D and 2D Studio), bottle, umbrella, flat products, approval, persistence, product options, shell | 129 passed, 3 skipped, 1 failed. The failure is `studio-flat-products.spec.ts:610`: a mug model was requested early. It passed 3 of 3 times when run alone, so it is load-related |

Nothing in the app imports `src/features/cutline` or `src/features/orders`, so the build and every
existing product experience run exactly the code they ran before. The mobile and tablet Playwright
projects and the accessibility suite were not run for this change.

## Decisions still open

- **D1** (prices) and **D2/D3** (records and sizes): needed for M1. Nothing in M2 or M5 depends on
  them.
- **D4** (construction) and the supplier's cutter limits: until they are given, the narrow-neck
  and tight-corner checks are reported as pending.
- **D5** (Acrylic Award and the "Custom Trophies" line): not affected.
- **D6** (backend platform, storage, mail provider) and **D7** (payment): needed for M6. M5 is
  written against interfaces so that only the adapters change.
- **D8** (production file format): file formats stay null and are reported as pending. No cutline
  export format has been written.

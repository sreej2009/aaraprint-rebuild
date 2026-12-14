# Product catalogue completion audit (25 launch products)

Status: **AUDIT ONLY, awaiting owner approval.** No source, catalogue, status, ordering, SKU, price
or option was changed. The only file added is this report.

Audited on 14 Dec 2026, branch `feat/business-cards-bc4-finish-3d` at `7fe5137` (BC-4), on the
production build (`npm run build`, served by `scripts/serve-build.mjs`) in Chrome.

---

## 1. Summary

**The site decides "Available" by list membership, not by verification.**
`src/lib/catalogue/launch.ts` lists 20 of the 25 launch products as **158 catalogue records**
(slugs); every listed record is Available, every other record (375) is Coming Soon. The other 5
launch products have **no catalogue record at all**.

**What was verified for all 158 records (production build):**

- Every record loads, shows its options, a price and a SKU; every variant has a price and a unique
  SKU (1,468 variants, 0 missing or duplicate SKUs, 0 zero prices).
- The **whole customer journey runs for all 158**: product page → Start designing → orientation →
  Studio → add text → upload an image → 2D Preview → Print check → download proof (PNG) → Continue →
  Review → Approve → design attached → Add to cart → cart line. 158 / 158, no console errors
  (foil and Spot UV cards need an element marked first, by design; rerun with a mark: both pass).
- **Phones (390 × 844, touch): 158 / 158** — product page, Studio and Preview fit without sideways
  scrolling.

**What is not complete:**

1. **Site-wide (all 25 products): no online order.** The cart is kept in this browser only;
   checkout, sign-in, accounts and "Saved designs" are placeholder pages (Phase 6). The cart says
   "Online checkout is being rebuilt — contact us". The approved artwork never reaches the business
   through the site (only a proof PNG the customer can download). The header's **Sign in** opens a
   placeholder page.
2. **Product-level gaps in 72 of the 158 Available records** (§4): the print area doesn't follow an
   ordered size or shape, a double-sided order can't design its back, die-cut shapes have no
   outline, folds/pages are missing, garment and box products can't be shown, and the stock colour
   isn't shown where it changes the print.
3. **5 launch products have no catalogue record** (Acrylic Nameplates, Machine Nameplates, Laser
   Engraved Tags, Custom Trophies, Medals).
4. **Ordering is not guaranteed**: the default ("Recommended") view puts Available first, but price,
   newest and name sorts and **search** can show Coming Soon before Available (§7).
5. **"Pay on delivery" is promised** on every product page, the utility bar, the footer and the SEO
   description; the owner confirmed (4 Dec 2026) that Aaraprint doesn't offer it.

### Two verdicts

| Verdict | Rule | Result |
|---|---|---|
| **Strict** (the brief's rule) | Available only when the complete customer-facing workflow, including ordering, is implemented and verified | **0 Available, 25 Coming Soon** — no product can be ordered online (item 1) |
| **Product-level** | Everything the product itself needs works and is verified; ordering is the site-wide "contact us" path until Phase 6 | **11 Available, 14 Coming Soon** (86 records stay Available, 72 move to Coming Soon) |

**Owner decision needed (D1):** which verdict governs. The recommendation (§9) is the
product-level verdict **plus** honest site-wide copy (no checkout yet, contact to order, no pay on
delivery), because the strict verdict would leave the website with nothing marked Available.

---

## 2. All 25 products and their verified status

Product-level verdict. "Records" = catalogue records mapped to the product today (all Available
today). "Ready" = records that pass every product-level check; the rest should move to Coming Soon.

| # | Category | Product | Records | Ready | Verified status | Main reason |
|---:|---|---|---:|---:|---|---|
| 1 | Stationery | Business Cards | 26 | 16 | **AVAILABLE** (16) | 10 shapes/materials incomplete (§4.1) |
| 2 | Stationery | Flyers and Brochures | 14 | 5 | **AVAILABLE** (5) | double-sided back missing, folds, pages, size (§4.2) |
| 3 | Stationery | Letterheads | 4 | 4 | **AVAILABLE** | — |
| 4 | Stationery | Envelopes | 2 | 0 | **COMING SOON** | address window not shown (§4.4) |
| 5 | Stationery | Bill Books | 1 | 1 | **AVAILABLE** | — (numbering to confirm, §4.5) |
| 6 | Labels | Product Stickers | 1 | 1 | **AVAILABLE** | — |
| 7 | Labels | Roll Labels | 2 | 0 | **COMING SOON** | shape option not applied (§4.7) |
| 8 | Labels | Industrial Safety Labels | 1 | 1 | **AVAILABLE** | — |
| 9 | Signs | Vinyl Banners | 1 | 0 | **COMING SOON** | size option not applied (§4.9) |
| 10 | Signs | Roll-up Standees | 4 | 0 | **COMING SOON** | width/size option not applied (§4.10) |
| 11 | Signs | Acrylic QR Stands | 1 | 0 | **COMING SOON** | size option not applied (§4.11) |
| 12 | Signs | Acrylic Nameplates | 0 | 0 | **COMING SOON** | no catalogue record |
| 13 | Industrial | Machine Nameplates | 0 | 0 | **COMING SOON** | no catalogue record |
| 14 | Industrial | Laser Engraved Tags | 0 | 0 | **COMING SOON** | no catalogue record |
| 15 | Awards | Custom Trophies | 0 | 0 | **COMING SOON** | no catalogue record |
| 16 | Awards | Medals | 0 | 0 | **COMING SOON** | no catalogue record |
| 17 | Merchandise | Keychains | 4 | 1 | **AVAILABLE** (1) | shapes, sides, options (§4.17) |
| 18 | Merchandise | Mugs | 8 | 6 | **AVAILABLE** (6) | two-tone and insulated mugs (§4.18) |
| 19 | Merchandise | Notebooks | 3 | 1 | **AVAILABLE** (1) | cover print area wrong (§4.19) |
| 20 | Merchandise | Pens | 49 | 49 | **AVAILABLE** | — |
| 21 | Merchandise | T-shirts | 13 | 0 | **COMING SOON** | garment and colour not shown (§4.21) |
| 22 | Merchandise | Caps | 11 | 0 | **COMING SOON** | garment, colour, embroidery (§4.22) |
| 23 | Packaging | Paper Bags | 5 | 1 | **AVAILABLE** (1) | sizes, kraft stock (§4.23) |
| 24 | Packaging | Gift Boxes | 2 | 0 | **COMING SOON** | no box layout (dieline) (§4.24) |
| 25 | Packaging | Custom Cartons | 6 | 0 | **COMING SOON** | no box layout (dieline) (§4.25) |

### Summary table

| Category | Total | Available | Coming Soon |
|---|---:|---:|---:|
| Stationery | 5 | 4 | 1 |
| Labels | 3 | 2 | 1 |
| Signs | 4 | 0 | 4 |
| Industrial | 2 | 0 | 2 |
| Awards | 2 | 0 | 2 |
| Merchandise | 6 | 4 | 2 |
| Packaging | 3 | 1 | 2 |
| **Total** | **25** | **11** | **14** |

Under the strict verdict every row is 0 Available.

Thin lines to note: Keychains, Notebooks and Paper Bags stay Available on **one** record each. If
the owner prefers a line to be Available only when most of its records are ready, those three move
to Coming Soon too (**D2**), giving 8 Available / 17 Coming Soon.

---

## 3. Lists

### 3.1 Completed (product-level) — 86 records

| Product | Records that stay Available |
|---|---|
| Business Cards (16) | standard, classic, bulk, matte, glossy, premium-matte, velvet-touch, premium-plus, qr-code, rounded-corner¹, square, linen-textured, extra-thick, foil, spot-uv, non-tearable |
| Flyers and Brochures (5) | flyer-a5-heavyweight, flyer-a5-recycled, flyer-a6-mini, flyer-dl-slim, flyer-standard |
| Letterheads (4) | stationery-letterheads-standard, stationery-letterhead, stationery-letterheads-bulk, stationery-letterhead-pads-custom |
| Bill Books (1) | stationery-bill-books-standard |
| Product Stickers (1) | sticker-label-product-packaging |
| Industrial Safety Labels (1) | sticker-label-industrial |
| Keychains (1) | stationery-keychain-light |
| Mugs (6) | gift-mug-custom-black, gift-mug-custom-decorative, gift-mug-magic-colour-change, gift-mug-personalised, mug-classic-photo, mug-large-latte-15oz² |
| Notebooks (1) | stationery-notebook-hardcover |
| Pens (49) | all 49 (pen-recycled-paper² has no product photo) |
| Paper Bags (1) | bag-paper-laminated |

¹ Minor gap: the 6 mm Corner Radius option is shown in 3D but the 2D print area keeps the
profile's ≈3 mm corner. Fix listed in §8 (small).
² Minor gap: no product photo (designs on the flat print area, with a note). Print is correct.

### 3.2 Coming Soon — 14 products, 72 records to move

| Product | Records to move to Coming Soon |
|---|---|
| Business Cards (10) | circle, oval, leaf, custom-shape, kraft, eco-recycled, pearl, transparent, diamond, magnetic |
| Flyers and Brochures (9) | flyer-a4-standard, flyer-a5-matte, flyer-a5-standard, flyer-bulk, flyer-booklet, flyer-brochure, brochure-bifold-a4, brochure-trifold-a4, brochure-zfold-a4 |
| Envelopes (2) | stationery-envelopes-standard, stationery-envelope-dl |
| Roll Labels (2) | label-roll-product, packaging-label-roll |
| Vinyl Banners (1) | banner-vinyl-standard |
| Roll-up Standees (4) | standee-rollup-retractable, sign-standee-rollup, sign-standee-fabric-elegant, sign-standee-tabletop |
| Acrylic QR Stands (1) | sign-qr-code-stand |
| Keychains (3) | stationery-keychain-acrylic, stationery-keychain-oval-metal, flyer-custom-keychain |
| Mugs (2) | mug-insulated-travel, mug-two-tone-colour |
| Notebooks (2) | stationery-notebook-a4, stationery-notebooks-personalised |
| T-shirts (13) | all 13 |
| Caps (11) | all 11 |
| Paper Bags (4) | flyer-paper-bag, pkg-bag-paper-custom, bag-paper-kraft, sign-paper-bag-full-print |
| Gift Boxes (2) | packaging-rigid-gift-box, pkg-box-pull-out |
| Custom Cartons (6) | pkg-box-auto-lock-bottom, pkg-box-chocolate-bar, pkg-box-lock-bottom, pkg-box-popcorn, pkg-box-soap, pkg-box-tuck-top |
| Not in the catalogue (5 products) | Acrylic Nameplates, Machine Nameplates, Laser Engraved Tags, Custom Trophies, Medals |

---

## 4. Missing functionality, product by product

What works for **every** record (verified, §6): page, options, price and SKU, Studio editor
(text, upload, images), 2D Preview, Print check and proof download, Review and approval, design
saved in this browser, add to cart, cart page, phone layout. Below are only the gaps.

Site-wide gaps (all 25): no checkout or order submission; no accounts (designs and cart live in one
browser; "Sign in", "Your account", "Saved designs" are placeholder pages); no print-file handoff to
the business; "Pay on delivery" claimed. See §5.

### 4.1 Business Cards (26 records; 16 ready)

- 3D works for 15 cards (BC-1/2/4) and is not required for flat cards; 11 have 2D only.
- **circle, oval:** the Diameter / Oval Style option changes the real size, but the Studio keeps
  one design area and says "The printed size for your … choice isn't available here".
- **leaf, custom-shape:** no die line. The Studio uses a rounded rectangle as a stand-in; there is
  no leaf outline and no way to upload a customer's cut path (BC integration plan §1, rows 72–73).
- **kraft, eco-recycled ("Natural Kraft"), pearl (3 shades):** designed on white; the stock colour
  isn't shown, so colours and white areas print differently from what the customer sees.
- **transparent:** clear plastic needs a white-ink layer; no white-ink authoring.
- **diamond:** "Crystal-Edge Foil" is offered but unspecified, and the card has no foil marking
  (BC-3 eligibility excludes it); shimmer isn't modelled.
- **magnetic:** the back is a magnet, but the Studio offers a printable Back side.
- **rounded-corner (minor, stays):** 2D corner doesn't follow the 6 mm option (3D does).

### 4.2 Flyers and Brochures (14; 5 ready)

- **flyer-a4-standard, flyer-a5-matte, flyer-a5-standard:** the "Sides: Double-sided" option costs
  ₹80 more (₹449 → ₹529 for 100 A4), but the Studio offers **one side only** — the back can't be
  designed (verified in the browser).
- **flyer-bulk:** Size A6/A5/A4 doesn't change the design area (one A5-sized area).
- **brochure-bifold-a4, brochure-trifold-a4, brochure-zfold-a4, flyer-brochure:** flat A4 front and
  back with **no fold lines or panel guides**; flyer-brochure's Fold Type (bi/tri) changes nothing.
- **flyer-booklet:** sold as 8/16/24 pages; the Studio has a Front and a Back only.
- All 14 show "On-product view for this product isn't available yet" in the Studio footer (a wording
  issue for flat products, §5).

### 4.3 Letterheads (4; 4 ready)

Complete at product level. Opens on Uploads, front only, A4 at 300 DPI.

### 4.4 Envelopes (2; 0 ready)

- "Window: Address Window" is offered but the window isn't shown in the Studio, so artwork can be
  placed where the window is cut out.

### 4.5 Bill Books (1; 1 ready)

Complete at product level (A5 front/back). The catalogue says "duplicate bill books with carbonless
copy sheets"; serial numbering isn't an option in the catalogue — confirm with the printer how
numbering is ordered (not invented here).

### 4.6 Product Stickers (1; 1 ready)

Complete at product level. Note: a printable Back side is offered (as on the original); confirm the
printer prints sticker backs. Shows the "on-product view isn't available yet" note.

### 4.7 Roll Labels (2; 0 ready)

- Shape (Rectangle / Rounded Rectangle / Circle) doesn't change the design area: a circle label is
  designed on a rectangle.

### 4.8 Industrial Safety Labels (1; 1 ready)

Complete at product level (same notes as 4.6).

### 4.9 Vinyl Banners (1; 0 ready)

- Size 3×2 / 4×3 / 6×3 / 8×4 ft doesn't change the design area (3:2): an 8×4 ft (2:1) banner is
  designed in the 3×2 ft shape.

### 4.10 Roll-up Standees (4; 0 ready)

- Stand Width 80 / 100 / 120 cm (and the tabletop's Size) don't change the design area.

### 4.11 Acrylic QR Stands (1; 0 ready)

- Size 4×6 / 5×7 in doesn't change the design area. (QR code tool itself works.)

### 4.12–4.16 Acrylic Nameplates, Machine Nameplates, Laser Engraved Tags, Custom Trophies, Medals

- **No catalogue record, product page, options, prices, SKUs or Studio profile.** Nothing is
  substituted (launch.ts `MISSING_LAUNCH_LINES`). Closest existing records — "Star Performer Awards"
  (plaques) and "Awards" (certificates), both Coming Soon — are not trophies or medals and must not
  stand in for them. Engraving (laser, metal) has no Studio mode.
- Needed from the owner/supplier: product definitions, sizes, materials, options, prices and SKUs.

### 4.17 Keychains (4; 1 ready)

- **stationery-keychain-acrylic:** "custom-shaped … printed both sides", but the Studio offers one
  side and a rounded-square stand-in shape (no cut outline).
- **flyer-custom-keychain:** "custom shaped" — no cut outline.
- **stationery-keychain-oval-metal:** an oval keychain designed on a rounded rectangle.
- All four offer "Material: Acrylic / Metal" whatever their name says (catalogue inconsistency, §8).

### 4.18 Mugs (8; 6 ready)

- On a product photo for 5 mugs; 3D for 3 (personalised, classic photo, custom black).
- **mug-two-tone-colour:** exterior Red/Blue/Green/Yellow, no photo — the colour the print sits on is
  never shown.
- **mug-insulated-travel:** stainless Silver/Matte Black body, no photo — same problem.
- mug-large-latte-15oz: no photo (minor; 15 oz print area is correct); stays.

### 4.19 Notebooks (3; 1 ready)

- **stationery-notebook-a4 ("Notebook A4 Size")** and **stationery-notebooks-personalised** have a
  cover design area of 76 × 102 mm — far smaller than A4. Data error to confirm with the supplier.
- stationery-notebook-hardcover: 293 × 216 mm wrap cover; complete.

### 4.20 Pens (49; 49 ready)

Complete at product level: 48 on a product photo; pen-recycled-paper has no photo (minor).

### 4.21 T-shirts (13; 0 ready)

- The garment view isn't imported: customers design a flat print area and the Studio says the
  on-product view "isn't available yet". The chosen **shirt colour is never shown**, so a design
  can be made for the wrong background (black text on a black shirt).
- Size, Colour and Print Placement are catalogue options with their own SKUs and prices (default
  variant priced and carted in the journey; other variants not driven one by one).

### 4.22 Caps (11; 0 ready)

- Same as T-shirts (no cap view, colour not shown). Embroidered caps are designed as print:
  embroidery limits (thread colours, minimum detail) aren't modelled.

### 4.23 Paper Bags (5; 1 ready)

- **flyer-paper-bag, sign-paper-bag-full-print:** Size / Bag Size don't change the design area.
- **bag-paper-kraft, pkg-bag-paper-custom ("Kraft Brown"):** kraft stock not shown.
- No bag view (gusset, handles); the "isn't available yet" note shows.
- bag-paper-laminated: front/back panels, finish choice; complete at product level.

### 4.24 Gift Boxes (2; 0 ready)

- A box is designed as one rectangle per side ("Front"/"Back"): **no dieline, panels, glue flaps or
  lid**; pull-out box Size doesn't change the area. A separate Packaging 3D spike exists on its own
  branch (not merged, not touched).

### 4.25 Custom Cartons (6; 0 ready)

- Same as 4.24 for all six; Size options of three boxes don't change the area.

---

## 5. Site-wide gaps (all products)

| Gap | Evidence | Effect |
|---|---|---|
| No checkout, no order submission | `routes.ts` `planned('checkout')`; cart page "Online checkout is being rebuilt … contact us" | No product can be ordered online |
| No accounts | `features/account/account.ts` (`noAccounts`); `/login`, `/account`, `/account/designs` are placeholder pages | Designs and cart exist only in one browser; header **Sign in** leads to a placeholder |
| No print-file handoff | cart line refers to a design in this browser's IndexedDB; proof is a PNG download; plates not downloadable (BC-3 U6) | The business never receives artwork through the site |
| "Pay on delivery" | `purchase-panel.tsx` (every product), `utility-bar.tsx`, `site-footer.tsx`, `lib/seo.ts`, `planned.tsx` | False promise (owner, 4 Dec 2026) |
| Media library hosting | `lib/media.ts`: product photos and Studio mockups come from `VITE_MEDIA_BASE_URL` (CDN), not the repo | Production needs the media CDN; GitHub Pages preview has no photos |
| "On-product view isn't available yet" | `workspace.ts` `workspaceNote`; 62 of 158 records | Reads as unfinished on flat products (flyers, stickers) |

---

## 6. Evidence and test results

### 6.1 Tests run for this audit (production build, Chrome)

| Check | Scope | Result |
|---|---|---|
| Data scan (site's own modules: launch, registry, pricing, validation, workspace, product view, 3D) | 158 records | 158 records, 158 Studio profiles, 158 workflows; 1,468 variants priced; 0 missing/duplicate SKUs; 0 zero prices; only issue at start: "Choose an orientation" (asked by the entry dialog, expected) |
| Customer journey (§1) | 158 records, desktop 1440 × 900 | **158 / 158** (foil and Spot UV with an element marked); median 6.8 s; 0 console errors |
| Phone (390 × 844, touch, DPR 3) | 158 records | **158 / 158**: product page, Studio, Preview fit; 0 console errors |
| Ordering on listings | 20 listings, page 1 | 14 Available-first; **6 mixed** (clothing sorted by price; search "card", "label", "bag", "mug", "box") |
| Studio sides | flyers, bill book, notebook, keychain | double-sided flyers: one side only; acrylic keychain: one side |
| Unit (Vitest) | catalogue, listing, workflow, product page, cart, profiles | 16 files, 155 / 155 |
| Unit (Vitest), full suite | whole repo, run today before the BC-4 commit | 104 files, 1,267 / 1,267 |
| Playwright | `launch-catalogue.spec.ts`, `catalogue.spec.ts` | 37 passed, 1 skipped (by design) |

Journey and phone scripts ran outside the repo (scratchpad), each product in a fresh browser
context; nothing in the repo was written.

### 6.2 Existing browser-test coverage per product (before this audit)

No browser test at all: Bill Books, Product Stickers, Roll Labels, Industrial Safety Labels,
Roll-up Standees, Acrylic QR Stands, Keychains, Paper Bags, Gift Boxes. Entry/options only:
Envelopes, Notebooks, T-shirts, Custom Cartons. Deep coverage: Business Cards, Mugs, Pens.

### 6.3 Files inspected

- Availability and listings: `src/lib/catalogue/launch.ts`, `src/features/catalogue/listing.ts`,
  `listing-view.tsx`, `product-card.tsx`, `src/routes/search.tsx`, `src/features/home/featured.ts`,
  `src/features/home/content.ts`, `category-discovery.tsx`.
- Product page and cart: `src/routes/product.tsx`, `src/features/product/purchase-panel.tsx`,
  `src/features/cart/cart.ts`, `cart-page.tsx`, `src/features/account/account.ts`,
  `src/routes.ts`, `src/routes/planned.tsx`.
- Workflow: `src/features/product-workflow/{families,registry,pricing,validation,entry,configuration}.ts`,
  `src/data/generated/studio/product-families.json`.
- Studio: `src/features/studio/workspace/workspace.ts`, `product-view/product-view.ts`,
  `product-view/dev-fixtures.ts`, `preflight/print-status.ts`, `profile/types.ts`,
  `shell/side-controls.tsx`, `preview-3d/product-3d.ts`, `src/lib/media.ts`.
- Data: `public/api/v1/catalogue/products/*.json` (158 launch records, 533 total),
  `public/api/v1/studio/*.json` (profiles), `src/data/generated/studio/product-view-placements.json`.
- Copy: `src/components/shell/{utility-bar,site-footer}.tsx`, `src/lib/seo.ts`.
- Plans: `docs/research/BUSINESS_CARD_INTEGRATION_PLAN.md`, BC-2/3/4 plans.

---

## 7. Display ordering today

| Place | Rule today | Available first? |
|---|---|---|
| Category and "View all", Recommended (default) | `sortProducts`: orderable → featured → new → catalogue order | **Yes** |
| Price low/high, Newest | availability only as a tie-breaker | **No** (verified: clothing by price) |
| Name A–Z | availability ignored | **No** |
| Search (relevance) | relevance order kept (`preserveOrder`) | **No** (verified: 5 queries) |
| Availability filter | All / Available / Coming Soon chips | works |
| Homepage featured products | Available only | yes |
| Homepage category tiles | fixed order; Umbrellas, Photo Gifts, Stamps tiles lead to mostly Coming Soon | n/a |
| Coming Soon product page | browse only: no Start designing, no cart | works (tested) |

---

## 8. Catalogue inconsistencies

1. **Status = list membership**: 158 records Available without any verification gate; 72 have the
   gaps in §4.
2. **Double-sided flyers can't design the back** (3 records, +₹80).
3. **Size/shape options not applied to the design area** (19 Available records): business-card
   circle, oval, leaf, rounded-corner; flyer-bulk; 2 roll labels; vinyl banner; 4 standees; QR stand;
   2 paper bags; pull-out box; auto-lock, lock-bottom and popcorn boxes.
4. **Stand-in shapes**: leaf and custom-shape cards and the oval metal keychain are rounded rectangles.
5. **Notebook cover area**: "Notebook A4 Size" and "Personalised Notebooks" 76 × 102 mm.
6. **Keychains**: all four offer "Material: Acrylic / Metal" regardless of name; "Acrylic Keychains"
   says "printed both sides" but has one side.
7. **Magnetic card** offers a printable back.
8. **Possible duplicate records** (same price list, options and print area; names differ — confirm):
   gift-mug-personalised ~ mug-classic-photo; gift-mug-custom-decorative ~ mug-large-latte-15oz;
   pen-executive-metal-ball ~ pen-executive-roller. (Known duplicates already handled in
   `LAUNCH_DUPLICATES`: sign-banner-vinyl, business-card-raised-foil, mug-magic-colour-change.)
9. **Lines spread across site categories**: Paper Bags across 4 category/type paths (marketing
   print, signs, packaging, bags); Keychains across 2 (flyer-custom-keychain under promotional print);
   Flyers and Brochures sit under "Signs, posters & marketing materials", not Stationery.
10. **Registry 3D flags**: the workflow registry marks 35 launch records as having had 3D on the
    original site; 18 have 3D here (15 cards, 3 mugs). Internal data only, not shown to customers.
11. **"Pay on delivery"** in 5 places (§5).
12. **5 launch products with no record** (§4.12–4.16).

---

## 9. Recommended implementation plan (after approval)

### 9.1 Owner decisions first

| # | Decision | Recommendation |
|---|---|---|
| D1 | Strict or product-level verdict | Product-level, with honest site-wide copy |
| D2 | Lines with one ready record (Keychains, Notebooks, Paper Bags) | Keep Available (record-level rule), or move the whole line |
| D3 | "Pay on delivery" copy | Remove everywhere (separate small change) |
| D4 | The 5 missing products | Show nothing until real records exist, or add Coming Soon entries without prices/SKUs (needs owner-provided names and pictures) |
| D5 | Ordering scope | Available first in every sort and in search, Coming Soon after, each group in its existing order |

### 9.2 Safest way to move unfinished products to Coming Soon and keep finished ones first

1. **One switch only.** Change `LAUNCH_LINES` in `src/lib/catalogue/launch.ts` (remove the 72 slugs
   of §3.2). No catalogue file, SKU, price, option or URL changes; Coming Soon records stay listed,
   searchable and reachable (existing behaviour and tests).
2. **Ordering.** Make availability the **first** sort key for every sort (price, newest, name) and
   for search results, keeping each group's existing order (stable sort) — `listing.ts`
   `sortProducts` and the search route.
3. **Tests.** Update `launch-catalogue.spec.ts` counts (158 → 86 Available, 375 → 447 Coming Soon)
   and `launch.test.ts`; add ordering tests for every sort and search, desktop and phone; keep the
   Coming Soon page tests.
4. **Regression.** Full unit, component, TypeScript, lint, build and Playwright; the 86 remaining
   records' journeys rerun.
5. **Copy (separate approval).** Remove "Pay on delivery"; consider rewording the "on-product view
   isn't available yet" note for flat products.

### 9.3 Order for completing the remaining products

| Step | Work | Records restored | Size |
|---|---|---:|---|
| 1 | Double-sided flyers: offer the back when Double-sided is chosen | 3 | small |
| 2 | Magnetic card front only; envelope window guide | 1 + 2 | small |
| 3 | Size/shape options drive the design area (banners, standees, QR stand, roll labels, flyer-bulk, circle/oval cards, 6 mm corners, 2 paper bags; box sizes too, though boxes also need step 10) — needs the printed size per option from the supplier | 13 | medium |
| 4 | Data fixes from the supplier: notebook cover sizes; oval metal keychain outline (oval, real size); keychain materials | 3 | small (data) |
| 5 | Brochure fold/panel guides; booklet pages | 5 | medium |
| 6 | Stock appearance: kraft, eco, pearl; transparent with white ink; diamond spec | 5 + 2 bags | medium–large |
| 7 | Mugs: two-tone and insulated photos/colour | 2 | medium (needs cleared photos) |
| 8 | Apparel: T-shirt and cap views with the chosen colour; embroidery rules | 24 | large |
| 9 | Die-cut outlines: leaf library, customer cut-path upload (custom card, custom and acrylic keychains; acrylic printed both sides) | 4 | large |
| 10 | Packaging: dielines for gift boxes and cartons (coordinate with the Packaging spike) | 8 | large |
| 11 | New products: Acrylic Nameplates, Machine Nameplates, Laser Engraved Tags, Custom Trophies, Medals (records, options, prices, Studio modes incl. engraving) | 5 lines | large, needs owner data |
| — | Site-wide Phase 6: checkout, accounts, artwork handoff | all | large |

Nothing above changes until the owner approves.

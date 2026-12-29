# New calendar, award and standee products: Blender assets and suggested pricing

**Date:** 19 December 2026. **Branch:** `feat/calendars-awards-order-artwork`. **Status:** staging only. No product page, listing or Studio screen changed.

**Update, 29 December 2026:** the owner asked for the five calendars to be Available, at prices below the suggestions. They are about 20% lower and marked `launch` in `pricing.json`; BL-17, which had no suggestion, is priced like the die-cut calendar of the same size. The award and standee stay Coming Soon without a price.

**Update, 26 December 2026** (branch `feat/remove-studio-download-proof`): the products are now in the catalogue as Coming Soon, seven in all because BL-17 is included, and none shows a price. BL-14, BL-15 and BL-17 were finished at the owner's request and their pictures still wait for the owner's review. All pictures moved to `public/product-images/`. The rest of this report describes 19 December.

## 1. What this step does

- It maps the Blender deliverables BL-11 to BL-17 to the planned products, and records each one's approval status as its handoff file gives it.
- It converts the renders of the owner-approved deliverables to WebP.
- It prepares suggested INR selling prices with quantity tiers for the six calendar, award and standee products, in a configuration file.

The six products are not in the catalogue yet, so nothing is shown on the site. Their pictures are staged in `scripts/catalogue/new-products/images/`, outside `public/`.

## 2. Deliverable status

The Blender project (`aaraprint-3d-lab`) was read only and nothing in it was changed. The source files are checked against each deliverable's `SHA256SUMS.txt` before conversion.

| ID | Product (working slug) | Status in the handoff | Integrated |
|---|---|---|---|
| BL-11 | Acrylic wall calendar (`calendar-acrylic-wall`) | Approved provisionally, 17 Dec 2026 | Yes, 3 pictures |
| BL-12 | Wiro-bound wall calendar (`calendar-wall-wiro`) | Approved provisionally, 17 Dec 2026 (recorded in the BL-13 handoff) | Yes, 3 pictures |
| BL-13 | Die-cut wall calendar (`calendar-die-cut`) | Version 1 approved provisionally, 19 Dec 2026. Version 2 is waiting for review | Yes, version 1 only, 4 pictures |
| BL-14 | Acrylic table calendar (`calendar-table-acrylic`) | Finished, waiting for the owner's review | No |
| BL-15 | Acrylic award (`award-acrylic`) | Incomplete: no handoff or notes, only a draft render and a mask | No |
| BL-16 | Acrylic photo standee (`gift-standee-acrylic`) | Approved provisionally, 17 Dec 2026 | Yes, 3 pictures |
| BL-17 | Tamil daily calendar (`calendar-daily-tamil`) | Finished, waiting for the owner's review. An almanac publisher must check its content | No |

All construction values in every deliverable are provisional and not supplier-verified. Slugs are the Blender working names; the final names are chosen when the products enter the catalogue.

## 3. Pictures

There are 13 WebP files at 1000 × 1000 px with a transparent background, made from the approved PNG renders. Each is between 40 and 118 KB, below the site's 160 KB listing limit. `scripts/catalogue/new-products/assets.json` records each picture's source file, SHA-256 checksum and alt text.

To make them again: `python scripts/catalogue/new-products/convert-renders.py ../aaraprint-3d-lab/product-images/calendar-award-models`

No picture from the old Aaraprint website was used. The existing product pictures in `public/product-images/` are unchanged.

## 4. Suggested pricing

The suggested prices are in `scripts/catalogue/new-products/pricing.json`. `src/lib/catalogue/new-product-pricing.ts` reads a price for a product, size and quantity from that file, so no price is written into the user interface.

**Assumptions:**

- These are suggestions for the owner to review. They are estimated from typical retail prices of Indian online print shops in December 2026.
- No supplier quote, cost or margin is confirmed.
- Prices are per piece and include GST, as customers see them. Whether GST is included still has to be confirmed.
- Shipping is extra.
- A tier applies from its minimum quantity upwards.
- Paper calendars have minimum orders of 10 (wiro-bound) and 25 (die-cut). Acrylic products start from 1 piece.
- Prices depend on the provisional materials listed in each entry's `basis` field, such as 3 mm acrylic and white ink.

**Price for one piece at the smallest quantity tier:**

| Product | Sizes (in) | First tier, per piece |
|---|---|---|
| Acrylic wall calendar | 8×6 / 12×8 / 15×10 / 18×12 | ₹499 / ₹699 / ₹949 / ₹1,299 from 1 |
| Wiro-bound wall calendar | 15×10 / 18×12 | ₹299 / ₹379 from 10 |
| Die-cut wall calendar | 12×8 / 15×10 / 18×12 | ₹149 / ₹189 / ₹239 from 25 |
| Acrylic table calendar | 6 / 8 / 10 | ₹399 / ₹499 / ₹649 from 1 |
| Acrylic award | 8 / 11 / 14 | ₹899 / ₹1,299 / ₹1,799 from 1 |
| Acrylic photo standee | 4 / 6.5 / 9 | ₹399 / ₹599 / ₹849 from 1 |

Prices fall at larger quantities. For example, the 12×8 in acrylic wall calendar costs ₹469 a piece from 50.

All existing product prices are unchanged.

## 5. Studio integration points (inspected, not changed)

| Need | Existing part to reuse |
|---|---|
| Customer artwork upload and image replacement | Studio Uploads tool and the asset library (`src/features/studio/assets/`) |
| Cut to the artwork (die-cut calendar, standee, award) | M2 cutline engine (`src/features/cutline/`) and M3 Studio cutline UI (`src/features/studio/cutline/`), turned on by `cutline` in the product's Studio profile (`StudioProfile.cutline` in `src/features/studio/profile/types.ts`) |
| Size selection | Product configuration and print sizes (`scripts/catalogue/print-sizes.json`, applied by `apply-print-sizes.mjs`) |
| Studio profiles | `scripts/studio/build-studio-profiles.mjs` |
| Previews | The existing 2D product preview; 3D is not planned for these products |

No new Studio code was written. Saved designs, fingerprints and approvals are unchanged.

## 6. Validation

| Check | Result |
|---|---|
| `src/lib/catalogue/new-products.test.ts` | 7 tests passed. They check the mapping, that only approved deliverables are integrated, the WebP files, that the catalogue still has 533 products, the tier rules and the price lookup |
| Typecheck | Passed |
| Lint (oxlint) | Passed, no warnings |
| Production build | Passed |
| Full unit suite | 1449 of 1453 passed. 4 tests timed out at 5 s: `product-geometry`, `entry`, `registry` and `validation`. Each loops over all 532 Studio profiles or catalogue products, and none touches the new files. Run again on their own, all 55 tests in those 4 files passed. The timeouts are load-related, not caused by this change |

No browser (Playwright) tests were run, because no page or Studio screen changed.

## 7. Remaining work and blockers

1. **Catalogue entries (M1).** The six products need catalogue records and the owner's choices of final names, categories, sizes and options. Until then they are not shown on the site. When they are added, they stay Coming Soon until the prices and supplier details are confirmed.
2. **Owner review of BL-14 and BL-17, and completion of BL-15.** Their pictures are not integrated.
3. **BL-13 version 2** is waiting for review. Version 1 is used for now.
4. **Prices.** The owner must confirm or change the suggested prices, and whether GST is included.
5. **Supplier specifications (D4)** and **production files (D8)** are still pending.
6. **Studio profiles** for the new products, including their `cutline` specifications, wait for D4.

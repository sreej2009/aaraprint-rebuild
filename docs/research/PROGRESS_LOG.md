# Progress log: calendars, awards and order artwork

**Branch:** `feat/calendars-awards-order-artwork`. Later work has its own branches, named in each entry. Merging and deployment wait for the owner's explicit approval.

Each session adds an entry at the top. Work is listed as completed, provisional, pending or blocked.

## 29 December 2026: calendars on sale, orders, vendors and the Products menu

**Branch:** `feat/admin-vendor-orders`, started from `c9eb9d9`.

**Completed**

- Five calendars are Available with quantity prices, about 20% below the suggestions: 163 Available, 377 Coming Soon.
- Checkout without online payment (`/checkout`): contact and address, then the order is frozen as a snapshot and its print files are made from the approved design (one PNG per designed side, with bleed, at print size; foil and spot UV also get a finish plate).
- Admin (`/admin`): orders, assigning each item to a vendor (those who make the product come first), a needed-by date and instructions, vendors with their own login, and product edits (name, descriptions, prices, Available or Coming Soon).
- Vendors (`/vendor`): sign in, see only their own work without the customer's details or prices, download the print files, and move the work from accepted to dispatched, or decline it.
- “Products” and every category in the header menus are links now. Hovering still opens the menu; the arrow opens it by keyboard or touch. The phone menu starts with All products.

**Checks**

- Type check, lint and build passed. Unit tests: 1469 of 1469.
- Full browser suite: 599 passed, 657 skipped (tests meant for another screen size), 2 failed. The phone print-check test missed 44 px by a rounding error and passed when run again. Umbrella preview test 13 (Escape closes the preview) fails when the computer is busy (4 of 6) and passed 3 of 3 on its own: a button tooltip that is still closing takes the first Escape, and a second Escape closes the preview. This change does not touch the preview or the tooltips; the test should wait for the tooltip.
- After the last change (what a vendor reads about the chosen options), the order, menu and approval tests ran again and passed. The whole suite was not repeated.

**Provisional**

- Orders, vendors and product edits stay in one browser: a demo to show vendors, chosen by the owner until a server is bought. Checkout and every admin page say so. The admin page has no password yet, and the vendor login only separates the pages.
- The calendar prices are the owner's launch prices, not supplier-verified.

**Pending**

- A server with real accounts, so orders reach the team and vendors on other devices (D6). `BackOffice` in `src/features/backoffice/office.ts` is the boundary it replaces.
- The die-cut calendar has no cutline yet: its print file is a rectangle until a supplier's cutting details are known.
- Calendars keep their portrait shape even when Horizontal is chosen before designing. The order tells the vendor the real artwork size.

## 26 to 29 December 2026

**Branch:** `feat/remove-studio-download-proof`, started from `430fd6d`. **Commits:** `c9eb9d9`. Merged into `main` and live on GitHub Pages since 29 December.

**Completed**

- Removed the Studio "Download proof" option from Review and Print check, as the owner asked on 19 December. The earlier work was lost with the old computer, so it was done again. Unit and browser tests are updated.
- Front pictures, at the owner's request:
  - The 22 Blender pictures of BL-01 to BL-10 are on the site.
  - 115 more were made with our own Blender scenes and sample designs: 11 Available products and 104 Coming Soon. Most replaced blank or unclear pictures. The scenes are in `aaraprint-3d-lab/product-images/front-pictures`.
- Seven new products are in the catalogue as Coming Soon, without a price: acrylic wall calendar, wiro wall calendar, die-cut calendar, acrylic table calendar, acrylic award, acrylic standee and Tamil daily calendar. The catalogue has 540 products. BL-14, BL-15 and BL-17 were finished for this.
- A product without a confirmed price shows no price anywhere, and its design can't be approved or put in the cart.
- The Studio's print area now matches the product for the booklet, two standees, QR stand, two lock-bottom boxes and full-print paper bag. Saved designs keep their size; the Studio offers the new one.

**Checks**

- Type check, lint and build passed. Unit tests: 1453 of 1453.
- Full browser suite: 591 passed, 656 skipped (tests meant for another screen size), 5 failed. The 5 passed when run again on their own; 4 had run out of time and 1 had checked pictures before they loaded.
- After the last 16 pictures and one label change, the 12 affected browser files ran again: 233 passed, 2 ran out of time and passed when run again on their own. The whole browser suite was not repeated.
- The BL-13 folder that came from the old computer is not the approved version: 3 of its 4 renders are missing and the fourth differs. The site has all four approved pictures.

**Provisional**

- Every Blender construction value, every new print size, and the suggested prices. None is supplier-verified.
- The new pictures, including BL-14, BL-15 and BL-17, wait for the owner's review.

**Pending**

- Prices for the seven new products.
- Polos (39 share one white shirt picture), hoodies and the sweatshirt still have weak pictures.
- The new products have no 3D preview, and the Studio doesn't mark the date-pad area of the calendars. The gusset of the paper bag and the bend of the QR stand have no design area.

**Blocked**

- The 14 Parker, Submarine and SwissBrand pens need the supplier's photos.
- The Tamil daily calendar's contents need an almanac publisher.
- Supplier specifications (D4), production files (D8), backend and payment (D6, D7).

**Next recommended task:** the owner looks through the pictures and confirms prices for the seven new products.

## 19 December 2026

**Commits:** `4465ac5` (test fix), `bf9fdfe` (new-product assets and pricing).

**Completed**

- `4465ac5`: fixed the intermittent Studio test failure "3D loads only when chosen". The test's storage reset opened the homepage, whose hero loads the 3D mug model once the page is idle, and the test counted that request against the Studio. The reset now uses `/favicon.ico`. Only the test changed; the homepage is unchanged.
  - Affected test: 10 of 10 passes.
  - Full desktop Playwright suite: 432 passed, 38 skipped, 0 failed.
  - Unit tests: 1446 passed. Build passed.
- `bf9fdfe`: staged the Blender pictures and suggested prices for the new products. Details are in [NEW_PRODUCTS_ASSETS_PRICING_REPORT.md](NEW_PRODUCTS_ASSETS_PRICING_REPORT.md).
  - 13 WebP files from the owner-approved BL-11, BL-12, BL-13 (version 1) and BL-16, checked against their checksums.
  - Typecheck, lint and build passed.
  - Unit tests: 1449 of 1453 passed. 4 tests that loop over every product timed out under load and passed when run again on their own.

**Provisional**

- All Blender construction values. None is supplier-verified.
- The suggested prices in `scripts/catalogue/new-products/pricing.json`. They are estimates. No supplier cost or margin is confirmed, and it is not yet confirmed whether they include GST.

**Pending**

- Remove the Studio "Download proof" option, as the owner asked on 19 Dec 2026. The work is not committed.
  - Done: the app change (Review and Print check) and updates to the unit tests and 9 browser test files.
  - Still to update: the `studio-flows` and `studio-visual` browser tests.
  - The work in progress is saved outside the repository as `download-proof-removal-wip.patch`.
- Catalogue entries (M1) for the new products, once the owner chooses names, categories, sizes and options. They will be Coming Soon until the prices and supplier details are confirmed.

**Blocked**

- BL-14 and BL-17 are waiting for the owner's review. BL-15 is incomplete: it has no handoff.
- Supplier specifications (D4), production files (D8), backend and payment (D6, D7).

**Next recommended task:** finish and commit the "Download proof" removal.

## 17 December 2026

**Completed:**

| Commit | Work |
|---|---|
| `3e584fb` | Plan |
| `120cbf8` | M2 cutline engine |
| `59693e9` | M5 order snapshot and email outbox foundation |
| `2340f08` | M3 Studio cutline UI, schema v6 |

Reports: [CALENDARS_M2_M5_IMPLEMENTATION_REPORT.md](CALENDARS_M2_M5_IMPLEMENTATION_REPORT.md) and [CALENDARS_M3_STUDIO_CUTLINE_REPORT.md](CALENDARS_M3_STUDIO_CUTLINE_REPORT.md).

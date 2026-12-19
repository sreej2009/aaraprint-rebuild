# Progress log: calendars, awards and order artwork

**Branch:** `feat/calendars-awards-order-artwork`. Nothing on this branch is merged into `main` or deployed. Merging and deployment wait for the owner's explicit approval.

Each session adds an entry at the top. Work is listed as completed, provisional, pending or blocked.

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

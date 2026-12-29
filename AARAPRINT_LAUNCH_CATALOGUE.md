# Launch catalogue

**Status:** launch availability defined (Phase 4, before M7). **Source of truth:** `src/lib/catalogue/launch.ts`.

The first launch is 25 product lines. Products in those lines are **Available**. Every other product stays in the catalogue, with its data, images and URL unchanged, but is **Coming Soon**: browsable and searchable, but it can't be designed or ordered. Nothing was deleted, renamed, re-priced or migrated.

## Update, 29 December 2026

At the owner's request the five calendars are a launch line of their own, **Calendars** (Merchandise): `calendar-acrylic-wall`, `calendar-wall-wiro`, `calendar-die-cut`, `calendar-table-acrylic` and `calendar-daily-tamil`. The catalogue now has 540 products: **163 Available** and **377 Coming Soon**. The acrylic award and acrylic standee stay Coming Soon. The team can also switch a product on the admin page (`/admin/products`), for now only in its own browser. The rest of this file describes the first launch list.

## Totals

| | Products |
|---|---|
| Catalogue | 533 |
| **Available** (20 launch lines with existing records) | **158** |
| **Coming Soon** | **375** |
| Launch lines with no record yet | 5 |

## Launch lines and exact slugs

| Group | Launch line | Records | Slugs |
|---|---|---|---|
| Stationery | Business Cards | 26 | `business-card-bulk`, `business-card-circle`, `business-card-classic`, `business-card-custom-shape`, `business-card-diamond`, `business-card-eco-recycled`, `business-card-extra-thick`, `business-card-foil`, `business-card-glossy`, `business-card-kraft`, `business-card-leaf`, `business-card-linen-textured`, `business-card-magnetic`, `business-card-matte`, `business-card-non-tearable`, `business-card-oval`, `business-card-pearl`, `business-card-premium-matte`, `business-card-premium-plus`, `business-card-qr-code`, `business-card-rounded-corner`, `business-card-spot-uv`, `business-card-square`, `business-card-standard`, `business-card-transparent`, `business-card-velvet-touch` |
| Stationery | Flyers and Brochures | 14 | `brochure-bifold-a4`, `brochure-trifold-a4`, `brochure-zfold-a4`, `flyer-a4-standard`, `flyer-a5-heavyweight`, `flyer-a5-matte`, `flyer-a5-recycled`, `flyer-a5-standard`, `flyer-a6-mini`, `flyer-booklet`, `flyer-brochure`, `flyer-bulk`, `flyer-dl-slim`, `flyer-standard` |
| Stationery | Letterheads | 4 | `stationery-letterheads-standard`, `stationery-letterhead`, `stationery-letterheads-bulk`, `stationery-letterhead-pads-custom` |
| Stationery | Envelopes | 2 | `stationery-envelopes-standard`, `stationery-envelope-dl` |
| Stationery | Bill Books | 1 | `stationery-bill-books-standard` |
| Labels | Product Stickers | 1 | `sticker-label-product-packaging` |
| Labels | Roll Labels | 2 | `label-roll-product`, `packaging-label-roll` |
| Labels | Industrial Safety Labels | 1 | `sticker-label-industrial` |
| Signs | Vinyl Banners | 1 | `banner-vinyl-standard` |
| Signs | Roll-up Standees | 4 | `standee-rollup-retractable`, `sign-standee-rollup`, `sign-standee-fabric-elegant`, `sign-standee-tabletop` |
| Signs | Acrylic QR Stands | 1 | `sign-qr-code-stand` |
| Merchandise | Keychains | 4 | `flyer-custom-keychain`, `stationery-keychain-acrylic`, `stationery-keychain-light`, `stationery-keychain-oval-metal` |
| Merchandise | Mugs | 8 | `gift-mug-custom-black`, `gift-mug-custom-decorative`, `gift-mug-magic-colour-change`, `gift-mug-personalised`, `mug-classic-photo`, `mug-insulated-travel`, `mug-large-latte-15oz`, `mug-two-tone-colour` |
| Merchandise | Notebooks | 3 | `stationery-notebook-a4`, `stationery-notebook-hardcover`, `stationery-notebooks-personalised` |
| Merchandise | Pens | 49 | `pen-ballpoint-classic`, `pen-black-matte-ball`, `pen-black-matte-roller`, `pen-bulk-ball`, `pen-custom-full-white`, `pen-customized-basic`, `pen-executive-metal-ball`, `pen-executive-roller`, `pen-fountain-gift-set`, `pen-gel-ink`, `pen-getz-cap-type`, `pen-getz-opaque-push-type`, `pen-gold-click`, `pen-grand-opaque-ballpoint`, `pen-green-silver-ball`, `pen-highlighter-set`, `pen-marble-design-metal-ball`, `pen-metal-twist`, `pen-multi-function`, `pen-multicolor-ball`, `pen-new-cap-plastic-ball`, `pen-parker-aster-deluxe`, `pen-parker-odyssey-chrome`, `pen-parker-odyssey-gold`, `pen-personalised-basic`, `pen-plastic-basic`, `pen-premium-brass-golden`, `pen-premium-brush-stone-black`, `pen-premium-magnetic-roller`, `pen-premium-matte`, `pen-promotional-basic`, `pen-recycled-paper`, `pen-sleek-metal-ballpoint`, `pen-stylus-combo`, `pen-submarine-artistic-round-ring`, `pen-submarine-fountain`, `pen-submarine-gold-plated-ball`, `pen-submarine-liberty-watermark`, `pen-submarine-mini-rose-gold-tip`, `pen-submarine-roller-swarovski`, `pen-submarine-sleek-roller`, `pen-submarine-xylo-steel-roller`, `pen-swissbrand-eternia`, `pen-swissbrand-legacy`, `pen-swissbrand-zenith`, `pen-triangle-wire-clip`, `pen-twist-plastic-ball`, `pen-wheat-straw`, `pen-white-opaque-assorted` |
| Merchandise | T-shirts | 13 | `apparel-tshirt-basic-polyester-colours`, `apparel-tshirt-classic-cotton`, `apparel-tshirt-full-sleeves`, `apparel-tshirt-jack-jones-printed`, `apparel-tshirt-kids`, `apparel-tshirt-limited-edition-cotton`, `apparel-tshirt-mark-spencer-round-neck`, `apparel-tshirt-mens`, `apparel-tshirt-mens-premium-cotton`, `apparel-tshirt-performance`, `apparel-tshirt-polyester`, `apparel-tshirt-vneck-premium`, `apparel-tshirt-womens` |
| Merchandise | Caps | 11 | `apparel-cap-chef`, `apparel-cap-cotton`, `apparel-cap-dad-hat`, `apparel-cap-embroidered`, `apparel-cap-embroidered-denim`, `apparel-cap-premium-cotton`, `apparel-cap-printed`, `apparel-cap-promotional-plain`, `apparel-cap-puma`, `apparel-cap-structured`, `apparel-cap-woodland` |
| Packaging | Paper Bags | 5 | `flyer-paper-bag`, `pkg-bag-paper-custom`, `bag-paper-kraft`, `bag-paper-laminated`, `sign-paper-bag-full-print` |
| Packaging | Gift Boxes | 2 | `packaging-rigid-gift-box`, `pkg-box-pull-out` |
| Packaging | Custom Cartons | 6 | `pkg-box-auto-lock-bottom`, `pkg-box-chocolate-bar`, `pkg-box-lock-bottom`, `pkg-box-popcorn`, `pkg-box-soap`, `pkg-box-tuck-top` |

### How each line was decided

- **Business Cards:** every record of type `visiting-cards`, except the duplicate below. Excludes the card holders and the design services.
- **Flyers and Brochures:** every record of type `flyers-brochures`, including `flyer-booklet`.
- **Bill Books:** `stationery-invoice-books-standard` is a separate product ("Invoice Books"), so it stays Coming Soon.
- **Product Stickers:** only `sticker-label-product-packaging` ("Product and Packaging Labels"). Generic stickers stay Coming Soon.
- **Roll Labels:** both records are different products (different prices, options and print size).
- **Roll-up Standees:** all four records describe themselves as roll-up standees:
  - `standee-rollup-retractable`: "Self-contained retractable stand";
  - `sign-standee-rollup`: "Retractable roll-up stand";
  - `sign-standee-fabric-elegant`: "fabric roll-up standee";
  - `sign-standee-tabletop`: "Mini counter-top roll-up standee".

  `standee-rollup-retractable` and `sign-standee-rollup` differ in price and print width, so they aren't duplicates.
- **Acrylic QR Stands:** `sign-qr-code-stand`. No material specification has been added.
- **Mugs:** the Mugs group (type `mugs`), except the duplicate below. The Drinkware group's beer and vacuum mugs stay Coming Soon. No 3D work was done.
- **Notebooks:** the three notebook records. Diaries, notepads and sticky notes stay Coming Soon.
- **Pens:** every record in the Pens category (49), branded pens included. `gift-pen-wooden-ball` belongs to the gifts category, so it stays Coming Soon.
- **T-shirts:** type `printed-t-shirts` without `apparel-sweatshirt-crew`. All 43 polos stay Coming Soon.
- **Caps:** type `caps`. The three rain caps stay Coming Soon.
- **Paper Bags:** the five records named as paper bags.
- **Gift Boxes:**
  - `packaging-rigid-gift-box`;
  - `pkg-box-pull-out`: "Drawer-style sliding box for **gift packaging**".

  `pkg-box-promotional-product` doesn't call itself a gift box, so it stays Coming Soon.
- **Custom Cartons:** the six records whose own description calls them a carton (`pkg-box-auto-lock-bottom`, `-chocolate-bar`, `-lock-bottom`, `-popcorn`, `-soap`, `-tuck-top`). Shipping and mailer boxes stay Coming Soon.

## Duplicates (one canonical record each)

These pairs have the same descriptions, prices, options and print size; only the name, slug and image differ. The duplicate is kept, unchanged, as Coming Soon.

| Canonical (Available) | Duplicate (Coming Soon) | Why this one |
|---|---|---|
| `banner-vinyl-standard` ("Vinyl Banner") | `sign-banner-vinyl` ("Banners") | Named as the launch line |
| `business-card-foil` ("Foil Business Cards") | `business-card-raised-foil` ("Raised Foil Visiting Cards") | The "Raised Foil" record's description, options and prices are a word-for-word copy, so nothing in its data is about raised foil |
| `gift-mug-magic-colour-change` ("Colour Changing Magic Mugs") | `mug-magic-colour-change` ("Magic Colour-Changing Mug") | Has its own product images; the other uses a stock photo. The descriptions differ by one word

Two of these override an "include every record" decision: Business Cards (26, not 27) and Mugs (8, not 9). To expose a duplicate as well, add its slug to its line in `launch.ts`.

## Launch lines with no record (Coming Soon)

| Group | Launch line | Why |
|---|---|---|
| Signs | Acrylic Nameplates | No nameplate record. Acrylic signs are not used as a stand-in |
| Industrial | Machine Nameplates | No record. Industrial labels are not used as a stand-in |
| Industrial | Laser Engraved Tags | No record. Engraved keychains and card holders are not used as a stand-in |
| Awards | Custom Trophies | No record. Plaques and mementos are not used as a stand-in |
| Awards | Medals | No record |

No records were created: there are no authoritative prices, options, sizes or print areas. Add them in a future catalogue expansion, then list their slugs in `launch.ts`.

## How the site behaves

- **Single source:** `src/lib/catalogue/launch.ts` holds `LAUNCH_LINES` (exact slugs), `MISSING_LAUNCH_LINES` and `LAUNCH_DUPLICATES`, plus `availabilityOf(slug)` and `isComingSoon(slug)`. Catalogue data, prices and options are unchanged; availability is derived from the list.
- **Product cards:** Coming Soon cards show a **Coming Soon** badge instead of Bestseller/New, and "Coming soon · not yet available to order" instead of the "from" price. The card still links to the product page.
- **Listings (View All, categories, search):** every product is still listed and counted. A new **Availability** filter (All / Available / Coming Soon, with counts) uses `?availability=available|coming-soon`, shows a removable chip and counts as an active filter. In the default order, products available now come first and Coming Soon products follow; they are never hidden.
- **Product pages:**
  - Coming Soon pages show the badge and "Coming soon — this product can’t be designed or ordered yet." Planned options are a read-only list, so nothing is saved to the device.
  - Coming Soon pages have **no** Start designing, Upload your file, entry step, attached design, Add to cart or sticky buy bar, just a link to "Browse products available now".
  - Launch product pages are unchanged.
  - The product's structured data says `OutOfStock` for Coming Soon products and `InStock` for launch products.
  - "You may also like" lists available products first.
- **Homepage and search suggestions:** bestsellers come only from launch products.
- **Studio:** unchanged. Nothing on the site links a Coming Soon product to the Studio, and Add to cart exists only on the product page, so a Coming Soon product can't be ordered. A hand-typed `/products/{slug}/design` URL still opens the editor; that is not an accidental path, and no order can follow from it.
- **Not changed:** Studio, product options, pricing, artwork, cart, review and proof, 3D, images and other assets, catalogue data, URLs.

## Files changed

- `src/lib/catalogue/launch.ts` (new): the launch list.
- `src/features/catalogue/listing.ts`, `filter-panel.tsx`, `listing-view.tsx`: the availability filter, chip and order.
- `src/features/catalogue/product-card.tsx`: the Coming Soon badge.
- `src/features/product/purchase-panel.tsx`: the Coming Soon panel; `availability` is an optional input that defaults to the launch list.
- `src/routes/product.tsx`, `home.tsx`, `search.tsx`: structured data, related products, bestsellers.
- **Tests:**
  - new: `src/lib/catalogue/launch.test.ts`, `src/features/product/coming-soon.test.tsx`, `e2e/launch-catalogue.spec.ts`;
  - `listing.test.ts`: new availability tests, plus the new query field;
  - three existing component tests: their purchase panel harnesses now pass `availability="available"`, so they keep testing the panel's normal behaviour for umbrellas, gifts and bags, which are now Coming Soon.
- **Existing browser tests:** tests that started on the product page of a product that is now Coming Soon were adapted, without removing any checks. The Studio checks are unchanged.
  - `e2e/fixtures.ts` gains `openComingSoonStudio`. It confirms the product page is Coming Soon with no Start designing, then opens the unchanged Studio at its URL with the same variant Start designing would have passed.
  - `studio-photoframe.spec.ts`, `studio-userflow.spec.ts`: Studio tests of umbrellas, rainwear and drinkware open through it.
  - `studio-approval.spec.ts` F and `studio-print-check.spec.ts`: the real umbrella is still designed, reviewed and approved in Navy. At the end they now check that its page is Coming Soon with no Add to cart, and the cart stays empty (it was added to the cart before).
  - `entry.spec.ts`, `product-options.spec.ts`: the per-family sweeps check the normal page for available products and the Coming Soon page for the rest. Flow B now uses the mug (no quantity tiers) and checks the umbrella is Coming Soon.
  - `catalogue.spec.ts`: the price-equals-SKU check samples the first available product in each category, or checks the Coming Soon page where a category has none.

## Results

- **Unit and component tests:** 973 passed (89 files). New: `launch.test.ts` (7: exact slugs, 158/375, duplicates, family separations, no stand-ins), `coming-soon.test.tsx` (4), and 4 availability tests in `listing.test.ts`.
- **Typecheck and lint:** clean.
- **Production build:** passes.
- **Browser tests:** full suite 447 passed, 0 failed, 461 skipped (each for a different device layout, or a spec that sets its own widths).
  - New `e2e/launch-catalogue.spec.ts` (11):
    - all 533 product URLs return 200;
    - View All shows 533 products, with Available 158 and Coming Soon 375;
    - categories and search still list Coming Soon products, with the badge;
    - the Coming Soon product page has no design or order link and passes axe;
    - the launch product page is unchanged;
    - homepage bestsellers are all available;
    - the filter, Coming Soon page and launch page at 1440, 1280, 820, 390 and 360 px, with no sideways scroll.
  - In an earlier full run, the 18 tests above that started on Coming Soon product pages failed, as expected; they were adapted as described. One `catalogue.spec.ts` run hit a dropped request to the local test server, then passed alone and in the final full run.

# Picture audit of the 158 Available products

Written for the business owner and the developers. Dated 15 Dec 2026, branch
`feat/product-image-coverage`. Prices, SKUs, names, variants and availability are unchanged, and no
Coming Soon product was touched.

## Update, 29 Dec 2026

Five calendars became Available, each with accurate pictures from its own Blender model: 149 of the 163 Available products now have an
accurate picture, and the 14 branded pens are still wrong.

## Update, 26 Dec 2026

144 of the 158 Available products now have an accurate picture and 14 are still wrong (the branded pens). The 22 Blender pictures of
BL-01 to BL-10 are on the site. At the owner's request, 11 Available pictures that were blank or unclear and 104 Coming Soon pictures were
also replaced by our own Blender renders with sample designs, so decision 5 below is settled. The machine-readable record is
`scripts/catalogue/product-images.json`. The rest of this report describes 15 Dec 2026.

## Result

| | Before | Now |
|---|---:|---:|
| **Accurate picture** | 72 (45.6%) | **122 (77.2%)** |
| Partly accurate | 20 | 13 |
| Wrong picture | 66 | 23 |

36 products still need an accurate picture, so **coverage is not complete**. Where nothing closer is
owned, they keep the old one, because a generic picture would only hide the gap. Each has a task in `AVAILABLE_PRODUCT_IMAGE_TASKS.md`:
22 need a Blender model and 14 are branded pens, blocked until the
supplier sends photos.

"Accurate" means the picture shows the right shape, proportions, material, construction and an offered
colour. "Partly" means the right product with something important missing. "Wrong" means a different
product. A blank mug, pen, bag, box or garment can still be accurate, because the print is the
customer's own. A blank flyer, label or card cannot: there the print is the product. Nor can a missing
feature the product is named for, such as embroidery. Each was judged by eye against the catalogue record: options, print size, description and
Studio setup. No physical sample was compared.

## Decisions for the owner

1. **Rights to the site's own mockups.** 35 products (clothing, caps, bags, some signs and boxes) still use
   mockups from the old website. Their rights are not confirmed, so the live site shows a placeholder for them.
2. **Branded products.** The fourteen Parker, Submarine and SwissBrand pens show a generic pen. Four
   garments (Jack & Jones, Marks & Spencer, Puma, Woodland) show brand names. All need the supplier's
   permission or photos.
3. **Other named sizes.** The four A5 flyers now print at 148 × 210 mm (they were 105 × 148 mm). Four more
   products still have a print area that doesn't match their name: `flyer-a6-mini` (74 × 105 mm),
   `stationery-notepad-a5`, `stationery-notebook-a4` and `stationery-diary-a5-personalised`. The last two may
   be cover print areas. Please confirm the real sizes.
4. **Newer pictures on the live site.** A copy of the live site's later uploads is in `live-audit-assets`. Some
   suit products listed here (QR stand, lock-bottom boxes, full-print bags). Their rights are not confirmed, and
   many are AI-generated: some Parker and SwissBrand pens there are nearly the same picture. None is used.
5. **Two own photos worth retaking.** `business-card-circle` has a brown border in the photo, and the
   sample cards in `business-card-standard` carry a person's name.

## By product line

| Line | Products | Accurate before | Accurate now | Partly | Wrong | New pictures |
|---|---:|---:|---:|---:|---:|---:|
| Business Cards | 26 | 19 | 26 | 0 | 0 | 7 |
| Flyers and Brochures | 14 | 7 | 13 | 0 | 1 | 6 |
| Letterheads | 4 | 4 | 4 | 0 | 0 | 0 |
| Envelopes | 2 | 1 | 2 | 0 | 0 | 0 |
| Bill Books | 1 | 1 | 1 | 0 | 0 | 0 |
| Product Stickers | 1 | 0 | 1 | 0 | 0 | 1 |
| Roll Labels | 2 | 0 | 2 | 0 | 0 | 2 |
| Industrial Safety Labels | 1 | 0 | 1 | 0 | 0 | 1 |
| Vinyl Banners | 1 | 1 | 1 | 0 | 0 | 0 |
| Roll-up Standees | 4 | 2 | 2 | 1 | 1 | 0 |
| Acrylic QR Stands | 1 | 0 | 0 | 1 | 0 | 0 |
| Keychains | 4 | 3 | 3 | 1 | 0 | 0 |
| Mugs | 8 | 5 | 6 | 1 | 1 | 4 |
| Notebooks | 3 | 3 | 3 | 0 | 0 | 0 |
| Pens | 49 | 4 | 28 | 2 | 19 | 30 |
| T-shirts | 13 | 10 | 12 | 1 | 0 | 0 |
| Caps | 11 | 5 | 8 | 2 | 1 | 0 |
| Paper Bags | 5 | 2 | 3 | 2 | 0 | 0 |
| Gift Boxes | 2 | 1 | 2 | 0 | 0 | 2 |
| Custom Cartons | 6 | 4 | 4 | 2 | 0 | 3 |
| **Total** | **158** | **72** | **122** | **13** | **23** | **56** |

## Where the pictures come from

| Source | Products | Accurate |
|---|---:|---:|
| Own photo | 44 | 42 |
| Owner-cleared photo | 21 | 3 |
| Site mockup | 35 | 24 |
| Stock photo | 2 | 0 |
| New: card and paper model | 17 | 17 |
| New: pen photo | 30 | 28 |
| New: drinkware photo | 1 | 0 |
| New: 11 oz mug model | 3 | 3 |
| New: box model | 5 | 5 |

- **Own photo**: the business's own product photos (`product-media/`).
- **Owner-cleared photo**: mug and pen photos the owner confirmed full rights to on 13 Nov 2026.
- **Site mockup**: product mockups from the old website; rights not confirmed.
- **New: pen photo**: the owner-cleared pen photos, recoloured to the barrel colours and finishes the
  product is sold in, with a sample print added.
- **New: drinkware photo**: the owner-cleared insulated tumbler photo, recoloured to the product's two colours.
- **New: card and paper model**: the website's own 3D card, sheet, sticker and roll shapes at the
  product's real size, rendered in Blender.
- **New: 11 oz mug model**: the mug already used in the Studio's 3D preview.
- **New: box model**: a copy of the packaging lab's box generator, set to each product's size. Box depths
  are estimates where the catalogue gives none. The lab itself was not changed.

56 pictures are new. 10 products were switched to a better picture the site already had. The other
92 keep their picture. Printed samples use invented names or "YOUR LOGO".

## How it works

- `scripts/catalogue/product-images.json` holds one record per Available product: verdict, source,
  note, task, and the picture if it was replaced. It also lists the tasks and whether each is open or blocked.
- `npm run data:images` applies it to the catalogue. The importer applies the same records, so a
  re-import keeps them.
- New pictures are in `public/product-images/<slug>.webp` and ship with the site, so they also show on the
  live site without the media library.
- `src/lib/catalogue/product-images.test.ts` fails if an Available product has no record, if an inaccurate
  one has no task, or if a picture file is missing.

To add a finished picture: put the WebP file in `public/product-images/`, update the product's record, run
`npm run data:images`, then run the tests.

## Every product

"Printed size" is the Studio's print area, which for pens, mugs, clothing and notebooks is smaller than the
product. "3D model" says what exists today, whether or not the picture uses it.

### Business Cards

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Bulk Visiting Cards<br>`business-card-bulk` | Packaging: Shrink-Wrapped Bundles, Individual Boxes | 88.9 × 50.8 mm | Lowest per-card cost for high-volume orders. | App + card lab | **Wrong**: A cluttered print-shop scene; no card product is clear. | New: card and paper model. Stacks of 88.9 × 50.8 mm cards, 350gsm stock thickness. | Accurate |
| Circle Visiting Cards<br>`business-card-circle` | Diameter: Standard (55mm), Large (65mm) | 59.3 × 59.3 mm, round | Perfectly round card, ideal for icon-led brands. | App + card lab | Accurate | Kept. Own photo. Round cards. It has a thick brown border, part of the photo. | Accurate |
| Classic Visiting Cards<br>`business-card-classic` | Ink Style: Classic Black, Two-Colour, Full Colour | 88.9 × 50.8 mm | Timeless single/two-colour print on 300gsm stock. | App + card lab | Accurate | Kept. Own photo. Two-colour print. | Accurate |
| Custom Shape Visiting Cards<br>`business-card-custom-shape` | Die-Cut Complexity: Simple Custom Shape, Multi-Curve Shape, Intricate Logo-Shape | 84.7 × 84.7 mm, rounded | Die-cut to any custom outline or brand silhouette. | App + card lab | Accurate | Kept. Own photo. Many die-cut outlines, from simple to logo-like, front and back. | Accurate |
| Diamond Visiting Cards<br>`business-card-diamond` | Sparkle Finish: Diamond Dust Shimmer, Crystal-Edge Foil | 88.9 × 50.8 mm | Diamond-dust shimmer finish on premium heavy stock. | Card lab | Accurate | Kept. Own photo. Standing card with the diamond-dust sparkle; a small stack beside it. | Accurate |
| Eco Recycled Business Cards<br>`business-card-eco-recycled` | Stock Shade: Natural Kraft, Recycled White | 88.9 × 50.8 mm | 100% recycled stock, uncoated, vegetable-based inks. | Card lab | Accurate | Kept. Own photo. Uncoated natural stock with visible fibre, front and back. | Accurate |
| Extra Thick Business Cards<br>`business-card-extra-thick` | Edge Colour: White Core, Black Core (Duplex), Painted Colour Edge | 88.9 × 50.8 mm | Double-layered 32pt card, noticeably heavy stock. | App + card lab | Accurate | Kept. Own photo. The edge of the heavy card is clearly visible. | Accurate |
| Foil Business Cards<br>`business-card-foil` | Foil Colour: Gold, Silver, Rose Gold, Holographic | 88.9 × 50.8 mm | Metallic foil stamping on premium matte stock. | App + card lab | Accurate | Kept. Own photo. Gold foil on matte cards, front and back. | Accurate |
| Glossy Visiting Cards<br>`business-card-glossy` | Gloss Level: Standard Gloss, High Gloss UV | 88.9 × 50.8 mm | High-shine gloss laminate, both sides, vivid colour. | App + card lab | Accurate | Kept. Own photo. High-shine surface with reflections, front and back. | Accurate |
| Kraft Visiting Cards<br>`business-card-kraft` | Stock Shade: Natural Kraft, Recycled White | 88.9 × 50.8 mm | Natural kraft-brown uncoated stock, earthy look. | Card lab | Accurate | Kept. Own photo. Brown uncoated kraft cards in a fan. | Accurate |
| Leaf Visiting Cards<br>`business-card-leaf` | Leaf Style: Single Leaf, Double Leaf Cluster, Branch Silhouette | 76.2 × 93.1 mm, rounded | Leaf-shaped die-cut card for a natural, organic feel. | App + card lab | Accurate | Kept. Own photo. Leaf-shaped cards (Single Leaf). The Studio’s leaf outlines are provisional until the printer’s die line arrives. | Accurate |
| Linen Textured Business Cards<br>`business-card-linen-textured` | Colour: Natural White, Bright White, Ivory | 88.9 × 50.8 mm | Woven linen texture on heavyweight uncoated stock. | App + card lab | Accurate | Kept. Own photo. Off-white cards in the standard size. The weave is fine and shows only close up. | Accurate |
| Magnetic Visiting Cards<br>`business-card-magnetic` | Magnet Thickness: 0.3mm Flexible Magnet, 0.5mm Strong Magnet | 88.9 × 50.8 mm | Flexible magnetic backing sticks to any metal surface. | Card lab | Accurate | Kept. Own photo. Cards on a steel surface, with the dark magnetic backing shown. | Accurate |
| Matte Visiting Cards<br>`business-card-matte` | Matte Weight: 300gsm Matte, 350gsm Matte | 88.9 × 50.8 mm | Smooth matte laminate, both sides, glare-free finish. | App + card lab | Accurate | Kept. Own photo. Glare-free printed cards in the standard size. | Accurate |
| Non-Tearable Visiting Cards<br>`business-card-non-tearable` | Material: Synthetic PET, Waterproof Polypropylene | 88.9 × 50.8 mm | Waterproof synthetic stock that won't tear or fade. | Card lab | Accurate | Kept. Own photo. White cards with water drops on them, showing the waterproof stock. | Accurate |
| Oval Visiting Cards<br>`business-card-oval` | Oval Style: Classic Oval, Elongated Oval | 91.4 × 55.9 mm, round | Oval die-cut trim, soft rounded edges throughout. | App + card lab | Accurate | Kept. Own photo. Two oval cards, front and back, in the right proportions. | Accurate |
| Pearl Visiting Cards<br>`business-card-pearl` | Pearl Shade: Pearl White, Pearl Champagne, Pearl Rose | 88.9 × 50.8 mm | Pearlescent shimmer coating, subtle light-catching shine. | Card lab | Partly: Blue cards; the product comes in white, champagne and rose. | New: card and paper model. The three Pearl Shades with a pearlescent coat. | Accurate |
| Premium Matte Business Cards<br>`business-card-premium-matte` | Lamination: Soft-touch Matte, Matte + Spot Gloss | 88.9 × 50.8 mm | 440gsm soft-touch matte lamination, both sides. | App + card lab | **Wrong**: Stock photo of another printer’s card. | New: card and paper model. 440gsm thickness with a soft-touch matte surface, both sides. | Accurate |
| Premium Plus Visiting Cards<br>`business-card-premium-plus` | Card Weight: 400gsm Premium, 600gsm Ultra-Thick | 88.9 × 50.8 mm | Ultra-thick double-layer stock, luxury finish. | App + card lab | **Wrong**: A man at a library table; the cards are not visible. | New: card and paper model. 88.9 × 50.8 mm cards at the 600gsm two-ply thickness; the thick edge is shown. | Accurate |
| QR Code Visiting Cards<br>`business-card-qr-code` | QR Placement: Front Corner QR, Full Back QR Panel, Dynamic/Editable QR | 88.9 × 50.8 mm | Printed QR code links straight to your profile. | App + card lab | Accurate | Kept. Own photo. Card with a QR code panel on the back. | Accurate |
| Rounded Corner Visiting Cards<br>`business-card-rounded-corner` | Corner Radius: Standard (3mm), Large (6mm) | 88.9 × 50.8 mm, rounded | 350gsm stock with soft rounded corners. | App + card lab | Accurate | Kept. Own photo. Two cards with evenly rounded corners. | Accurate |
| Spot UV Visiting Cards<br>`business-card-spot-uv` | Spot UV Placement: Logo only, Front full coverage, Front & back | 88.9 × 50.8 mm | Matte base with raised glossy Spot UV highlights. | App + card lab | Accurate | Kept. Own photo. Matte black cards with raised gloss on the logo and leaves. | Accurate |
| Square Visiting Cards<br>`business-card-square` | Paper Stock: 350gsm Matte, 400gsm Matte | 66 × 66 mm | 65mm x 65mm square format, full colour both sides. | App + card lab | **Wrong**: The photo shows rounded corners; this card is square-cut. | New: card and paper model. 65 × 65 mm, square corners, both sides. | Accurate |
| Standard Visiting Cards<br>`business-card-standard` | Finish: Matte, Gloss, Uncoated | 88.9 × 50.8 mm | 350gsm smooth card stock, double-sided full colour. | App + card lab | Accurate | Kept. Own photo. The sample cards carry a person’s name ("Louis O’Reilly"). | Accurate |
| Transparent Visiting Cards<br>`business-card-transparent` | Plastic Tint: Frosted Clear, Fully Clear | 88.9 × 50.8 mm | Frosted clear plastic, prints float on transparency. | Card lab | **Wrong**: Stock photo of bank cards with chips. | New: card and paper model. Both Plastic Tints: frosted clear and fully clear. | Accurate |
| Velvet Touch Visiting Cards<br>`business-card-velvet-touch` | Texture Colour: Navy Velvet, Charcoal Velvet, Ivory Velvet | 88.9 × 50.8 mm | Velvet-soft lamination, plush suede-like texture. | App + card lab | Partly: A small green card in foliage; green is not offered. | New: card and paper model. The three Texture Colours: navy, charcoal, ivory. | Accurate |

### Flyers and Brochures

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Bi-Fold Brochures<br>`brochure-bifold-a4` | Paper Weight: 170gsm Gloss, 250gsm Gloss | 297 × 210 mm | A4 folded to A5, 4 panels, 170gsm gloss. | — | Accurate | Kept. Own photo. A single-fold brochure, open and closed: four panels. | Accurate |
| Tri-Fold Brochures<br>`brochure-trifold-a4` | Paper Weight: 170gsm Gloss, 250gsm Gloss | 297 × 210 mm | A4 folded to 3 panels, 170gsm gloss. | App geometry | **Wrong**: The photo shows four panels; this product has three. | New: card and paper model. A4 in three 99 × 210 mm panels, gloss. | Accurate |
| Z-Fold Brochures<br>`brochure-zfold-a4` | — | 297 × 210 mm | A4 accordion Z-fold, 170gsm gloss. | — | Accurate | Kept. Own photo. Three panels standing in a zigzag fold. | Accurate |
| A4 Flyers<br>`flyer-a4-standard` | Sides: Single-sided, Double-sided | 210 × 297 mm | A4, 170gsm gloss, single or double sided. | — | Accurate | Kept. Own photo. A stack and both sides of a full-colour flyer in A4 proportions. | Accurate |
| Heavyweight Flyers<br>`flyer-a5-heavyweight` | — | 148 × 210 mm | A5, 300gsm heavy board, gloss finish. | — | Accurate | Kept. Own photo. One stiff flyer standing unsupported, its board edge visible. | Accurate |
| Matte Finish Flyers<br>`flyer-a5-matte` | Sides: Single-sided, Double-sided | 148 × 210 mm | A5, 170gsm matte, single or double sided. | — | Accurate | Kept. Own photo. Four flyers with a glare-free surface, fronts and backs. | Accurate |
| Recycled Paper Flyers<br>`flyer-a5-recycled` | — | 148 × 210 mm | A5, 170gsm recycled uncoated stock. | — | Accurate | Kept. Own photo. Uncoated brown recycled stock with one-colour print. | Accurate |
| A5 Flyers<br>`flyer-a5-standard` | Sides: Single-sided, Double-sided | 148 × 210 mm | A5, 170gsm gloss, single or double sided. | App geometry | **Wrong**: Uncoated natural stock; this product is 170gsm gloss. | New: card and paper model. 148 × 210 mm, gloss. | Accurate |
| A6 Mini Flyers<br>`flyer-a6-mini` | — | 74 × 105 mm | A6 compact size, 170gsm gloss. | — | Accurate | Kept. Own photo. Two small gloss flyers in A6 proportions. | Accurate |
| Booklets<br>`flyer-booklet` | Page Count: 8 Pages, 16 Pages, 24 Pages | 224.8 × 297 mm | Saddle-stitched multi-page booklets, 170gsm gloss. | — | **Wrong**: Shows a hardback book; the product is saddle-stitched (stapled). | Kept. Site mockup. Kept until the model exists: no saddle-stitched booklet model or photo is owned. | **Wrong**, BL-03 |
| Brochures<br>`flyer-brochure` | Fold Type: Bi-Fold, Tri-Fold | 297 × 210 mm | Bi-fold or tri-fold brochures on 170gsm gloss stock. | App geometry | Partly: Blank mockup, tri-fold only. | New: card and paper model. Both Fold Types, A4 gloss. | Accurate |
| Bulk Flyers<br>`flyer-bulk` | Size: A6, A5, A4 | 105 × 148 mm | High-volume flyer printing at a lower per-unit cost. | App geometry | Partly: Blank mockup of one size. | New: card and paper model. All three sizes (A6, A5, A4) in bulk stacks. | Accurate |
| DL Flyers<br>`flyer-dl-slim` | — | 98.9 × 210 mm | DL slim format, 170gsm gloss. | App geometry | Partly: Uncoated stock printed "on recycled stock"; this product is gloss. | New: card and paper model. 99 × 210 mm, gloss. | Accurate |
| Flyers<br>`flyer-standard` | Paper Finish: Gloss, Matte | 105 × 148 mm | 170gsm gloss flyers, single or double sided. | App geometry | Partly: Blank mockup. | New: card and paper model. 105 × 148 mm, one gloss and one matte (Paper Finish). | Accurate |

### Letterheads

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Letterheads<br>`stationery-letterheads-standard` | Paper Weight: 100gsm Bond, 120gsm Bond | 210 × 297 mm | A4, 100gsm bond paper, full-colour letterhead. | App (flat) | Accurate | Kept. Own photo. A stack of white A4 sheets with a printed heading. | Accurate |
| Letterhead Sheets<br>`stationery-letterhead` | Paper Weight: 100gsm Bond, 120gsm Bond | 210 × 297 mm | A4, 100gsm premium bond, full-colour letterhead. | App (flat) | Accurate | Kept. Own photo. A4 letterhead with a full-colour heading and corner art. | Accurate |
| Bulk Letterheads<br>`stationery-letterheads-bulk` | Paper Weight: 100gsm Bond, 120gsm Bond | 210 × 297 mm | High-volume letterhead printing for large offices. | App (flat) | Accurate | Kept. Own photo. A tall stack for high-volume orders, with three loose sheets. | Accurate |
| Custom Letterhead Pads<br>`stationery-letterhead-pads-custom` | Paper Weight: 100gsm Bond, 120gsm Bond | 210 × 297 mm | Glue-bound pads of your custom letterhead sheets. | App (flat) | Accurate | Kept. Own photo. A glue-bound pad with its top sheet lifting. | Accurate |

### Envelopes

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Envelopes<br>`stationery-envelopes-standard` | Window: No Window, Address Window | 220 × 110 mm | DL envelopes with your logo on the front flap. | — | Accurate | Kept. Own photo. DL envelopes with the logo on the flap. Shows the No Window option. | Accurate |
| Custom Envelopes<br>`stationery-envelope-dl` | Window: No Window, Address Window | 220 × 110 mm | DL size, printed logo on front flap. | — | **Wrong**: A short invitation-style envelope, not DL. | Own photo. Same specification as "Envelopes" (220 × 110 mm, logo on the flap, same options), so its photo represents this record. | Accurate |

### Bill Books

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Bill Books<br>`stationery-bill-books-standard` | Pages per Book: 50 pages, 100 pages | 105 × 148 mm | Duplicate bill books with carbonless copy sheets. | — | Accurate | Kept. Own photo. Two bound bill books with ruled forms. The carbonless copy sheets are not visible. | Accurate |

### Product Stickers

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Product and Packaging Labels<br>`sticker-label-product-packaging` | Material: Paper, Vinyl, Polyester | 92.9 × 101.6 mm | Full-colour adhesive labels for product packaging. | App (flat) | Partly: Blank mockup, roll and loose shapes. | New: card and paper model. 92.9 × 101.6 mm labels with 3 mm rounded corners on a release liner. | Accurate |

### Roll Labels

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Roll Labels<br>`label-roll-product` | Shape: Rectangle, Rounded Rectangle, Circle | 50.8 × 50.8 mm | Waterproof vinyl labels, supplied on a roll. | App (flat) | **Wrong**: Stock photo of another company’s label ("Gelatissimo"). | New: card and paper model. 50.8 mm labels, rounded and circle Shapes, waterproof vinyl gloss. | Accurate |
| Product Label Roll<br>`packaging-label-roll` | Shape: Rectangle, Circle | 76.2 × 63.3 mm | Waterproof roll labels for product packaging. | App (flat) | **Wrong**: The same stock photo of another company’s label. | New: card and paper model. 76.2 × 63.3 mm rectangle and the circle Shape. | Accurate |

### Industrial Safety Labels

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Industrial Labels<br>`sticker-label-industrial` | Material: Paper, Vinyl, Polyester; Finish: Matte, Glossy, Waterproof Laminate | 150.1 × 152.4 mm | Heavy-duty labels for equipment and asset tagging. | App (flat) | Partly: Blank label roll; nothing shows an equipment label. | New: card and paper model. 150 × 152 mm safety label and a 100 × 50 mm asset tag. | Accurate |

### Vinyl Banners

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Vinyl Banner<br>`banner-vinyl-standard` | Size: 3ft x 2ft, 4ft x 3ft, 6ft x 3ft, 8ft x 4ft; Finishing: Hemmed + Grommets, Pole Pockets | 914.4 × 609.6 mm | 13oz weatherproof vinyl, hemmed with grommets. | — | Accurate | Kept. Own photo. Hemmed vinyl banner tied through its grommets. | Accurate |

### Roll-up Standees

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Retractable Roll-Up Standee<br>`standee-rollup-retractable` | Stand Width: 80cm, 100cm, 120cm; Carry Case: Standard Nylon Bag, Padded Hard Case | 1001.8 × 1727.2 mm | Self-contained retractable stand with carry case. | — | Accurate | Kept. Own photo. Roll-up stand on its cassette base, with the carry case. | Accurate |
| Standees<br>`sign-standee-rollup` | Stand Width: 80cm, 100cm, 120cm; Carry Case: Standard Nylon Bag, Padded Hard Case | 950 × 1727.2 mm | Retractable roll-up stand with carry case. | — | Accurate | Kept. Own photo. Roll-up stand on its cassette base, with the nylon bag. | Accurate |
| Elegant Fabric Standees<br>`sign-standee-fabric-elegant` | Stand Width: 80cm, 100cm, 120cm; Carry Case: Standard Nylon Bag, Padded Hard Case | 621.8 × 1151.5 mm | Premium wrinkle-resistant fabric roll-up standee. | — | **Wrong**: Shows a tension-fabric frame; the product is a roll-up standee. | Own photo. Our roll-up standee photo: same widths and carry case. The fabric surface itself is not visible. | Partly, BL-04 |
| Tabletop Standees<br>`sign-standee-tabletop` | Size: 5in x 7in, 8in x 10in, 11in x 14in | 147.3 × 254 mm | Mini counter-top roll-up standee. | — | **Wrong**: A card on an oval base; the product is a mini roll-up standee. | Kept. Site mockup. Kept until the model exists. | **Wrong**, BL-04 |

### Acrylic QR Stands

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Customised QR Code Stand<br>`sign-qr-code-stand` | Size: 4in x 6in, 5in x 7in | 101.6 × 152.4 mm | Tabletop stand with your custom QR code. | — | Partly: Right L-shaped stand, but blank: no QR code. | Kept. Site mockup. Right stand, no QR code shown. | Partly, BL-05 |

### Keychains

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Custom Keychains<br>`flyer-custom-keychain` | Material: Acrylic, Metal | 50.8 × 50.8 mm, rounded | Full-colour acrylic or metal keychains, custom shaped. | — | Partly: Blank round metal keychain; neither printed, custom-shaped nor acrylic. | Own photo. Our acrylic keychain photo: custom shapes with full-colour print. The Metal option is not shown. | Partly, BL-10 |
| Acrylic Keychains<br>`stationery-keychain-acrylic` | Material: Acrylic, Metal | 38.1 × 38.1 mm, rounded | Custom-shaped acrylic keychains, printed both sides. | — | Accurate | Kept. Own photo. Clear acrylic keychains in custom shapes, with print. | Accurate |
| Keychain with Light<br>`stationery-keychain-light` | Material: Acrylic, Metal | 38.1 × 38.1 mm, rounded | Keychain fitted with a small built-in LED light. | — | Accurate | Kept. Own photo. Three metal keychains with their LED on. | Accurate |
| Oval Metal Keychains<br>`stationery-keychain-oval-metal` | Material: Acrylic, Metal | 42.3 × 29.6 mm, rounded | Oval metal keychains with an engraved or printed logo. | — | Accurate | Kept. Own photo. Five oval metal keychains, engraved. | Accurate |

### Mugs

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Custom Mugs Black<br>`gift-mug-custom-black` | Finish: Matte, Glossy | 228.6 × 88.9 mm | Matte black mug, high-contrast colour print. | App (11 oz GLB) | Accurate: Right mug in the glossy finish, no print. | New: 11 oz mug model. 11oz mug model in Matte and Glossy with a high-contrast print. | Accurate |
| Custom Decorative Mugs<br>`gift-mug-custom-decorative` | Handle Colour: White, Black | 254 × 88.9 mm | 15oz decorative mug, extra-large wrap area. | — | Accurate | Kept. Owner-cleared photo. White handle. | Accurate |
| Colour Changing Magic Mugs<br>`gift-mug-magic-colour-change` | Base Colour: Black, Red | 228.6 × 88.9 mm | Heat-reactive coating reveals design when hot. | — | Accurate | Kept. Owner-cleared photo. Black base colour, cold state. | Accurate |
| Personalised Mugs<br>`gift-mug-personalised` | Handle Colour: White, Black | 228.6 × 88.9 mm | 11oz ceramic mug, full-wrap personalised print. | App (11 oz GLB) | Accurate | Kept. Owner-cleared photo. The 11oz white mug, White handle. Blank sample: no print shown. | Accurate |
| Classic Photo Mug<br>`mug-classic-photo` | Handle Colour: White, Black | 228.6 × 88.9 mm | 11oz ceramic mug, full-wrap photo print. | App (11 oz GLB) | Accurate: Stock photo of a plain white mug, no print. | New: 11 oz mug model. 11oz mug model with a photo print; White and Black handles. | Accurate |
| Insulated Travel Mug<br>`mug-insulated-travel` | Colour: Silver, Matte Black | 228.6 × 114.3 mm | Double-walled stainless steel, spill-proof lid. | — | **Wrong**: A steel tumbler with no lid. | New: drinkware photo. Both Colours, steel body, lid closed. The photo is of our insulated tumbler; this mug’s own shape and lid are not confirmed. | Partly, BL-02 |
| Large Latte Mug<br>`mug-large-latte-15oz` | Handle Colour: White, Black | 254 × 88.9 mm | 15oz ceramic mug, extra-large wrap area. | — | **Wrong**: A small cup, not a 15oz mug. | Kept. Stock photo. Kept until the model exists. | **Wrong**, BL-02 |
| Two-Tone Colour Mug<br>`mug-two-tone-colour` | Colour: Red, Blue, Green, Yellow | 228.6 × 88.9 mm | Coloured exterior, white interior contrast. | 11 oz GLB | **Wrong**: Stock photo of a shelf of vintage mugs. | New: 11 oz mug model. 11oz mug model in the four Colours: coloured outside and rim, white inside. | Accurate |

### Notebooks

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Notebook A4 Size<br>`stationery-notebook-a4` | Cover Material: PU Leather, Hardbound | 76.2 × 101.6 mm | Full-size A4 notebook with a printed custom cover. | — | Accurate | Kept. Own photo. Two hardbound notebooks with full printed covers. | Accurate |
| Custom Notebooks<br>`stationery-notebook-hardcover` | Page Style: Lined, Dotted, Blank | 293 × 216 mm | A5 hardcover, 100 lined pages, printed cover. | — | Accurate | Kept. Own photo. Green hardcover with a printed quote and elastic band. | Accurate |
| Personalised Notebooks<br>`stationery-notebooks-personalised` | Cover Material: PU Leather, Hardbound | 76.2 × 101.6 mm | Notebook with a personalised name or logo cover. | — | Accurate | Kept. Own photo. Four notebooks, each with a printed name. | Accurate |

### Pens

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Classic Ballpoint Pen<br>`pen-ballpoint-classic` | Barrel Colour: Blue, Black, White, Red | 101.6 × 20.3 mm | Blue-ink ballpoint, printed clip barrel. | — | **Wrong**: Stock photo of a wooden-looking pen on a notebook. | New: pen photo. Click ballpoint in its four Barrel Colours. | Accurate |
| Black Matte Ball Pens<br>`pen-black-matte-ball` | Print Colour: White, Gold, Silver | 101.6 × 20.3 mm | Soft-touch black matte ball pen. | — | **Wrong**: The shared white pen photo; this pen is matte black. | New: pen photo. All-black matte body; the three Print Colours. | Accurate |
| Black Matte Roller Pens<br>`pen-black-matte-roller` | Print Colour: White, Gold | 101.6 × 20.3 mm | Smooth black matte rollerball pen. | — | **Wrong**: The shared white pen photo; this pen is matte black. | New: pen photo. All-black matte body; both Print Colours. | Accurate |
| Bulk Ball Pens<br>`pen-bulk-ball` | Barrel Colour: Blue, Black | 101.6 × 20.3 mm | High-volume plastic ball pen, bulk pricing. | — | **Wrong**: The shared white pen photo; the barrels are blue or black. | New: pen photo. Both Barrel Colours. | Accurate |
| Custom Full White Ball Pens<br>`pen-custom-full-white` | Print Colour: Full Colour, Single Colour | 101.6 × 20.3 mm | All-white barrel, high-contrast printing. | — | Partly: White barrel but a steel tip; this pen is white from cap to tip. | New: pen photo. White body and tip; both Print Colours. | Accurate |
| Customized Pens<br>`pen-customized-basic` | Barrel Colour: Blue, Black, White, Red | 101.6 × 20.3 mm | Everyday ballpoint, printed clip barrel. | — | Accurate: Right pen in white, unprinted. | New: pen photo. Four Barrel Colours, printed. | Accurate |
| Executive Metal Ball Pen<br>`pen-executive-metal-ball` | Finish: Brushed Silver, Matte Black | 101.6 × 20.3 mm | Heavyweight all-metal executive ball pen. | — | **Wrong**: The shared white pen photo; the finishes are brushed silver and matte black. | New: pen photo. Both Finishes. | Accurate |
| Executive Roller Pen<br>`pen-executive-roller` | Finish: Brushed Silver, Matte Black | 101.6 × 20.3 mm | Brushed-metal rollerball, gift-boxed. | — | **Wrong**: Stock photo of a blue click ballpoint. | New: pen photo. Both Finishes. The gift box it comes in is not shown. | Partly, BL-06 |
| Fountain Pen Gift Set<br>`pen-fountain-gift-set` | Nib Size: Fine, Medium; Barrel Finish: Black Lacquer, Navy Lacquer | 101.6 × 20.3 mm | Lacquer-finished fountain pen, gift-boxed. | — | **Wrong**: Stock close-up of a nib; no product shown. | New: pen photo. Both Barrel Finishes with gold-tone trim. The gift box is not shown. | Partly, BL-06 |
| Gel Ink Pen<br>`pen-gel-ink` | Ink Colour: Black, Blue | 101.6 × 20.3 mm | Gel ink, soft rubber grip, smooth writing. | — | **Wrong**: Stock photo of a hand and highlighters. | New: pen photo. Owner-cleared gel pen photo: soft rubber grip. | Accurate |
| New Getz Cap-Type Ballpoint Pens<br>`pen-getz-cap-type` | Barrel Colour: Blue, Red, Black | 101.6 × 20.3 mm | Cap-type ballpoint, snap-fit cap. | — | **Wrong**: A metal-trimmed rollerball; the product is a plastic pen with a snap-fit cap. | Kept. Owner-cleared photo. Kept until the model exists: no owned photo of a plastic capped pen. | **Wrong**, BL-01 |
| Getz Opaque Push Type Ballpoint Pen<br>`pen-getz-opaque-push-type` | Barrel Colour: Blue, Black, Green | 101.6 × 20.3 mm | Push-button ballpoint, opaque barrel. | — | **Wrong**: The shared white pen photo; the barrels are blue, black or green. | New: pen photo. Three Barrel Colours. | Accurate |
| Gold Click Pens<br>`pen-gold-click` | Barrel Colour: Black, White, Navy | 101.6 × 20.3 mm | Click-action pen, gold-tone trim accents. | — | **Wrong**: The shared white pen photo; this pen has gold-tone trim. | New: pen photo. Three Barrel Colours with gold-tone clip and tip. | Accurate |
| Grand Opaque Ballpoint Pen<br>`pen-grand-opaque-ballpoint` | Barrel Colour: White, Blue, Black | 101.6 × 20.3 mm | Large opaque barrel, bold clip design. | — | Accurate: Right pen in white, unprinted. | New: pen photo. Three Barrel Colours. | Accurate |
| Green with Silver Ball Pens<br>`pen-green-silver-ball` | Barrel Shade: Forest Green, Lime Green | 101.6 × 20.3 mm | Green barrel, silver-tone trim accents. | — | **Wrong**: The shared white pen photo; this pen is green with silver trim. | New: pen photo. Both Barrel Shades with silver-tone clip and tip. | Accurate |
| Highlighter Set<br>`pen-highlighter-set` | — | 101.6 × 16.9 mm | Set of 3 branded highlighters, assorted colours. | — | **Wrong**: Stock photo of five loose markers. | New: pen photo. A set of three in assorted colours. | Accurate |
| Marble Design Metal Ball Pens<br>`pen-marble-design-metal-ball` | Marble Colourway: White & Gold, Black & Silver | 101.6 × 20.3 mm | Metal ball pen, marble-effect barrel print. | — | **Wrong**: The shared white pen photo; this pen has a marble-effect barrel. | New: pen photo. Both Marble Colourways. The veining is indicative. | Accurate |
| Metal Twist Pen<br>`pen-metal-twist` | Finish: Silver, Gunmetal Black, Gold; Branding: Printed Logo, Laser Engraved Logo | 101.6 × 20.3 mm | Aluminium body, twist action, premium feel. | — | **Wrong**: Stock photo of a rose-gold pen, cropped; rose gold is not offered. | New: pen photo. Three Finishes. | Accurate |
| Multi-Function Pen<br>`pen-multi-function` | Barrel Colour: Black, Silver | 101.6 × 20.3 mm | 4-in-1 pen/pencil combo, click-select body. | — | **Wrong**: Stock photo of a plain click pen. | New: pen photo. Both Barrel Colours; the click-select sliders are visible. | Accurate |
| Multicolor Ball Pens<br>`pen-multicolor-ball` | Colour Pack: Assorted (6 colours), Bright Pack | 101.6 × 20.3 mm | Assorted multicolour pack ball pens. | — | **Wrong**: One white four-ink pen; the product is an assorted colour pack. | New: pen photo. The Assorted (6 colours) pack. | Accurate |
| New Cap Plastic Ball Pens<br>`pen-new-cap-plastic-ball` | Barrel Colour: Blue, Black | 101.6 × 20.3 mm | Cap-style plastic ball pen, firm clip. | — | **Wrong**: A metal-trimmed rollerball; the product is a plastic capped pen. | Kept. Owner-cleared photo. Kept until the model exists: no owned photo of a plastic capped pen. | **Wrong**, BL-01 |
| Parker Aster Deluxe Roller Ball Pens<br>`pen-parker-aster-deluxe` | Finish: Stainless Steel, Matte Black | 101.6 × 20.3 mm | Parker Aster Deluxe, stainless steel body. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-01 |
| Parker Odyssey Laque Black Chrome Trim Ball Pen<br>`pen-parker-odyssey-chrome` | Engraving: Name Engraving, None | 101.6 × 20.3 mm | Parker Odyssey, laque black, chrome trim. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-01 |
| Parker Odyssey Laque Black Gold Trim Roller Ball Pen<br>`pen-parker-odyssey-gold` | Engraving: None, Name Engraving | 101.6 × 20.3 mm | Parker Odyssey, laque black, gold trim. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-01 |
| Personalised Pens<br>`pen-personalised-basic` | Ink Colour: Blue, Black | 101.6 × 20.3 mm | Everyday ballpoint, personalised barrel print. | — | Accurate: Right pen, unprinted. | New: pen photo. White pen with a name on the barrel. | Accurate |
| Plastic Pens<br>`pen-plastic-basic` | Barrel Colour: Blue, Black, Red, Green | 101.6 × 20.3 mm | Lightweight bulk plastic ballpoint. | — | **Wrong**: The shared white pen photo; the barrels are blue, black, red or green. | New: pen photo. Four Barrel Colours. | Accurate |
| Premium Brass Metal Golden Ball Pens<br>`pen-premium-brass-golden` | Finish: Gold | 101.6 × 20.3 mm | Solid brass body, golden plated finish. | — | **Wrong**: The shared white pen photo; this pen is golden brass. | New: pen photo. Gold finish throughout. | Accurate |
| Premium Brush Stone Black Ballpoint Pens<br>`pen-premium-brush-stone-black` | Print Colour: Silver, Gold | 101.6 × 20.3 mm | Textured brush-stone black ballpoint. | — | **Wrong**: The shared white pen photo; this pen is textured black. | New: pen photo. Textured black barrel; both Print Colours. The grain is indicative. | Accurate |
| Premium Magnetic Metal Roller Pens<br>`pen-premium-magnetic-roller` | Finish: Gunmetal, Silver, Rose Gold | 101.6 × 20.3 mm | Metal rollerball, magnetic cap closure. | — | **Wrong**: The shared white pen photo; the finishes are gunmetal, silver and rose gold. | New: pen photo. Three Finishes. | Accurate |
| Premium Matte Pens<br>`pen-premium-matte` | Barrel Colour: Black, Navy, Grey | 101.6 × 20.3 mm | Soft-touch premium matte finish pen. | — | **Wrong**: The shared white pen photo; the barrels are black, navy or grey. | New: pen photo. Three Barrel Colours. | Accurate |
| Promotional Pens<br>`pen-promotional-basic` | Barrel Colour: Blue, White, Red | 101.6 × 20.3 mm | Wide-reach plastic promotional ballpoint. | — | Accurate: Right pen in white, unprinted. | New: pen photo. Three Barrel Colours. | Accurate |
| Recycled Paper Pen<br>`pen-recycled-paper` | — | 101.6 × 20.3 mm | Recycled paper barrel, eco-friendly giveaway. | — | **Wrong**: Stock photo of a white metal pen; the barrel is recycled paper. | Kept. Stock photo. Kept until the model exists. | **Wrong**, BL-01 |
| Sleek Metal Ballpoint Pens<br>`pen-sleek-metal-ballpoint` | Finish: Silver, Black, Blue | 101.6 × 20.3 mm | Slim brushed-metal ballpoint body. | — | **Wrong**: The shared white pen photo; the finishes are silver, black and blue. | New: pen photo. Three Finishes. | Accurate |
| Stylus Combo Pen<br>`pen-stylus-combo` | Barrel Colour: Black, Silver, Navy | 101.6 × 20.3 mm | Ballpoint + capacitive stylus tip in one pen. | — | **Wrong**: Stock photo of a tablet pencil. | New: pen photo. Owner-cleared stylus pen photo in its three Barrel Colours. | Accurate |
| Submarine Artistic Plastic Pens with Round Ring<br>`pen-submarine-artistic-round-ring` | Barrel Colour: Blue, Black, Silver | 101.6 × 20.3 mm | Plastic pen with decorative round ring. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| Submarine Fountain Pens<br>`pen-submarine-fountain` | Nib Size: Fine, Medium | 110.1 × 18.6 mm | Steel-nib fountain pen, lacquered barrel. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| Submarine Gold Plated Ball Pens<br>`pen-submarine-gold-plated-ball` | Finish: Gold | 101.6 × 20.3 mm | Full gold-plated Submarine ball pen. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| Submarine Liberty Watermark Ball Pens<br>`pen-submarine-liberty-watermark` | Finish: Silver, Gold | 101.6 × 20.3 mm | Ball pen with etched Liberty watermark. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| Submarine Mini Flat Clip Rose Gold Tip Metal Pens<br>`pen-submarine-mini-rose-gold-tip` | Finish: Rose Gold, Silver | 84.7 × 20.3 mm | Compact metal pen, rose gold tip accent. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| Submarine Roller Pens with Swarovski Crystal<br>`pen-submarine-roller-swarovski` | Crystal Colour: Clear, Blue, Red | 101.6 × 20.3 mm | Rollerball pen set with Swarovski crystal. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| Submarine Sleek Metal Roller Pens<br>`pen-submarine-sleek-roller` | Finish: Silver, Black | 101.6 × 20.3 mm | Slim torpedo-profile metal rollerball. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| Submarine Premium Xylo Steel Finish Roller Pens<br>`pen-submarine-xylo-steel-roller` | Finish: Steel, Gunmetal | 101.6 × 20.3 mm | Textured Xylo steel-finish rollerball. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-02 |
| SwissBrand Eternia Fountain Pens<br>`pen-swissbrand-eternia` | Nib Size: Fine, Medium | 110.1 × 18.6 mm | SwissBrand Eternia, lacquer fountain pen. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-03 |
| SwissBrand Legacy Trim Roller Ball Pens<br>`pen-swissbrand-legacy` | Finish: Silver, Gunmetal | 101.6 × 20.3 mm | SwissBrand Legacy, precision metal trim. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-03 |
| SwissBrand Zenith Trim Roller Ball Pens<br>`pen-swissbrand-zenith` | Finish: Satin Silver, Satin Black | 101.6 × 20.3 mm | SwissBrand Zenith, faceted satin trim. | — | **Wrong**: A generic white pen, not this branded model. | Kept. Owner-cleared photo. Only a photo of the real pen would be accurate; a look-alike must not be drawn. | **Wrong**, PH-03 |
| Triangle Wire Clip Ball Pens<br>`pen-triangle-wire-clip` | Barrel Colour: Blue, Orange, Black | 101.6 × 20.3 mm | Triangular grip barrel, thin wire clip. | — | **Wrong**: A round pen with a moulded clip; the product has a triangular barrel and a wire clip. | Kept. Owner-cleared photo. Kept until the model exists. | **Wrong**, BL-01 |
| Twist Plastic Ball Pens<br>`pen-twist-plastic-ball` | Barrel Colour: Blue, Black, White | 101.6 × 20.3 mm | Twist-action retractable plastic pen. | — | **Wrong**: A push-button pen; the product is twist-action with no button. | Kept. Owner-cleared photo. Kept until the model exists. | **Wrong**, BL-01 |
| Wheat Straw Pen<br>`pen-wheat-straw` | Colour: Natural, Green | 101.6 × 20.3 mm | Biodegradable wheat straw fibre composite body. | — | **Wrong**: Stock photo of patterned pens. | New: pen photo. Owner-cleared wheat straw pen photo in both Colours. | Accurate |
| White Opaque Assorted Color Pens<br>`pen-white-opaque-assorted` | Trim Colour: Red, Blue, Green, Yellow | 101.6 × 20.3 mm | White barrel, assorted colour trims. | — | Partly: White with white trims; the trims are coloured. | New: pen photo. Four Trim Colours. | Accurate |

### T-shirts

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Basic Polyester T-shirts - Colours<br>`apparel-tshirt-basic-polyester-colours` | Size: S, M, L, XL, XXL; Colour: Red, Royal Blue, Yellow, Green, Black | 350.4 × 406.4 mm | Budget polyester tee in a bright colour range. | — | Accurate | Kept. Site mockup. Crew-neck tee in Royal Blue, an offered colour. | Accurate |
| Classic Cotton T-Shirt<br>`apparel-tshirt-classic-cotton` | Size: S, M, L, XL, XXL; Colour: White, Black, Navy, Heather Grey; Print Placement: Front Only, Front & Back | 337.7 × 406.4 mm | 180gsm 100% cotton crew-neck, unisex fit. | shirt GLB, not used | Partly: Stock photo; a small t-shirt on a dark wall. | Site mockup. The site’s own mockup for this product. | Accurate |
| Full Sleeves T-Shirts<br>`apparel-tshirt-full-sleeves` | Size: S, M, L, XL, XXL; Colour: Black, Navy, Grey Melange | 326.3 × 406.4 mm | Full-sleeve 180gsm cotton t-shirt, breathable. | — | Partly: Right shirt, but white is not offered (Black, Navy, Grey Melange). | Kept. Site mockup. Right shirt, wrong colour. | Partly, BL-08 |
| Jack and Jones Printed T-Shirts<br>`apparel-tshirt-jack-jones-printed` | Size: S, M, L, XL, XXL; Colour: Black, White, Grey Melange, Navy | 398.7 × 406.4 mm | Jack & Jones branded cotton tee, printed graphic base. | — | Accurate | Kept. Site mockup. Shows the right product, but carries a third-party brand: needs the brand’s permission or a supplier photo. | Accurate, PH-04 |
| Kid's T-shirts<br>`apparel-tshirt-kids` | Size: S, M, L, XL, XXL; Colour: Red, Yellow, Sky Blue, White | 401.9 × 406.4 mm | 160gsm cotton tee sized for kids, easy-dress neck. | — | Accurate | Kept. Site mockup. Child-proportioned white tee with a sample print. | Accurate |
| Limited Edition Cotton T-Shirts<br>`apparel-tshirt-limited-edition-cotton` | Size: S, M, L, XL, XXL; Colour: Black, White, Olive | 396.7 × 406.4 mm | 220gsm cotton tee with woven label, limited runs. | — | Accurate | Kept. Site mockup. Black crew-neck tee with a sample print. | Accurate |
| Mark & Spencer Round Neck T-Shirts<br>`apparel-tshirt-mark-spencer-round-neck` | Size: S, M, L, XL, XXL; Colour: White, Navy, Grey Melange | 358.1 × 406.4 mm | M&S branded round-neck tee, soft cotton blend. | — | Accurate | Kept. Site mockup. Shows the right product, but carries a third-party brand: needs the brand’s permission or a supplier photo. | Accurate, PH-04 |
| Men's T-Shirts<br>`apparel-tshirt-mens` | Size: S, M, L, XL, XXL; Colour: White, Black, Navy, Heather Grey | 352 × 406.4 mm | 180gsm cotton crew-neck tee, classic men's fit. | — | Accurate | Kept. Site mockup. Crew-neck tee in Navy, an offered colour. | Accurate |
| Premium Men's Cotton T-Shirts<br>`apparel-tshirt-mens-premium-cotton` | Size: S, M, L, XL, XXL; Colour: White, Black, Navy, Bottle Green | 371 × 406.4 mm | 240gsm combed cotton tee, reinforced collar. | — | Accurate | Kept. Site mockup. Crew-neck tee in Navy, an offered colour. | Accurate |
| Performance Sports T-Shirt<br>`apparel-tshirt-performance` | Size: S, M, L, XL, XXL; Colour: White, Black, Royal Blue | 346.3 × 406.4 mm | Moisture-wicking polyester blend, athletic fit. | — | **Wrong**: Stock photo of a runner in another sports brand’s shirt. | Site mockup. The site’s own mockup for this product: athletic polyester knit, Royal Blue. | Accurate |
| Polyester T-shirts<br>`apparel-tshirt-polyester` | Size: S, M, L, XL, XXL; Colour: White, Black, Royal Blue, Red | 349.1 × 406.4 mm | Lightweight 100% polyester tee, quick-dry finish. | — | Accurate | Kept. Site mockup. White crew-neck tee. | Accurate |
| Premium V-Neck T-Shirt<br>`apparel-tshirt-vneck-premium` | Size: S, M, L, XL, XXL; Colour: White, Black, Maroon | 345 × 406.4 mm | 200gsm ring-spun cotton, v-neck cut. | — | Accurate | Kept. Site mockup. Black v-neck tee. | Accurate |
| Women's T-Shirts<br>`apparel-tshirt-womens` | Size: S, M, L, XL, XXL; Colour: White, Black, Pink, Navy | 331.2 × 406.4 mm | 180gsm cotton tee, fitted women's silhouette. | — | Accurate | Kept. Site mockup. Fitted tee in Pink. It has a v-neck; the catalogue does not state the neckline, so please confirm. | Accurate |

### Caps

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Chef Caps<br>`apparel-cap-chef` | Size: One Size (Adjustable); Colour: White, Black | 127 × 123.7 mm | Lightweight cotton chef cap, hospitality uniform. | — | Accurate | Kept. Site mockup. White pleated chef cap. | Accurate |
| Cotton Caps<br>`apparel-cap-cotton` | Size: One Size (Adjustable); Colour: Khaki, Navy, Black | 127 × 126.2 mm | Six-panel cotton cap, adjustable back strap. | — | Partly: A white cap; white is not offered. | Site mockup. Represented by the khaki six-panel cotton cap mockup: same construction, an offered colour. | Accurate |
| Unstructured Dad Cap<br>`apparel-cap-dad-hat` | Colour: Khaki, Black, Denim Blue | 127 × 114.2 mm | Unstructured low-profile cap, buckle-back closure. | — | **Wrong**: Stock photo of a cap with another brand’s logo, in a colour not offered. | Site mockup. The site’s own mockup for this product, Khaki. | Accurate |
| Embroidered Caps<br>`apparel-cap-embroidered` | Size: One Size (Adjustable); Colour: Black, Navy, White, Khaki | 124.1 × 127 mm | Structured cotton cap with embroidered logo finish. | — | Partly: Right cap, but the logo is a flat print, not embroidery. | Kept. Site mockup.  | Partly, BL-08 |
| Embroidered Denim Caps<br>`apparel-cap-embroidered-denim` | Size: One Size (Adjustable); Colour: Denim Blue, Black | 127 × 119.7 mm | Washed denim cap, embroidered front panel. | — | Partly: Right denim cap, no embroidery shown. | Kept. Site mockup.  | Partly, BL-08 |
| Premium Cotton Caps<br>`apparel-cap-premium-cotton` | Size: One Size (Adjustable); Colour: Khaki, White, Navy | 127 × 88.1 mm | Heavier premium cotton cap, sturdier brim. | — | Accurate | Kept. Site mockup. White six-panel cotton cap. Blank sample. | Accurate |
| Printed Caps<br>`apparel-cap-printed` | Size: One Size (Adjustable); Colour: Black, White, Red | 124.6 × 127 mm | Budget cotton cap, screen-printed logo area. | — | **Wrong**: An all-over print; the product has a screen-printed logo area on a plain cap. | Kept. Site mockup. Kept until the model exists. | **Wrong**, BL-08 |
| Promotional Plain Caps<br>`apparel-cap-promotional-plain` | Size: One Size (Adjustable); Colour: Black, Navy, White, Red | 127 × 102.4 mm | Lowest-cost plain cap for high-volume promos. | — | Accurate | Kept. Site mockup. White plain cap, as the product is sold. | Accurate |
| Puma Caps<br>`apparel-cap-puma` | Size: One Size (Adjustable); Colour: Black, Navy, Grey | 126.2 × 127 mm | Puma branded lightweight sports cap, curved brim. | — | Accurate | Kept. Site mockup. Shows the right product, but carries a third-party brand: needs the brand’s permission or a supplier photo. | Accurate, PH-04 |
| Structured Baseball Cap<br>`apparel-cap-structured` | Colour: Black, Navy, White; Logo Application: Embroidered, Printed | 127 × 119.5 mm | Six-panel structured cap, adjustable strap. | — | **Wrong**: Stock photo of a mesh-back trucker cap. | Site mockup. The site’s own mockup for this product, Navy. | Accurate |
| Woodland Caps<br>`apparel-cap-woodland` | Size: One Size (Adjustable); Colour: Olive, Khaki, Black | 127 × 116.3 mm | Woodland branded rugged cotton-blend outdoor cap. | — | Accurate | Kept. Site mockup. Shows the right product, but carries a third-party brand: needs the brand’s permission or a supplier photo. | Accurate, PH-04 |

### Paper Bags

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Paper Bags<br>`flyer-paper-bag` | Size: Small, Medium, Large | 260.1 × 270.9 mm | Branded kraft or white paper carry bags with handles. | — | Accurate | Kept. Site mockup. White paper bag with twisted handles. Blank sample. | Accurate |
| Custom Paper Bags<br>`pkg-bag-paper-custom` | Paper Stock: Kraft Brown, White Coated | 165.3 × 135.5 mm | Kraft paper carry bag with reinforced handles. | — | Accurate | Kept. Site mockup. White Coated paper bag with twisted handles. Blank sample. | Accurate |
| Kraft Paper Shopping Bag<br>`bag-paper-kraft` | — | 162.6 × 186.3 mm | Uncoated kraft paper, flat handles, recyclable. | — | **Wrong**: Stock photo of another shop’s bag ("Henry"). | Site mockup. The site’s own mockup: uncoated kraft. Its handles are twisted paper; the product says flat handles. | Partly, BL-09 |
| Laminated Paper Shopping Bag<br>`bag-paper-laminated` | Finish: Gloss Lamination, Matte Lamination | 162.6 × 186.3 mm | Rigid glossy paper, twisted rope handles. | — | **Wrong**: Stock photo of a bag with ribbon handles. | Site mockup. The site’s own mockup: rigid paper, rope handles. | Accurate |
| Full-Print Paper Bags<br>`sign-paper-bag-full-print` | Bag Size: Small (8in x 10in), Medium (10in x 13in), Large (13in x 17in) | 252 × 203.2 mm | Full-colour branded kraft paper carrier bags. | — | Partly: Right bag, but blank white; the product is full-print. | Kept. Site mockup. Right bag, no print shown. | Partly, BL-09 |

### Gift Boxes

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Rigid Gift Box<br>`packaging-rigid-gift-box` | Lid Style: Lift-Off Lid, Magnetic Closure | 263.7 × 169.9 mm | Two-piece rigid box, premium retail packaging. | Box lab | **Wrong**: Stock photo of ribboned gift boxes. | New: box model. Two-piece rigid box, lid 264 × 170 mm (the Studio’s print area); Lift-Off Lid. | Accurate |
| Pull Out Boxes<br>`pkg-box-pull-out` | Size: Small (6"x4"x2"), Large (10"x7"x3") | 204.4 × 128.8 mm | Drawer-style sliding box for gift packaging. | Box lab | Accurate: Right construction, blank. | New: box model. The Small size, 6 × 4 × 2 in: tray and sleeve, printed. | Accurate |

### Custom Cartons

| Product | Options | Printed size | Material and construction | 3D model | Picture before | Picture now | Verdict |
|---|---|---|---|---|---|---|---|
| Auto Lock Bottom Boxes<br>`pkg-box-auto-lock-bottom` | Size: Small (6"x4"x3"), Medium (9"x6"x4") | 216.2 × 210 mm | Self-locking carton base, no glue or tape. | Box lab, no locking base | Partly: Right carton, but the locking base is not visible. | Kept. Site mockup. Right carton; the locking base, which is the product’s point, is not visible. | Partly, BL-07 |
| Chocolate Bar Boxes<br>`pkg-box-chocolate-bar` | Board Weight: 250 GSM, 300 GSM | 114 × 56.6 mm | Slim printed carton for chocolate bars. | Box lab | Accurate: Right construction, blank. | New: box model. Slim tuck-end carton with the Studio’s 114 × 57 mm front; the depth is an estimate. | Accurate |
| Lock Bottom Boxes<br>`pkg-box-lock-bottom` | Size: Small (6"x4"x3"), Medium (9"x6"x4") | 166.4 × 127 mm | Interlocking-base carton, fast hand assembly. | Box lab, no locking base | Partly: Right carton, but the locking base is not visible. | Kept. Site mockup. Right carton; the locking base, which is the product’s point, is not visible. | Partly, BL-07 |
| Popcorn Boxes<br>`pkg-box-popcorn` | Size: Regular, Large | 114.5 × 110.1 mm | Leak-resistant printed carton for popcorn. | — | Accurate | Kept. Site mockup. Open popcorn carton with a scalloped rim. Blank sample. | Accurate |
| Soap Boxes<br>`pkg-box-soap` | Board Weight: 250 GSM, 300 GSM | 140.4 × 102.3 mm | Compact printed carton for bar soap. | Box lab | Accurate: Right construction, blank. | New: box model. Tuck-end carton with the Studio’s 140 × 102 mm front; the depth is an estimate. | Accurate |
| Tuck Top Boxes<br>`pkg-box-tuck-top` | Board Weight: 300 GSM, 400 GSM | 144.8 × 177.8 mm | Tuck-in lid folding carton, tape-free closure. | Box lab | Accurate: Right construction, blank. | New: box model. Tuck-top carton with the Studio’s 145 × 178 mm front; the depth is an estimate. | Accurate |

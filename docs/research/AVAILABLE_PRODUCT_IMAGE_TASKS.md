# Product images still to make

Written for Claude Desktop (Blender, BL tasks) and for the person who contacts suppliers (PH tasks).
Dated 15 Dec 2026. The reasons are in `AVAILABLE_PRODUCT_IMAGE_AUDIT.md`.

**Update 26 Dec 2026:** all 22 BL-01 to BL-10 pictures are on the site. 14 of the 158 Available products still don't have an accurate
picture: the branded pens, which need photos from the supplier. The rest of this file is the original brief.

| | Products | Status | Waiting for |
|---|---:|---|---|
| BL-01 to BL-10 | 22 | **Done** (26 Dec 2026) | – |
| PH-01 to PH-03 | 14 | **Blocked** | Photos of the real Parker, Submarine and SwissBrand pens |
| PH-04 | 4 | **Blocked** | Permission from four clothing brands. These pictures show the right product, so they are not among the 36. |

The machine-readable list is in `scripts/catalogue/product-images.json` (`tasks`, and `task` on each product).

## The 22 renders to deliver

Root folder: `D:\Development Filed\Scrab\aaraprint-3d-lab\product-images\`

| Model to build | Save the render as (inside the root folder) | Picture shown until then |
|---|---|---|
| Capped plastic stick pen | `BL-01\renders\pen-getz-cap-type.png` | Wrong: metal-trimmed rollerball |
| Capped plastic pen with reshaped clip | `BL-01\renders\pen-new-cap-plastic-ball.png` | Wrong: the same rollerball |
| Rolled recycled-card pen | `BL-01\renders\pen-recycled-paper.png` | Wrong: white metal pen (stock photo) |
| Three-sided pen with wire clip | `BL-01\renders\pen-triangle-wire-clip.png` | Wrong: round pen |
| Twist-action plastic pen | `BL-01\renders\pen-twist-plastic-ball.png` | Wrong: push-button pen |
| Double-walled steel travel mug with lid | `BL-02\renders\mug-insulated-travel.png` | Partly: our insulated tumbler in both colours |
| 15 oz ceramic mug | `BL-02\renders\mug-large-latte-15oz.png` | Wrong: small cup (stock photo) |
| Saddle-stitched booklet | `BL-03\renders\flyer-booklet.png` | Wrong: hardback book |
| Roll-up standee with fabric panel | `BL-04\renders\sign-standee-fabric-elegant.png` | Partly: our standard roll-up standee |
| Mini tabletop roll-up | `BL-04\renders\sign-standee-tabletop.png` | Wrong: card on an oval base |
| Acrylic L-stand | `BL-05\renders\sign-qr-code-stand.png` | Partly: right stand, no QR code |
| Open pen gift box, rollerball | `BL-06\renders\pen-executive-roller.png` | Partly: right pens, no box |
| Open pen gift box, fountain pen | `BL-06\renders\pen-fountain-gift-set.png` | Partly: right pens, no box |
| Carton with crash-lock base | `BL-07\renders\pkg-box-auto-lock-bottom.png` | Partly: base not visible |
| Carton with snap-lock (1-2-3) base | `BL-07\renders\pkg-box-lock-bottom.png` | Partly: base not visible |
| Full-sleeve t-shirt | `BL-08\renders\apparel-tshirt-full-sleeves.png` | Partly: white, which is not sold |
| Structured cotton cap, stitched logo | `BL-08\renders\apparel-cap-embroidered.png` | Partly: flat print, not embroidery |
| Denim cap, stitched logo | `BL-08\renders\apparel-cap-embroidered-denim.png` | Partly: no embroidery |
| Cotton cap, screen-printed front | `BL-08\renders\apparel-cap-printed.png` | Wrong: all-over print |
| Kraft bag with flat tape handles | `BL-09\renders\bag-paper-kraft.png` | Partly: twisted handles |
| Full-print paper bag, three sizes | `BL-09\renders\sign-paper-bag-full-print.png` | Partly: blank bag |
| Acrylic and metal keychains | `BL-10\renders\flyer-custom-keychain.png` | Partly: our acrylic keychains, no metal one |

Each task folder also needs its model (for example `BL-01\BL-01.blend`) and a short `NOTES.md` with the measurements
and any licence. Claude Code turns each PNG into `public/product-images/<slug>.webp` in the website repository.

## Rules for every Blender task

1. Model the product the catalogue describes. Where a size is not given, the task says "estimate":
   use the value here, and write it in the hand-over note.
2. No real brand, logo, person or copied artwork. Printed samples say "YOUR LOGO" or use an invented name.
3. Work only in the task's own folder under `D:\Development Filed\Scrab\aaraprint-3d-lab\product-images\`.
   Don't change the `business-cards` or `packaging-boxes` labs; copy what you need from them.
4. Don't commit `.blend` files to the website repository.

### The picture

| Setting | Value |
|---|---|
| Size | 1000 × 1000 px PNG, transparent background with a soft contact shadow |
| Framing | The whole product, centred, about 5% margin on the tightest side. The site crops nothing. |
| Light | Soft daylight studio: large key light from the upper left, narrow strip light on the right, white surroundings |
| Colour | Khronos PBR Neutral view, exposure −0.2, no colour grading |
| Render | Cycles, 64 samples or more, denoised |
| File name | `<product slug>.png`, exactly as in the list above |

The scripts behind the pictures already on the site are in
`D:\Development Filed\Scrab\product-image-review\render-scripts\`. `studio.py` sets up this light, camera and
colour, so start from it to make the new pictures match.

### Hand-over

A task can be delivered on its own; it doesn't have to wait for the others. Claude Code then converts the PNGs to WebP, adds
them to `public/product-images/`, updates `scripts/catalogue/product-images.json`, runs
`npm run data:images` and checks each one on the category card, the listing card and the product page.

## Order of work

Do BL-02, BL-04, BL-05 and BL-10 first: one simple shape each. Then BL-01 (five pens), BL-03, BL-07 and
BL-09. BL-06 and BL-08 take the longest.

---

## BL-01 Plastic and paper pens

All five are about 140 mm long with a 10 to 11 mm barrel (estimate). The print area on the barrel is
101.6 × 20.3 mm in the Studio. Show a one-colour "YOUR LOGO" along the barrel.

| File | Show | Must be visible |
|---|---|---|
| `pen-getz-cap-type` | 3 pens: blue, red, black | Plastic stick pen with a **snap-fit cap and no push button**. One pen with the cap off. |
| `pen-new-cap-plastic-ball` | 2 pens: blue, black | Plastic pen with a cap and a **firm, reshaped clip**. One with the cap off. Must look different from the Getz pen. |
| `pen-recycled-paper` | 2 pens, natural card | Barrel of **rolled brown recycled card**, with visible fibre; plain plastic tip and clip |
| `pen-triangle-wire-clip` | 3 pens: blue, orange, black | **Three-sided barrel** with rounded edges, and a **thin bent-wire clip** |
| `pen-twist-plastic-ball` | 3 pens: blue, black, white | Smooth plastic barrel, **twist join, no button**; tip showing on one pen and retracted on the others |

## BL-02 Mugs

| File | Show | Must be visible |
|---|---|---|
| `mug-insulated-travel` | 2 mugs: silver steel, matte black | Double-walled steel travel mug with its **spill-proof lid on**. About 85 mm across, 170 mm tall (estimate). Wrap print 228.6 × 114.3 mm. |
| `mug-large-latte-15oz` | 2 white mugs: white handle, black handle | **15 oz** ceramic mug, about 86 mm across and 119 mm tall (estimate), visibly taller than the 11 oz mug. Wrap print 254 × 88.9 mm. |

You can start the 15 oz mug from `assets/3d/mugs/standard-11oz/standard-11oz-mug.glb`, but rebuild the
handle at the new height; don't scale the whole mug.

## BL-03 Booklet

`flyer-booklet`: a **saddle-stitched** booklet, 170gsm gloss, with two staples on the fold. The Studio's
print area is 224.8 × 297 mm. Show one closed copy with a printed cover and one open at the middle, so the
staples are visible. Page counts are 8, 16 and 24; use 16. It must not look like a hardback or a
glue-bound book.

## BL-04 Roll-up standees

| File | Show | Must be visible |
|---|---|---|
| `sign-standee-tabletop` | The three sizes side by side: 5 × 7, 8 × 10 and 11 × 14 in | A **mini roll-up**: small aluminium cassette base, rear pole, top bar, printed panel |
| `sign-standee-fabric-elegant` | One standee, 80 cm wide, about 200 cm tall (estimate), with its nylon carry bag | The same roll-up mechanism with a **matte woven fabric** panel; no gloss, soft weave visible close up |

One parametric cassette model can serve both.

## BL-05 QR code stand

`sign-qr-code-stand`: clear acrylic **L-shaped** counter stand, 3 mm thick, in both sizes: 4 × 6 in and
5 × 7 in. Print a QR code with a "Scan for our menu" headline. The code must encode the plain text
`YOUR LINK HERE`, not a web address.

## BL-06 Pen gift boxes

| File | Show | Must be visible |
|---|---|---|
| `pen-executive-roller` | Brushed silver and matte black rollerball pens | One pen in its **open gift box**, one beside it |
| `pen-fountain-gift-set` | Black lacquer and navy lacquer fountain pens, gold-tone trim | One pen in an **open branded gift box** ("YOUR LOGO" on the lid), cap off to show the nib |

Box about 175 × 55 × 30 mm (estimate), dark board with a soft insert. The site already has a picture of each
pair of pens without the box: `public/product-images/<slug>.webp`. Keep the same colours.

## BL-07 Cartons with a locking base

Both come in Small (6 × 4 × 3 in) and Medium (9 × 6 × 4 in). Use Small. Show two boxes: one upright and
printed, one lying down so that the **base faces the camera**.

| File | Base to show |
|---|---|
| `pkg-box-auto-lock-bottom` | **Pre-glued crash-lock** base: two diagonal glued flaps that snap flat when the box opens |
| `pkg-box-lock-bottom` | **Snap-lock (1-2-3)** base: one large flap, two side flaps and a tongue pushed into the slot |

The carton generator in `aaraprint-3d-lab\packaging-boxes` has tuck-end boxes; it needs these two base types.

## BL-08 Clothing and caps

| File | Show | Must be visible |
|---|---|---|
| `apparel-tshirt-full-sleeves` | Full-sleeve t-shirts in black, navy and grey melange | Long sleeves with cuffs, round neck, 180gsm cotton, no print needed |
| `apparel-cap-embroidered-denim` | Denim caps in blue and black | Washed denim, and a **stitched** front logo with visible thread |
| `apparel-cap-embroidered` | Structured cotton caps in black, navy, white and khaki | A **stitched** front logo with visible thread; the current picture shows a flat print |
| `apparel-cap-printed` | Plain cotton caps in black, white and red | A **flat one-colour screen print** on the front panel only; no all-over pattern |

No person or mannequin: use a ghost shape or lay the shirt flat. Build or buy a garment mesh with a licence
that allows commercial use, and name the licence in the hand-over note.

## BL-09 Paper bags

| File | Show | Must be visible |
|---|---|---|
| `bag-paper-kraft` | One brown kraft bag with a one-colour logo | Uncoated fibre and **flat paper-tape handles**, not twisted cord |
| `sign-paper-bag-full-print` | The three sizes: 8 × 10, 10 × 13 and 13 × 17 in | Full-colour artwork **printed edge to edge** on the front and the side gusset |

## BL-10 Custom keychains

`flyer-custom-keychain`: two keychains side by side, about 50 mm each. One is clear **acrylic** in a custom
cut shape with a full-colour print. The other is **metal** with an engraved logo. Both have a split ring and a
short chain.

---

## Photos and permission from suppliers: blocked

Nothing can be done on these until a supplier answers. A drawn look-alike would be a false picture of a
branded product, so it must not be made. The same goes for the pen pictures on the current live site: their
rights are unknown, and some brands share nearly the same AI-generated picture. These need the supplier's own photos,
with written permission to use them on the website. Ask for a front view on white, at least 1200 px wide, for
each finish listed.

| Task | Brand | Products and finishes |
|---|---|---|
| PH-01 | Parker | Aster Deluxe rollerball (Stainless Steel, Matte Black); Odyssey Laque Black ball pen, chrome trim; Odyssey Laque Black rollerball, gold trim |
| PH-02 | Submarine | Artistic round ring (Blue, Black, Silver); Fountain; Gold Plated ball; Liberty Watermark (Silver, Gold); Mini Flat Clip (Rose Gold, Silver); Roller with Swarovski crystal (Clear, Blue, Red); Sleek Metal roller (Silver, Black); Xylo Steel roller (Steel, Gunmetal) |
| PH-03 | SwissBrand | Eternia fountain; Legacy rollerball (Silver, Gunmetal); Zenith rollerball (Satin Silver, Satin Black) |
| PH-04 | Jack & Jones, Marks & Spencer, Puma, Woodland | Printed t-shirt; round-neck t-shirt; cap; cap. The current pictures show the right products: ask for permission, or for replacement photos. |

If you have the pens in stock, your own phone photo on white paper in daylight also works for PH-01 to PH-03.
Permission to sell them as branded products is a separate question for each supplier.

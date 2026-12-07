/**
 * The business card's cut edge (BC-2): what a cut through the card shows across its thickness —
 * the paper layers, a coloured core between them, the bond line where layers meet, and the
 * lamination film at both faces. Pure, no three.js: `card-3d-preview.tsx` turns the strip into
 * textures on the edge's `uv2`.
 *
 * A port of the card lab's edge (WEB-HANDOFF.md §6; `07_export_glb.py` `bake_edge`, with the
 * per-card defaults of `04_presets_scene.py`), checked against the lab's own exported strips. The
 * lab's painted and gilded edges are deliberately not ported: no card the 3D preview draws has one
 * (Extra Thick's Painted Colour Edge stays on 2D, as no colour is offered).
 *
 * The strip is `cols` × `rows` pixels; colour changes across the thickness only. Row 0 is the
 * front-face side of the edge (the geometry's uv2 v = 0), the last row the back-face side.
 */

export type Rgb = readonly [number, number, number];

/** Everything the edge strip needs, linear RGB (lab field names in comments). */
export interface CardEdgeRecipe {
  /** Front layer (`top_rgb`), the core between the layers (`core_rgb`), back layer (`bottom_rgb`). */
  frontRgb: Rgb;
  coreRgb: Rgb;
  backRgb: Rgb;
  /** The core's share of the thickness, centred (`core_fraction`; 0: no core). */
  coreFraction: number;
  /** How dark the line where layers meet reads, 0–1 (`ply_line`; 0: one solid sheet). */
  plyLine: number;
  /** Lamination film's share of the thickness at each face (`film_fraction`). */
  filmFraction: number;
  /** Paper fibre roughness (`roughness`) and the cut film's (`film_roughness`). */
  roughness: number;
  filmRoughness: number;
}

export interface CardEdgeStrip {
  width: number;
  height: number;
  /** RGBA, sRGB-encoded colour. */
  colour: Uint8Array;
  /** RGBA, linear: G = roughness, B = metalness (glTF metallic-roughness packing). */
  roughness: Uint8Array;
}

/** The darkest a bond line goes (the lab's 0.05 grey). */
const LINE_RGB = 0.05;
/** Half-width of a bond line, as a share of the thickness (the lab's 0.012). */
const LINE_HALF_WIDTH = 0.012;

/** Linear → sRGB transfer, clamped (the lab's `lin_to_srgb`). */
export function linearToSrgb(c: number): number {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
}

const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/** Colour and roughness at one height through the edge: `v` from 1 (front face) to 0 (back face), as the lab. */
export function edgeAt(recipe: CardEdgeRecipe, v: number): { rgb: [number, number, number]; roughness: number } {
  let rgb: Rgb = v > 0.5 ? recipe.frontRgb : recipe.backRgb;
  const half = recipe.coreFraction * 0.5;
  const fromMiddle = Math.abs(v - 0.5);
  if (fromMiddle < half) rgb = recipe.coreRgb;
  const line = Math.abs(fromMiddle - half) < LINE_HALF_WIDTH ? recipe.plyLine : 0;
  const mixed = rgb.map((c) => c + (LINE_RGB - c) * line) as [number, number, number];
  const inFilm = v < recipe.filmFraction || v > 1 - recipe.filmFraction;
  return { rgb: mixed, roughness: inFilm ? recipe.filmRoughness : recipe.roughness };
}

/** The edge strip: `cols` identical columns of `rows` samples through the thickness. */
export function bakeCardEdge(recipe: CardEdgeRecipe, rows = 256, cols = 8): CardEdgeStrip {
  const colour = new Uint8Array(rows * cols * 4);
  const roughness = new Uint8Array(rows * cols * 4);
  for (let row = 0; row < rows; row += 1) {
    // Pixel centres; row 0 is the front face (v = 1 in the lab's Blender convention).
    const { rgb, roughness: r } = edgeAt(recipe, 1 - (row + 0.5) / rows);
    const c = rgb.map((x) => byte(linearToSrgb(x)));
    for (let col = 0; col < cols; col += 1) {
      const i = (row * cols + col) * 4;
      colour.set([c[0]!, c[1]!, c[2]!, 255], i);
      roughness.set([255, byte(r), 0, 255], i);
    }
  }
  return { width: cols, height: rows, colour, roughness };
}

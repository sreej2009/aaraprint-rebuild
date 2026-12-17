/**
 * Artwork cutline engine (M2): from complete customer artwork to an editable cutline that is kept
 * apart from the print artwork. No UI and no export format here: the Studio cutline layer (M3)
 * and the production files (pending decision D8) build on it.
 */
export { maskFromImage, imageProblem, inkTouchesEdge, MAX_ARTWORK_PIXELS, MAX_ARTWORK_SIDE_PX, type MaskResult } from './mask';
export { detectCutline } from './detect';
export { checkCutline, cutlineShapeIssues } from './check';
export { confirmCutline, createCutline, insertPoint, isConfirmed, movePoint, removePoint, replacePoints, resetToDetected, smoothCutline, type EditResult } from './edit';
export { toTrimOutline } from './outline';
export { DEFAULT_ANALYSIS_MAX_PX, DEFAULT_MIN_PIECE_AREA_MM2, DEFAULT_SIMPLIFY_MM, MAX_CUTLINE_POINTS, settingsProblem } from './settings';
export type * from './types';

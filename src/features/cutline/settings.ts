import type { CutlineIssue, CutlineSettings } from './types';

/** Engine defaults. They control precision only; none of them is a supplier's cutting limit. */
export const DEFAULT_SIMPLIFY_MM = 0.1;
export const DEFAULT_ANALYSIS_MAX_PX = 2048;
export const DEFAULT_MIN_PIECE_AREA_MM2 = 1;
/** More vertices than this is flagged as too complex to edit or check reliably. */
export const MAX_CUTLINE_POINTS = 4000;

const finiteAtLeast = (v: unknown, min: number) => typeof v === 'number' && Number.isFinite(v) && v >= min;

/** Why the settings can't be used, or null. */
export function settingsProblem(settings: CutlineSettings): string | null {
  if (!settings || typeof settings !== 'object') return 'Cutline settings are missing.';
  if (!finiteAtLeast(settings.offsetMm, 0) || settings.offsetMm > 100) return 'The cut offset must be between 0 and 100 mm.';
  if (!finiteAtLeast(settings.safeMarginMm, 0) || settings.safeMarginMm > 100) return 'The safe margin must be between 0 and 100 mm.';
  if (settings.simplifyMm !== undefined && (!finiteAtLeast(settings.simplifyMm, 0) || settings.simplifyMm > 5)) return 'The simplification tolerance must be between 0 and 5 mm.';
  if (settings.analysisMaxPx !== undefined && (!Number.isInteger(settings.analysisMaxPx) || settings.analysisMaxPx < 64 || settings.analysisMaxPx > 8192)) return 'The analysis size must be a whole number between 64 and 8192.';
  if (settings.minPieceAreaMm2 !== undefined && !finiteAtLeast(settings.minPieceAreaMm2, 0)) return 'The smallest piece area can’t be negative.';
  if (settings.minBridgeMm !== undefined && (!finiteAtLeast(settings.minBridgeMm, 0) || settings.minBridgeMm === 0)) return 'The narrowest cuttable width must be more than 0 mm.';
  if (settings.minInnerRadiusMm !== undefined && (!finiteAtLeast(settings.minInnerRadiusMm, 0) || settings.minInnerRadiusMm === 0)) return 'The tightest inside corner must be more than 0 mm.';
  return null;
}

export function settingsIssue(settings: CutlineSettings): CutlineIssue | null {
  const problem = settingsProblem(settings);
  return problem ? { code: 'invalid-settings', severity: 'error', message: problem } : null;
}

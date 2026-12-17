import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { CutlineIssue, CutlineReport } from '@/features/cutline';
import { Badge } from '@/design-system';
import { cn } from '@/lib/cn';
import type { CutlineState } from './model';

/** The cut line's colour on screen (not a print colour: the cutline is never printed). */
export const CUT_COLOUR = '#d6246e';
/** The safe-margin band inside the cut. */
export const SAFE_COLOUR = '#d98a00';

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 } as const;
const ICONS = { error: CircleAlert, warning: TriangleAlert, info: Info } as const;
const TONES = { error: 'text-danger', warning: 'text-warning-strong', info: 'text-accent-strong' } as const;
const LABELS = { error: 'Problem', warning: 'Check this', info: 'Note' } as const;

const formatArea = (mm2: number) => (mm2 < 10 ? mm2.toFixed(1) : Math.round(mm2).toString());

/** Problems, warnings and notes, worst first. */
export function IssueList({ issues, testId = 'cutline-issues' }: { issues: readonly CutlineIssue[]; testId?: string }) {
  if (issues.length === 0) return null;
  const sorted = [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  return (
    <ul className="flex flex-col gap-2" data-testid={testId}>
      {sorted.map((issue, i) => {
        const Icon = ICONS[issue.severity];
        return (
          <li key={`${issue.code}-${i}`} className="flex gap-2 text-body-sm" data-severity={issue.severity} data-code={issue.code}>
            <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', TONES[issue.severity])} />
            <span className="min-w-0">
              <span className="sr-only">{LABELS[issue.severity]}: </span>
              {issue.message}
              {issue.areaMm2 !== undefined && issue.areaMm2 > 0 && <span className="text-fg-muted"> (about {formatArea(issue.areaMm2)} mm²)</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The supplier's cutter limits aren't known yet (D4): said plainly wherever the checks are shown,
 * instead of the engine's own note, so it is never mistaken for a pass.
 */
export function LimitsPendingNote() {
  return (
    <p className="text-caption text-fg-muted" data-testid="cutline-limits-pending">
      Not checked yet: the narrowest part and the tightest inside corner the cutter can make. Our supplier hasn’t confirmed those limits.
    </p>
  );
}

/** "Confirmed", "Not confirmed", "Needs a new cutline", "No cutline yet". */
export function CutlineStatus({ state, className }: { state: CutlineState; className?: string }) {
  if (state.kind === 'confirmed') {
    return (
      <Badge tone="success" icon={<CircleCheck aria-hidden="true" />} className={className}>
        Confirmed
      </Badge>
    );
  }
  if (state.kind === 'unconfirmed') return <Badge tone="warning" className={className}>Not confirmed</Badge>;
  if (state.kind === 'stale') return <Badge tone="danger" className={className}>Needs a new cutline</Badge>;
  return <Badge tone="neutral" className={className}>No cutline yet</Badge>;
}

/** The measured distances, in plain words. */
export function ReportSummary({ report, offsetMm, safeMarginMm }: { report: CutlineReport | null; offsetMm: number; safeMarginMm: number }) {
  const rows: [string, string][] = [
    ['Cut offset', `${offsetMm} mm outside the artwork`],
    ['Safe margin', `${safeMarginMm} mm inside the cut`],
  ];
  if (report) {
    // Not measurable while the cutline itself is broken (crosses itself, too few points…).
    const clearance = !Number.isFinite(report.clearanceMm) ? 'Not measured yet' : report.clearanceMm < 0 ? 'Artwork crosses the cut' : `${report.clearanceMm.toFixed(1)} mm`;
    rows.push(['Closest artwork to the cut', clearance]);
    if (report.artworkOutsideMm2 > 0) rows.push(['Artwork outside the cut', `about ${formatArea(report.artworkOutsideMm2)} mm²`]);
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-body-sm" data-testid="cutline-measures">
      {rows.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-fg-muted">{term}</dt>
          <dd className="text-right font-medium text-fg tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

import { Download, ImageOff, LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { Badge, BrandLogo, Button, toast, type BadgeTone } from '@/design-system';
import { cn } from '@/lib/cn';
import { formatTime } from './dates';
import { backOffice } from './office';
import { JOB_LABELS, STAGE_LABELS, type JobEvent, type JobStatus, type OrderFile, type OrderStage } from './types';

/** The frame of the admin and vendor pages. */
export function OfficeShell({ area, links = [], onSignOut, children }: { area: string; links?: { to: string; label: string }[]; onSignOut?: () => void; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface-subtle">
      <header className="border-b border-border bg-surface">
        <div className="container-page flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 py-2">
          <Link to="/" aria-label="Aaraprint shop" className="flex items-center gap-3">
            <BrandLogo className="h-8 w-fit" />
          </Link>
          <span className="text-body-sm font-semibold text-fg-muted">{area}</span>
          {links.length > 0 && (
            <nav aria-label={area} className="flex gap-1 max-sm:order-last max-sm:w-full">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end
                  className={({ isActive }) => cn('rounded-md px-3 py-2.5 text-body-sm font-semibold', isActive ? 'bg-accent-soft text-accent-strong' : 'text-fg hover:bg-surface-sunken')}
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>
          )}
          {onSignOut && (
            <Button variant="ghost" size="sm" className="ml-auto" onClick={onSignOut}>
              <LogOut aria-hidden="true" /> Sign out
            </Button>
          )}
        </div>
      </header>
      <aside aria-label="Demo" className="border-b border-warning/35 bg-warning-soft py-2 text-body-sm text-fg">
        <span className="container-page block">Demo: orders, vendors and changes are kept in this browser only, until the shop has a server.</span>
      </aside>
      <main id="main-content" className="container-page flex w-full flex-1 flex-col gap-6 py-6 md:py-8">
        {children}
      </main>
    </div>
  );
}

const STAGE_TONES: Record<OrderStage, BadgeTone> = { new: 'warning', 'with-vendors': 'accent', ready: 'success', dispatched: 'success', delivered: 'neutral', cancelled: 'danger' };
const JOB_TONES: Record<JobStatus, BadgeTone> = { assigned: 'warning', accepted: 'accent', printing: 'accent', ready: 'success', dispatched: 'success', declined: 'danger' };

export const StageBadge = ({ stage }: { stage: OrderStage }) => <Badge tone={STAGE_TONES[stage]}>{STAGE_LABELS[stage]}</Badge>;
export const JobBadge = ({ status }: { status: JobStatus }) => <Badge tone={JOB_TONES[status]}>{JOB_LABELS[status]}</Badge>;


export function DesignThumbnail({ src, name }: { src: string | null; name: string }) {
  return (
    <span className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface-sunken">
      {src ? <img src={src} alt={`Approved design for ${name}`} className="size-full object-contain" /> : <ImageOff aria-hidden="true" className="size-6 text-fg-subtle" />}
    </span>
  );
}

async function download(files: readonly OrderFile[]): Promise<void> {
  for (const file of files) {
    const blob = await backOffice().readFile(file.key);
    if (!blob) throw new Error(`${file.fileName} is missing.`);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const inches = (px: number, dpi: number) => (px / dpi).toFixed(1);

export function FileList({ files }: { files: readonly OrderFile[] }) {
  const get = (chosen: readonly OrderFile[]) => void download(chosen).catch((error: unknown) => toast({ tone: 'danger', title: 'Download failed', description: error instanceof Error ? error.message : 'Try again.' }));
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-body-sm font-semibold text-fg">Print files</h3>
      <ul className="flex flex-col gap-2">
        {files.map((file) => (
          <li key={file.key} className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Button size="sm" variant="secondary" onClick={() => get([file])} aria-label={`Download ${file.fileName}`} data-testid="download-file">
              <Download aria-hidden="true" /> {file.surfaceLabel}
              {file.role === 'finish-plate' ? ' finish plate' : ''}
            </Button>
            <span className="text-caption text-fg-muted">
              {inches(file.widthPx, file.dpi)} × {inches(file.heightPx, file.dpi)} in with bleed, {file.dpi} DPI, PNG, {size(file.bytes)}
            </span>
          </li>
        ))}
      </ul>
      {files.length > 1 && (
        <Button size="sm" variant="ghost" className="w-fit" onClick={() => get(files)}>
          Download all {files.length}
        </Button>
      )}
    </div>
  );
}

export function JobHistory({ history }: { history: readonly JobEvent[] }) {
  return (
    <ol className="flex flex-col gap-1 text-caption text-fg-muted">
      {history.map((event) => (
        <li key={`${event.status}-${event.at}`}>
          {formatTime(event.at)}: {JOB_LABELS[event.status]}
          {event.note ? `. “${event.note}”` : ''}
        </li>
      ))}
    </ol>
  );
}

export function OptionList({ options, quantity }: { options: readonly { name: string; value: string }[]; quantity: number }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-body-sm">
      {[...options, { name: 'Sets', value: String(quantity) }].map((o) => (
        <div key={o.name} className="contents">
          <dt className="text-fg-muted">{o.name}</dt>
          <dd className="font-medium text-fg">{o.value}</dd>
        </div>
      ))}
    </dl>
  );
}

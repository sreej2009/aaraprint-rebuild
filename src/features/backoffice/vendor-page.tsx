import { PackageOpen } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Callout, Card, EmptyState, Field, Input, PageHeader, SegmentedControl, Spinner, toast } from '@/design-system';
import { useHydrated } from '@/lib/use-hydrated';
import { formatDay, formatTime } from './dates';
import { backOffice } from './office';
import { DesignThumbnail, FileList, JobBadge, JobHistory, OfficeShell, OptionList } from './office-shell';
import { setSession, useSession } from './session';
import { NEXT_STATUSES, type JobStatus, type VendorJob } from './types';
import { useOffice } from './use-office';

export function VendorPage() {
  const hydrated = useHydrated();
  const vendorId = useSession('vendor');
  const { data } = useOffice(async (office) => ({ vendor: vendorId ? await office.getVendor(vendorId) : null }), [vendorId]);
  if (!hydrated || !data) return <OfficeShell area="Vendor">{<Spinner />}</OfficeShell>;
  const { vendor } = data;
  if (!vendor?.active) {
    return (
      <OfficeShell area="Vendor">
        <VendorSignIn />
      </OfficeShell>
    );
  }
  return (
    <OfficeShell area={vendor.name} onSignOut={() => setSession('vendor', null)}>
      <VendorJobs vendorId={vendor.id} />
    </OfficeShell>
  );
}

function VendorSignIn() {
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setChecking(true);
    setProblem(null);
    try {
      const vendor = await backOffice().signInVendor(loginId, password);
      if (vendor) setSession('vendor', vendor.id);
      else setProblem('That login ID and password don’t match. Check them, or ask Aaraprint.');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Signing in didn’t work. Try again.');
    } finally {
      setChecking(false);
    }
  };
  return (
    <Card className="mx-auto flex w-full max-w-md flex-col gap-5" padding="lg">
      <h1 className="text-h2 font-bold text-fg">Vendor sign in</h1>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <Field label="Login ID" required>
          <Input name="loginId" autoComplete="username" autoCapitalize="none" value={loginId} onChange={(e) => setLoginId(e.target.value)} />
        </Field>
        <Field label="Password" required>
          <Input name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {problem && (
          <p role="alert" className="text-body-sm font-medium text-danger">
            {problem}
          </p>
        )}
        <Button type="submit" loading={checking} disabled={!loginId.trim() || !password}>
          Sign in
        </Button>
      </form>
    </Card>
  );
}

const FINISHED: readonly JobStatus[] = ['dispatched', 'declined'];

function VendorJobs({ vendorId }: { vendorId: string }) {
  const { data: jobs, error } = useOffice((office) => office.jobsFor(vendorId), [vendorId]);
  const [view, setView] = useState<'current' | 'finished'>('current');
  if (error) return <Callout tone="danger" title="Your orders couldn’t be loaded">{error}</Callout>;
  if (!jobs) return <Spinner />;
  const finished = jobs.filter((j) => FINISHED.includes(j.assignment.status));
  const current = jobs.filter((j) => !finished.includes(j));
  const shown = view === 'current' ? current : finished;
  return (
    <>
      <PageHeader title="Your orders" />
      <SegmentedControl
        label="Show"
        value={view}
        onValueChange={(value) => setView(value as typeof view)}
        options={[
          { value: 'current', label: `To do (${current.length})` },
          { value: 'finished', label: `Finished (${finished.length})` },
        ]}
      />
      {shown.length === 0 ? (
        <EmptyState icon={PackageOpen} title={view === 'current' ? 'No work waiting' : 'Nothing finished yet'} description={view === 'current' ? 'New orders appear here when Aaraprint assigns them to you.' : undefined} />
      ) : (
        <ul className="flex flex-col gap-4" data-testid="vendor-jobs">
          {shown.map((job) => (
            <li key={`${job.orderId}:${job.lineId}`}>
              <JobCard job={job} vendorId={vendorId} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const ACTIONS: Record<JobStatus, string> = { assigned: '', accepted: 'Accept', printing: 'Start printing', ready: 'Mark as ready', dispatched: 'Mark as dispatched', declined: 'Decline' };

function JobCard({ job, vendorId }: { job: VendorJob; vendorId: string }) {
  const { assignment } = job;
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const move = (status: JobStatus, note = '') =>
    void backOffice()
      .updateJob(vendorId, job.orderId, job.lineId, status, note)
      .then(() => setDeclining(false))
      .catch((error: unknown) => toast({ tone: 'danger', title: 'That didn’t work', description: error instanceof Error ? error.message : 'Try again.' }));
  return (
    <Card className="grid gap-6 lg:grid-cols-2" data-testid="vendor-job">
      <div className="flex gap-4 max-sm:flex-col">
        <DesignThumbnail src={job.thumbnail} name={job.productName} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <h2 className="text-h4 font-semibold text-fg">{job.productName}</h2>
            <p className="text-caption break-all text-fg-muted">
              Order {job.orderId}, SKU {job.sku}
            </p>
          </div>
          <OptionList options={job.options} quantity={job.quantity} />
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3 text-body-sm text-fg">
          <JobBadge status={assignment.status} />
          {assignment.neededBy ? <span className="font-semibold">Needed by {formatDay(assignment.neededBy)}</span> : <span className="text-fg-muted">Assigned {formatTime(assignment.assignedAt)}</span>}
        </div>
        {assignment.instructions && <p className="rounded-md bg-surface-sunken p-3 text-body-sm text-fg">{assignment.instructions}</p>}
        {assignment.status !== 'declined' && <FileList files={job.files} />}
        {declining ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              move('declined', reason);
            }}
          >
            <Field label="Why can’t you make it?" required>
              <Input name="reason" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" size="sm" variant="danger" disabled={!reason.trim()}>
                Decline order
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeclining(false)}>
                Back
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            {NEXT_STATUSES[assignment.status].map((status) => (
              <Button key={status} size="sm" variant={status === 'declined' ? 'ghost' : 'primary'} onClick={() => (status === 'declined' ? setDeclining(true) : move(status))}>
                {ACTIONS[status]}
              </Button>
            ))}
          </div>
        )}
        <JobHistory history={assignment.history} />
      </div>
    </Card>
  );
}

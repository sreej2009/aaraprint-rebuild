import { Outlet } from 'react-router';
import { Button, Card, Spinner } from '@/design-system';
import { useHydrated } from '@/lib/use-hydrated';
import { OfficeShell } from './office-shell';
import { setSession, useSession } from './session';

const LINKS = [
  { to: '/admin', label: 'Orders' },
  { to: '/admin/vendors', label: 'Vendors' },
  { to: '/admin/products', label: 'Products' },
];

/**
 * The admin pages' frame. There is no admin password yet: a check made only in the browser would
 * look like protection without being any, and nothing here reaches beyond the visitor's own browser.
 * Real admin accounts come with the server.
 */
export function AdminPage() {
  const hydrated = useHydrated();
  const session = useSession('admin');
  if (!hydrated) return <OfficeShell area="Admin">{<Spinner />}</OfficeShell>;
  if (!session) {
    return (
      <OfficeShell area="Admin">
        <Card className="mx-auto flex w-full max-w-md flex-col gap-4" padding="lg">
          <h1 className="text-h2 font-bold text-fg">Admin demo</h1>
          <p className="text-body-sm text-fg-muted">You see only the orders and vendors entered in this browser. Admin accounts with a password come with the server.</p>
          <Button onClick={() => setSession('admin', 'demo')}>Open admin</Button>
        </Card>
      </OfficeShell>
    );
  }
  return (
    <OfficeShell area="Admin" links={LINKS} onSignOut={() => setSession('admin', null)}>
      <Outlet />
    </OfficeShell>
  );
}

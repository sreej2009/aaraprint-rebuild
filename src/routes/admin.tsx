import { AdminPage } from '@/features/backoffice/admin-page';
import { seo } from '@/lib/seo';
import type { Route } from './+types/admin';

export const meta: Route.MetaFunction = () => seo({ title: 'Admin', noindex: true });

export default function AdminPageRoute() {
  return <AdminPage />;
}

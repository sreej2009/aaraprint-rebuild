import { AdminVendors } from '@/features/backoffice/admin-vendors';
import { seo } from '@/lib/seo';
import type { Route } from './+types/admin-vendors';

export const meta: Route.MetaFunction = () => seo({ title: 'Vendors', noindex: true });

export default function AdminVendorsRoute() {
  return <AdminVendors />;
}

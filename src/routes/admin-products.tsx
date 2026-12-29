import { AdminProducts } from '@/features/backoffice/admin-products';
import { seo } from '@/lib/seo';
import type { Route } from './+types/admin-products';

export const meta: Route.MetaFunction = () => seo({ title: 'Products', noindex: true });

export default function AdminProductsRoute() {
  return <AdminProducts />;
}

import { AdminOrders } from '@/features/backoffice/admin-orders';
import { seo } from '@/lib/seo';
import type { Route } from './+types/admin-orders';

export const meta: Route.MetaFunction = () => seo({ title: 'Orders', noindex: true });

export default function AdminOrdersRoute() {
  return <AdminOrders />;
}

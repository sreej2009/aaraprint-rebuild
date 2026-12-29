import { VendorPage } from '@/features/backoffice/vendor-page';
import { seo } from '@/lib/seo';
import type { Route } from './+types/vendor';

export const meta: Route.MetaFunction = () => seo({ title: 'Vendor', noindex: true });

export default function VendorPageRoute() {
  return <VendorPage />;
}

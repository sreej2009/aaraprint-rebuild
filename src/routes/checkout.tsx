import { CheckoutPage } from '@/features/backoffice/checkout-page';
import { seo } from '@/lib/seo';
import type { Route } from './+types/checkout';

export const meta: Route.MetaFunction = () => seo({ title: 'Checkout', noindex: true });

export default function CheckoutPageRoute() {
  return <CheckoutPage />;
}

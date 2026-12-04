import { CategoryDiscovery } from '@/features/home/category-discovery';
import { ClosingCta } from '@/features/home/closing-cta';
import { DesignExperience } from '@/features/home/design-experience';
import { FeaturedProducts } from '@/features/home/featured-products';
import { selectFeatured } from '@/features/home/featured';
import { Hero } from '@/features/home/hero';
import { Trust } from '@/features/home/trust';
import { UseCases } from '@/features/home/use-cases';
import { getProductSummaries } from '@/lib/catalogue/catalogue.server';
import { seo } from '@/lib/seo';
import type { Route } from './+types/home';

export const meta: Route.MetaFunction = () => seo({ path: '/' });

/** The storefront layout shows the homepage's own header and footer (see storefront-layout.tsx). */
export const handle = { chrome: 'home' };

/** Featured products that can be ordered now, with pictures the homepage may use, chosen at build time. */
export async function loader() {
  return { featured: selectFeatured(await getProductSummaries()) };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <div className="flex flex-col bg-home-canvas text-home-ink">
      <Hero />
      <CategoryDiscovery />
      <FeaturedProducts products={loaderData.featured} />
      <DesignExperience />
      <UseCases />
      <Trust />
      <ClosingCta />
    </div>
  );
}

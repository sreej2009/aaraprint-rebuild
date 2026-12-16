import frauncesItalicUrl from '@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2?url';
import frauncesLatinUrl from '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url';
import { CategoryDiscovery } from '@/features/home/category-discovery';
import { ClosingCta } from '@/features/home/closing-cta';
import { Customise } from '@/features/home/customise';
import { FeaturedProducts } from '@/features/home/featured-products';
import { selectFeatured } from '@/features/home/featured';
import { Hero } from '@/features/home/hero';
import { HowItWorks } from '@/features/home/how-it-works';
import { Showcase3D } from '@/features/home/showcase/showcase-3d';
import { selectShowcase } from '@/features/home/showcase/showcase-items';
import { UseCases } from '@/features/home/use-cases';
import { WhyAaraprint } from '@/features/home/why-aaraprint';
import { getProductSummaries } from '@/lib/catalogue/catalogue.server';
import { seo } from '@/lib/seo';
import type { Route } from './+types/home';

/** The headline font, upright and italic (React preloads the hero picture itself: it has fetchPriority="high"). */
export const links: Route.LinksFunction = () => [
  { rel: 'preload', href: frauncesLatinUrl, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
  { rel: 'preload', href: frauncesItalicUrl, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
];

export const meta: Route.MetaFunction = () => seo({ path: '/' });

/** The storefront layout shows the homepage's own header and footer (see storefront-layout.tsx). */
export const handle = { chrome: 'home' };

/** Featured products that can be ordered now and the 3D showcase's products, chosen at build time from the catalogue. */
export async function loader() {
  const summaries = await getProductSummaries();
  return { featured: selectFeatured(summaries), showcase: selectShowcase(summaries) };
}

/** Sections in the order of the Dec 2026 redesign brief (B–J; A and K are the home header and footer). */
export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <div className="flex flex-col bg-home-canvas text-home-ink">
      <Hero />
      <CategoryDiscovery />
      <FeaturedProducts products={loaderData.featured} />
      <WhyAaraprint />
      <Customise />
      <Showcase3D products={loaderData.showcase} />
      <HowItWorks />
      <UseCases />
      <ClosingCta />
    </div>
  );
}

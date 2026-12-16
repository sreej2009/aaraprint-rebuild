import { ArrowRight, ChevronDown } from 'lucide-react';
import { Link } from 'react-router';
import { companyLinks, helpLinks, legalLinks, type SiteLink } from '@/components/shell/links';
import { BrandLogo } from '@/design-system';
import { DISCOVERY } from './content';

/** Evaluated once when the module loads (at build time for pre-rendered pages). */
const YEAR = new Date().getFullYear();

const shopLinks: SiteLink[] = [...DISCOVERY.map((tile) => ({ label: tile.title, href: tile.href })), { label: 'All products', href: '/categories/view-all' }];

function LinkList({ links }: { links: SiteLink[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {links.map((link) => (
        <li key={`${link.href}-${link.label}`}>
          <Link to={link.href} className="inline-flex min-h-10 items-center text-body-sm text-home-ink transition-colors hover:text-home-accent hover:underline md:min-h-8">
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A column of links on wide screens; on phones, a row that opens on tap, so the footer stays short. */
function LinkColumn({ title, links }: { title: string; links: SiteLink[] }) {
  return (
    <nav aria-label={title}>
      <details className="group border-b border-home-line md:hidden">
        <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between text-caption font-semibold tracking-[0.08em] text-home-ink uppercase [&::-webkit-details-marker]:hidden">
          {title}
          <ChevronDown aria-hidden="true" className="size-4.5 text-home-ink-muted transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <div className="pb-4">
          <LinkList links={links} />
        </div>
      </details>
      <div className="hidden flex-col gap-4 md:flex">
        <h2 className="font-sans text-caption font-semibold tracking-[0.08em] text-home-ink-muted uppercase">{title}</h2>
        <LinkList links={links} />
      </div>
    </nav>
  );
}

/** Homepage footer. Socials are left out: the business has no social accounts on record. */
export function HomeFooter() {
  return (
    <footer className="mt-auto border-t border-home-line bg-home-canvas">
      <div className="container-page">
        <div className="grid gap-8 py-12 md:gap-12 md:py-20 lg:grid-cols-[1.5fr_3fr] lg:gap-16">
          <div className="flex max-w-sm flex-col items-start gap-5">
            <BrandLogo className="h-11 w-fit" />
            <p className="text-body text-home-ink-muted">
              Custom print and merchandise for businesses and celebrations, designed online, printed carefully and delivered across India.
            </p>
            <Link to="/contact" className="inline-flex items-center gap-1.5 text-body font-semibold text-home-ink hover:underline">
              Get in touch <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          </div>
          <div className="flex flex-col border-t border-home-line md:grid md:grid-cols-4 md:gap-x-6 md:gap-y-10 md:border-t-0">
            <LinkColumn title="Shop" links={shopLinks} />
            <LinkColumn title="Help" links={helpLinks} />
            <LinkColumn title="Company" links={companyLinks} />
            <LinkColumn title="Legal" links={legalLinks} />
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-home-line py-6 text-caption text-home-ink-muted md:flex-row md:items-center md:justify-between">
          <p>© {YEAR} Aaraprint. All prices in Indian rupees.</p>
          <p>Free shipping over ₹1,999 · Free reprint if it’s wrong</p>
        </div>
      </div>
      {/* The name, as wide as the page and cut by its foot. SVG text, stretched to the exact width; decorative. */}
      <div aria-hidden="true" className="container-page overflow-hidden select-none">
        <svg viewBox="0 0 1000 128" className="-mb-[2.5%] block w-full">
          <text x="0" y="128" textLength="1000" lengthAdjust="spacingAndGlyphs" className="headline fill-home-mist text-[150px] font-[900]">
            AARAPRINT
          </text>
        </svg>
      </div>
    </footer>
  );
}

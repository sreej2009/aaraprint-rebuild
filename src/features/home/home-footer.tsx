import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { companyLinks, helpLinks, legalLinks, type SiteLink } from '@/components/shell/links';
import { BrandLogo } from '@/design-system';
import { DISCOVERY } from './content';

/** Evaluated once when the module loads (at build time for pre-rendered pages). */
const YEAR = new Date().getFullYear();

const shopLinks: SiteLink[] = [...DISCOVERY.map((tile) => ({ label: tile.title, href: tile.href })), { label: 'All products', href: '/categories/view-all' }];

function LinkColumn({ title, links }: { title: string; links: SiteLink[] }) {
  return (
    <nav aria-label={title} className="flex flex-col gap-4">
      <h2 className="font-sans text-caption font-semibold tracking-[0.08em] text-home-ink-muted uppercase">{title}</h2>
      <ul className="flex flex-col gap-1">
        {links.map((link) => (
          <li key={`${link.href}-${link.label}`}>
            <Link to={link.href} className="inline-flex min-h-8 items-center text-body-sm text-home-ink transition-colors hover:text-home-accent hover:underline">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Homepage footer. Socials are left out: the business has no social accounts on record. */
export function HomeFooter() {
  return (
    <footer className="mt-auto border-t border-home-line bg-home-canvas">
      <div className="container-page">
        <div className="grid gap-12 py-14 md:py-20 lg:grid-cols-[1.5fr_3fr] lg:gap-16">
          <div className="flex max-w-sm flex-col items-start gap-5">
            <BrandLogo className="h-11 w-fit" />
            <p className="text-body text-home-ink-muted">
              Custom print and merchandise for businesses and celebrations, designed online, printed carefully and delivered across India.
            </p>
            <Link to="/contact" className="inline-flex items-center gap-1.5 text-body font-semibold text-home-ink hover:underline">
              Get in touch <ArrowRight aria-hidden="true" className="size-4.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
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

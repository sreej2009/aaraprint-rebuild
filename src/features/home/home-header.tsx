import { ArrowRight, ChevronDown, RefreshCcw, Search, ShieldCheck, ShoppingBag, Truck, UserRound } from 'lucide-react';
import { NavigationMenu, Tabs } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { HeaderSearch } from '@/components/shell';
import { helpLinks } from '@/components/shell/links';
import { MobileNav } from '@/components/shell/mobile-nav';
import { BrandLogo } from '@/design-system';
import { useCartLines } from '@/features/cart/cart';
import { catalogueApi } from '@/lib/api/catalogue';
import { categories, categoryHref } from '@/lib/catalogue/navigation';
import type { NavGroup } from '@/lib/catalogue/types';
import { cn } from '@/lib/cn';
import { formatINR, pluralize } from '@/lib/format';
import { DISCOVERY } from './content';
import { HomePicture } from './home-image';
import { IMAGES, type HomeImage } from './imagery';

const totalProducts = categories.reduce((sum, c) => sum + c.productCount, 0);

/** The picture shown beside each category in the Products menu. */
const CATEGORY_PICTURES: Record<string, HomeImage> = {
  'visiting-cards': IMAGES.cardsFoil,
  'stationery-letterheads-notebooks': IMAGES.envelopes,
  'stamps-and-ink': IMAGES.stampPackaging,
  'signs-posters-marketing-materials': IMAGES.brochure,
  'labels-stickers-packaging': IMAGES.stickers,
  'clothing-caps-bags': IMAGES.apparel,
  'mugs-albums-gifts': IMAGES.acrylicFrame,
  pens: IMAGES.penMetal,
  drinkware: IMAGES.tumbler,
  'custom-polo-t-shirts': IMAGES.apparel,
  'umbrellas-rainwear': IMAGES.umbrellaGolf,
};

const navTriggerClasses = cn(
  'group relative inline-flex h-11 items-center gap-1 px-3 text-[0.9375rem] font-medium text-home-ink transition-colors duration-200 hover:text-home-accent data-[state=open]:text-home-accent',
  // An orange rule grows under the item on hover and while its menu is open.
  "after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:origin-center after:scale-x-0 after:rounded-full after:bg-home-orange after:transition-transform after:duration-300 after:ease-standard after:content-[''] hover:after:scale-x-100 data-[state=open]:after:scale-x-100",
);

const iconActionClasses =
  'relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-home-line text-home-ink transition-colors duration-200 hover:border-home-accent hover:text-home-accent';

/** Curated product groups per category, fetched once when the Products menu first opens. */
let navGroupsRequest: Promise<Map<string, NavGroup[]>> | null = null;
function loadNavGroups() {
  navGroupsRequest ??= catalogueApi
    .listCategories()
    .then((list) => new Map(list.map((c) => [c.slug, c.navGroups])))
    .catch(() => {
      navGroupsRequest = null;
      return new Map<string, NavGroup[]>();
    });
  return navGroupsRequest;
}

function Chevron() {
  return <ChevronDown aria-hidden="true" className="size-4 text-home-ink-muted transition-transform duration-200 group-data-[state=open]:rotate-180" />;
}

/** Homepage header: a navy promise strip, then the sticky bar with logo, menus, search, account and cart. */
export function HomeHeader() {
  // The cart in this browser; empty while pre-rendering.
  const cartCount = useCartLines().length;
  const scrolled = useScrolled();
  const cartLabel = `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`;

  return (
    <>
      <aside aria-label="Ordering promises" className="bg-home-accent text-caption text-home-canvas">
        <div className="container-page flex h-9 items-center justify-center gap-6 md:justify-between">
          <p className="flex items-center gap-5 whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
              <Truck aria-hidden="true" className="size-3.5 text-home-orange" />
              Free shipping over ₹1,999
            </span>
            <span className="inline-flex items-center gap-1.5">
              <RefreshCcw aria-hidden="true" className="size-3.5 text-home-orange" />
              Free reprint if it’s wrong
            </span>
            <span className="hidden items-center gap-1.5 lg:inline-flex">
              <ShieldCheck aria-hidden="true" className="size-3.5 text-home-orange" />
              Every file checked before print
            </span>
          </p>
          <nav aria-label="Support" className="hidden items-center gap-5 md:flex">
            {[
              { label: 'Track an order', href: '/track-order' },
              { label: 'Help', href: '/faq' },
              { label: 'Bulk orders', href: '/contact' },
            ].map((link) => (
              <Link key={link.href} to={link.href} className="inline-flex h-9 items-center text-home-on-accent-muted transition-colors hover:text-home-canvas hover:underline">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </aside>

      <header
        className={cn(
          'sticky top-0 z-40 border-b bg-home-canvas transition-[border-color,box-shadow] duration-300',
          scrolled ? 'border-transparent shadow-[0_10px_30px_-18px_rgb(18_28_96/0.35)]' : 'border-home-line',
        )}
      >
        <div className="container-page flex h-(--header-height) items-center gap-2 md:gap-4">
          <MobileNav />
          <Link to="/" className="mr-1 shrink-0 rounded-sm lg:mr-3">
            <BrandLogo title="Aaraprint home" className="h-9 md:h-10" />
          </Link>
          <HomeNav />
          <HeaderSearch
            shortcut
            className={cn(
              'mx-auto hidden max-w-[18rem] md:block xl:max-w-md',
              '[&_input]:border-home-line [&_input]:bg-surface [&_input]:hover:border-home-accent/50 [&_input]:focus-visible:border-home-accent',
            )}
          />
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <Link to="/search" aria-label="Search products" className={cn(iconActionClasses, 'md:hidden')}>
              <Search aria-hidden="true" className="size-5" />
            </Link>
            <Link to="/login" aria-label="Sign in" className={iconActionClasses}>
              <UserRound aria-hidden="true" className="size-5" />
            </Link>
            <Link
              to="/cart"
              aria-label={cartLabel}
              className="relative inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-full bg-home-accent text-fg-on-accent transition-colors duration-200 hover:bg-home-accent-hover md:w-auto md:px-4"
            >
              <ShoppingBag aria-hidden="true" className="size-5" />
              <span aria-hidden="true" className="hidden text-body-sm font-semibold md:inline">
                Cart
              </span>
              {cartCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-home-orange-strong px-1 text-[0.6875rem] leading-5 font-semibold text-fg-on-accent ring-2 ring-home-canvas md:static md:ring-0"
                >
                  {cartCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>
    </>
  );
}

/** True once the page has scrolled under the sticky header. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return scrolled;
}

function HomeNav() {
  const [active, setActive] = useState(categories[0]?.slug ?? '');
  const [navGroups, setNavGroups] = useState<Map<string, NavGroup[]> | null>(null);
  const warmNavGroups = () => {
    if (!navGroups) loadNavGroups().then(setNavGroups, () => {});
  };

  return (
    <NavigationMenu.Root aria-label="Main" className="hidden lg:block" onValueChange={(value) => value === 'products' && warmNavGroups()}>
      <NavigationMenu.List className="flex items-center">
        <NavigationMenu.Item value="products">
          <NavigationMenu.Trigger className={navTriggerClasses} onPointerEnter={warmNavGroups}>
            Products <Chevron />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className="data-[motion^=from-]:animate-fade-in data-[motion^=to-]:animate-fade-out">
            <Tabs.Root value={active} onValueChange={setActive} orientation="vertical" className="container-page grid grid-cols-[16rem_1fr] gap-10 py-8">
              <Tabs.List aria-label="Categories" className="flex flex-col gap-0.5 border-r border-home-line pr-5">
                {categories.map((category) => (
                  <Tabs.Trigger
                    key={category.slug}
                    value={category.slug}
                    onPointerEnter={() => setActive(category.slug)}
                    className="flex items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-body-sm font-medium text-home-ink transition-colors hover:bg-home-sand data-[state=active]:bg-home-navy-soft data-[state=active]:text-home-accent"
                  >
                    <span className="truncate">{category.name}</span>
                    <span className="text-caption text-home-ink-muted tabular-nums">{category.productCount}</span>
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
              {categories.map((category) => {
                const groups = navGroups?.get(category.slug) ?? [];
                const picture = CATEGORY_PICTURES[category.slug];
                return (
                  <Tabs.Content key={category.slug} value={category.slug} className="grid min-w-0 content-start gap-10 outline-none xl:grid-cols-[1fr_15rem]">
                    <div className="flex min-w-0 flex-col gap-7">
                      <div className="flex flex-wrap items-baseline justify-between gap-3">
                        <p className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-home-ink">{category.name}</p>
                        <NavigationMenu.Link asChild>
                          <Link to={categoryHref(category.slug)} className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-home-accent hover:underline">
                            View all {pluralize(category.productCount, 'product')}
                            {category.fromPriceCents !== null && <span className="font-normal text-home-ink-muted">· from {formatINR(category.fromPriceCents)}</span>}
                            <ArrowRight aria-hidden="true" className="size-4" />
                          </Link>
                        </NavigationMenu.Link>
                      </div>
                      {category.types.length > 1 && (
                        <ul aria-label={`${category.name} by type`} className="flex flex-wrap gap-2">
                          {category.types.map((type) => (
                            <li key={type.slug}>
                              <NavigationMenu.Link asChild>
                                <Link
                                  to={`${categoryHref(category.slug)}?type=${type.slug}`}
                                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-home-line px-3.5 text-body-sm text-home-ink transition-colors hover:border-home-accent hover:text-home-accent"
                                >
                                  {type.name} <span className="text-caption text-home-ink-muted tabular-nums">{type.productCount}</span>
                                </Link>
                              </NavigationMenu.Link>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className={cn('grid grid-cols-3 gap-6', !navGroups && 'animate-pulse')}>
                        {groups.slice(0, 3).map((group) => (
                          <div key={group.id} className="flex flex-col gap-2.5">
                            <p className="text-caption font-semibold tracking-[0.08em] text-home-ink-muted uppercase">{group.name}</p>
                            <ul className="flex flex-col gap-2">
                              {group.items.slice(0, 6).map((item) => (
                                <li key={item.href}>
                                  <NavigationMenu.Link asChild>
                                    <Link to={item.href} className="inline-flex items-center gap-1.5 text-body-sm text-home-ink hover:text-home-accent hover:underline">
                                      {item.name}
                                      {item.isNew && <span className="rounded-full bg-home-navy-soft px-1.5 text-[0.6875rem] font-semibold text-home-accent">New</span>}
                                    </Link>
                                  </NavigationMenu.Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                    {picture && (
                      <NavigationMenu.Link asChild>
                        <Link to={categoryHref(category.slug)} tabIndex={-1} aria-hidden="true" className="group hidden flex-col gap-3 xl:flex">
                          <HomePicture image={picture} tone="sand" zoom className="aspect-[4/5] rounded-md" imgClassName={picture.cutout ? 'p-6' : undefined} />
                          <span className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-home-ink">
                            Shop {category.name} <ArrowRight aria-hidden="true" className="size-4" />
                          </span>
                        </Link>
                      </NavigationMenu.Link>
                    )}
                  </Tabs.Content>
                );
              })}
            </Tabs.Root>
            <div className="border-t border-home-line">
              <div className="container-page flex items-center justify-between gap-4 py-3.5">
                <NavigationMenu.Link asChild>
                  <Link to="/categories/view-all" className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-home-ink hover:underline">
                    Browse all {totalProducts} products <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </NavigationMenu.Link>
                <NavigationMenu.Link asChild>
                  <Link to="/contact" className="text-body-sm text-home-ink-muted hover:text-home-ink hover:underline">
                    Ordering 500+ units? Get volume pricing
                  </Link>
                </NavigationMenu.Link>
              </div>
            </div>
          </NavigationMenu.Content>
        </NavigationMenu.Item>

        <NavigationMenu.Item value="categories">
          <NavigationMenu.Trigger className={navTriggerClasses}>
            Categories <Chevron />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className="data-[motion^=from-]:animate-fade-in data-[motion^=to-]:animate-fade-out">
            <div className="container-page grid grid-cols-[1fr_14rem] gap-10 py-8">
              <ul className="grid grid-cols-3 content-start gap-x-6 gap-y-6">
                {DISCOVERY.map((tile) => (
                  <li key={tile.title}>
                    <NavigationMenu.Link asChild>
                      <Link to={tile.href} className="group flex items-center gap-4 rounded-md">
                        <HomePicture image={tile.image} tone={tile.tone} decorative zoom className="size-18 shrink-0 rounded-sm" imgClassName={tile.image.cutout ? 'p-1.5' : undefined} />
                        <span className="flex flex-col gap-0.5">
                          <span className="text-body-sm font-semibold text-home-ink group-hover:underline">{tile.title}</span>
                          <span className="line-clamp-2 text-caption text-home-ink-muted">{tile.text}</span>
                        </span>
                      </Link>
                    </NavigationMenu.Link>
                  </li>
                ))}
              </ul>
              <nav aria-label="All categories" className="flex flex-col gap-2.5 border-l border-home-line pl-8">
                <p className="text-caption font-semibold tracking-[0.08em] text-home-ink-muted uppercase">All {categories.length} ranges</p>
                <ul className="flex flex-col gap-1.5">
                  {categories.map((category) => (
                    <li key={category.slug}>
                      <NavigationMenu.Link asChild>
                        <Link to={categoryHref(category.slug)} className="text-body-sm text-home-ink hover:text-home-accent hover:underline">
                          {category.name}
                        </Link>
                      </NavigationMenu.Link>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          </NavigationMenu.Content>
        </NavigationMenu.Item>

        <NavigationMenu.Item>
          <NavigationMenu.Link asChild>
            <a href="#inspiration" className={navTriggerClasses}>
              Inspiration
            </a>
          </NavigationMenu.Link>
        </NavigationMenu.Item>

        <NavigationMenu.Item value="help">
          <NavigationMenu.Trigger className={navTriggerClasses}>
            Help <Chevron />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className="data-[motion^=from-]:animate-fade-in data-[motion^=to-]:animate-fade-out">
            <div className="container-page grid grid-cols-[1fr_1fr_1.2fr] gap-10 py-8">
              <div className="flex flex-col gap-3">
                <p className="text-caption font-semibold tracking-[0.08em] text-home-ink-muted uppercase">Help</p>
                <ul className="flex flex-col gap-2">
                  {helpLinks.map((link) => (
                    <li key={link.href}>
                      <NavigationMenu.Link asChild>
                        <Link to={link.href} className="text-body text-home-ink hover:text-home-accent hover:underline">
                          {link.label}
                        </Link>
                      </NavigationMenu.Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col gap-3">
                <p className="text-caption font-semibold tracking-[0.08em] text-home-ink-muted uppercase">Before you order</p>
                <ul className="flex flex-col gap-2 text-body text-home-ink-muted">
                  <li>Free shipping over ₹1,999</li>
                  <li>Free reprint if it’s wrong</li>
                  <li>Every file checked before print</li>
                </ul>
              </div>
              <div className="flex flex-col items-start gap-3 rounded-md bg-home-sand p-6">
                <p className="text-lead font-semibold text-home-ink">Planning a bulk or business order?</p>
                <p className="text-body-sm text-home-ink-muted">Tell us what you need and how many, and we’ll get back to you.</p>
                <NavigationMenu.Link asChild>
                  <Link to="/contact" className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-home-accent hover:underline">
                    Contact us <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </NavigationMenu.Link>
              </div>
            </div>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>

      {/* Full-width panel anchored to the sticky <header> (nearest positioned ancestor). */}
      <div className="absolute inset-x-0 top-full">
        <NavigationMenu.Viewport className="h-(--radix-navigation-menu-viewport-height) w-full overflow-hidden border-b border-home-line bg-home-canvas transition-[height] duration-200 ease-standard data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
      </div>
    </NavigationMenu.Root>
  );
}

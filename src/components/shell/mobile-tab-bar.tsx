import { House, LayoutGrid, Search, ShoppingBag, UserRound, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useCartLines } from '@/features/cart/cart';
import { cn } from '@/lib/cn';

interface Tab {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Whether the current page belongs to this tab. */
  matches: (pathname: string) => boolean;
}

const TABS: readonly Tab[] = [
  { label: 'Home', to: '/', icon: House, matches: (p) => p === '/' },
  { label: 'Categories', to: '/categories/view-all', icon: LayoutGrid, matches: (p) => p.startsWith('/categories') || p.startsWith('/products') },
  { label: 'Search', to: '/search', icon: Search, matches: (p) => p.startsWith('/search') },
  { label: 'Cart', to: '/cart', icon: ShoppingBag, matches: (p) => p.startsWith('/cart') || p.startsWith('/checkout') },
  { label: 'Account', to: '/login', icon: UserRound, matches: (p) => /^\/(account|login|signup|forgot-password)/.test(p) },
];

/**
 * The phone's bottom menu, as in an app: Home, Categories, Search, Cart and Account, always within
 * thumb reach. Shown below the md breakpoint; its height is `--tab-bar-height` (theme.css), which
 * other fixed bars (the product page's buy bar, toasts) sit above.
 */
export function MobileTabBar() {
  const { pathname } = useLocation();
  const cartCount = useCartLines().length;

  return (
    <nav
      aria-label="Quick menu"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-home-line bg-home-canvas/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-20px_rgb(18_28_96/0.35)] backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid h-15 max-w-lg grid-cols-5">
        {TABS.map((tab) => {
          const active = tab.matches(pathname);
          const Icon = tab.icon;
          const cart = tab.label === 'Cart';
          return (
            <li key={tab.label}>
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                aria-label={cart ? `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : undefined}
                className={cn(
                  'flex h-full flex-col items-center justify-center gap-1 text-[0.6875rem] leading-none transition-colors duration-200',
                  active ? 'font-semibold text-home-accent' : 'font-medium text-home-ink-muted hover:text-home-accent',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'relative grid h-7 w-12 place-items-center rounded-full transition-colors duration-200 ease-standard',
                    active ? 'bg-home-accent text-home-canvas' : 'text-current',
                  )}
                >
                  <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                  {cart && cartCount > 0 && (
                    <span className="absolute -top-1 right-1 grid min-w-4.5 place-items-center rounded-full bg-home-orange-strong px-1 text-[0.625rem] leading-4.5 font-semibold text-home-canvas ring-2 ring-home-canvas">
                      {cartCount}
                    </span>
                  )}
                </span>
                <span aria-hidden={cart ? true : undefined}>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

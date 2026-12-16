import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useMatches } from 'react-router';
import { MobileTabBar, SiteFooter, SiteHeader, SkipLink, UtilityBar } from '@/components/shell';
import { HomeFooter } from '@/features/home/home-footer';
import { HomeHeader } from '@/features/home/home-header';

/** A route opts into the homepage's own header and footer with `export const handle = { chrome: 'home' }`. */
function useHomeChrome() {
  return useMatches().some((match) => (match.handle as { chrome?: string } | undefined)?.chrome === 'home');
}

/** Header, footer and main landmark shared by every storefront page. */
export default function StorefrontLayout() {
  const mainRef = useRef<HTMLElement>(null);
  const { pathname, hash } = useLocation();
  const firstRender = useRef(true);
  const home = useHomeChrome();

  // After client-side navigation, move focus to the new page so screen readers announce it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!hash) mainRef.current?.focus({ preventScroll: true });
  }, [pathname, hash]);

  return (
    <>
      <SkipLink />
      {home ? (
        <HomeHeader />
      ) : (
        <>
          <UtilityBar />
          <SiteHeader />
        </>
      )}
      <main id="main-content" ref={mainRef} tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <Outlet />
      </main>
      {home ? <HomeFooter /> : <SiteFooter />}
      {/* Room at the foot of the page for the phone's bottom menu, so it never covers the footer. */}
      <div aria-hidden="true" className={home ? 'h-(--tab-bar-height) bg-home-canvas md:hidden' : 'h-(--tab-bar-height) md:hidden'} />
      <MobileTabBar />
    </>
  );
}

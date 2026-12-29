import { ChevronDown } from 'lucide-react';
import { NavigationMenu } from 'radix-ui';
import { Fragment, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { categories, categoryHref } from '@/lib/catalogue/navigation';
import { cn } from '@/lib/cn';
import type { HoverMenu } from './use-hover-menu';

type Category = (typeof categories)[number];

/** A header link with a menu: the word goes to its page, hovering or the arrow opens the menu. */
export function MenuLink({ menu, item, to, label, className, chevronClassName }: { menu: HoverMenu; item: string; to: string; label: string; className: string; chevronClassName: string }) {
  return (
    <div {...menu.area(item)} data-state={menu.root.value === item ? 'open' : 'closed'} className={cn('group', className)}>
      <NavigationMenu.Link asChild>
        <Link to={to} onClick={menu.follow} className="inline-flex h-full items-center rounded-full">
          {label}
        </Link>
      </NavigationMenu.Link>
      <NavigationMenu.Trigger {...menu.trigger} aria-label={`${label} menu`} className="-mr-2 inline-flex h-full w-7 items-center justify-center rounded-full">
        <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform duration-200 group-data-[state=open]:rotate-180', chevronClassName)} />
      </NavigationMenu.Trigger>
    </div>
  );
}

/**
 * The categories down the left of the Products menu, each a link to its page. Hovering or focusing
 * one shows its panel beside the list; the panel follows its link in the page, so Tab goes from a
 * category into its own panel and then to the next category.
 */
export function CategoryMenu({ menu, className, linkClassName, activeClassName, link, panel }: { menu: HoverMenu; className: string; linkClassName: string; activeClassName: string; link: (category: Category) => ReactNode; panel: (category: Category) => ReactNode }) {
  const [active, setActive] = useState(categories[0]?.slug ?? '');
  return (
    <div className={cn('container-page grid', className)} style={{ gridTemplateRows: `repeat(${categories.length}, auto) 1fr` }} data-testid="category-menu">
      {categories.map((category, index) => (
        <Fragment key={category.slug}>
          <NavigationMenu.Link asChild>
            <Link
              to={categoryHref(category.slug)}
              onPointerEnter={(event) => event.pointerType === 'mouse' && setActive(category.slug)}
              onFocus={() => setActive(category.slug)}
              onClick={menu.follow}
              style={{ gridRow: index + 1 }}
              className={cn('col-start-1', linkClassName, category.slug === active && activeClassName)}
            >
              {link(category)}
            </Link>
          </NavigationMenu.Link>
          {category.slug === active && (
            <section aria-label={category.name} className="col-start-2 row-span-full min-w-0 border-l border-border pl-8">
              {panel(category)}
            </section>
          )}
        </Fragment>
      ))}
    </div>
  );
}

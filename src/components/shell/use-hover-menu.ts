import { useEffect, useRef, useState, type PointerEvent } from 'react';

/**
 * Opens the header menus on hover, over a link and its arrow button together. Radix opens and closes
 * only from its own trigger, so its hover handling is switched off (`preventDefault`) and replaced
 * here; it still does clicks, the keyboard and Escape. Touch never hovers: a tap follows the link,
 * and the arrow opens the menu.
 */

const OPEN_DELAY_MS = 150;
const CLOSE_DELAY_MS = 220;
/** After a menu link is followed, the page arrives under a resting pointer: don't open over it. */
const QUIET_AFTER_CLICK_MS = 900;
let followedAt = Number.NEGATIVE_INFINITY;

export function useHoverMenu(onOpen?: (item: string) => void) {
  const [value, setValue] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: string) => {
    clearTimeout(timer.current);
    if (next) onOpen?.(next);
    setValue(next);
  };
  const soon = (next: string, delay: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => change(next), delay);
  };
  const ownHover = (event: PointerEvent) => event.preventDefault();
  const leave = (event: PointerEvent) => {
    event.preventDefault();
    if (event.pointerType === 'mouse') soon('', CLOSE_DELAY_MS);
  };
  const stay = (event: PointerEvent) => {
    event.preventDefault();
    if (event.pointerType === 'mouse') clearTimeout(timer.current);
  };

  return {
    root: { value, onValueChange: change },
    /** The link and arrow of one menu. */
    area: (item: string) => ({
      onPointerEnter: (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' || performance.now() - followedAt < QUIET_AFTER_CLICK_MS) return;
        soon(item, value ? 0 : OPEN_DELAY_MS);
      },
      onPointerLeave: leave,
    }),
    trigger: { onPointerEnter: ownHover, onPointerMove: ownHover, onPointerLeave: ownHover },
    /** The open panel and the viewport around it. */
    panel: { onPointerEnter: stay, onPointerLeave: leave },
    /** A link was followed: close, and stay closed while the page changes. */
    follow: () => {
      followedAt = performance.now();
      change('');
    },
  };
}

export type HoverMenu = ReturnType<typeof useHoverMenu>;

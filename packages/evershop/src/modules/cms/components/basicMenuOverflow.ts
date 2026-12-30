import React from 'react';

/** Slack so a link that widens on hover or rounding does not spill over. */
export const OVERFLOW_SLACK_PX = 8;

/**
 * How many leading menu items fit in `available`. When they do not all fit,
 * room is kept for the More trigger that holds the rest.
 */
export function countFittingItems(
  widths: number[],
  gap: number,
  available: number,
  moreWidth: number
): number {
  if (widths.length < 2 || !(available > 0)) {
    return widths.length;
  }
  const total =
    widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
  if (total <= available) {
    return widths.length;
  }
  let used = moreWidth + OVERFLOW_SLACK_PX;
  let count = 0;
  while (count < widths.length - 1 && used + widths[count] + gap <= available) {
    used += widths[count] + gap;
    count += 1;
  }
  return count;
}

export const OVERFLOW_ITEM_ATTR = 'data-menu-item';
export const OVERFLOW_SIZER_ATTR = 'data-menu-more-sizer';

/**
 * True when the menu's width comes from its container. A container that
 * shrinks to its content would never give collapsed items their room back.
 */
function hasFixedRoom(nav: HTMLElement): boolean {
  const root = nav.closest('.evershop-basic-menu');
  if (!root || !root.closest('.header')) {
    return false;
  }
  for (let el = root.parentElement; el; el = el.parentElement) {
    if (el.classList.contains('header')) {
      return true;
    }
    const parent = el.parentElement;
    if (!parent) {
      return false;
    }
    const outer = getComputedStyle(parent);
    const inRow =
      outer.display.includes('flex') &&
      !outer.flexDirection.startsWith('column');
    if (inRow && !(parseFloat(getComputedStyle(el).flexGrow) > 0)) {
      return false;
    }
  }
  return false;
}

/**
 * Number of leading desktop menu items to keep in the row. Items past it
 * stay in the DOM, out of view, so their widths can still be measured.
 */
export function useMenuOverflow(
  navRef: React.RefObject<HTMLElement | null>,
  signature: string
): { visible: number; measured: boolean } {
  const [state, setState] = React.useState({
    visible: Infinity,
    measured: false
  });

  React.useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) {
      return undefined;
    }
    const list = nav.querySelector<HTMLElement>('.evershop-basic-menu__items');
    if (!list) {
      return undefined;
    }
    const update = (visible: number) =>
      setState((prev) =>
        prev.measured && prev.visible === visible
          ? prev
          : { visible, measured: true }
      );
    if (!hasFixedRoom(nav)) {
      update(Infinity);
      return undefined;
    }
    const items = Array.from(
      list.querySelectorAll<HTMLElement>(`[${OVERFLOW_ITEM_ATTR}]`)
    );
    const sizer = list.querySelector<HTMLElement>(`[${OVERFLOW_SIZER_ATTR}]`);
    const resting = new Map<HTMLElement, number>();
    // A trigger turns bold on hover. Keep its resting width so hovering
    // cannot push an item into More.
    const widthOf = (item: HTMLElement) => {
      const known = resting.get(item);
      if (known && item.matches(':hover')) {
        return known;
      }
      const { width } = item.getBoundingClientRect();
      resting.set(item, width);
      return width;
    };
    const measure = () => {
      const available = nav.getBoundingClientRect().width;
      // Hidden below the desktop breakpoint; the hamburger is in charge.
      if (available <= 0) {
        return;
      }
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const count = countFittingItems(
        items.map(widthOf),
        gap,
        available,
        sizer?.getBoundingClientRect().width ?? 0
      );
      update(count === items.length ? Infinity : count);
    };
    measure();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(nav);
      items.forEach((item) => observer?.observe(item));
      if (sizer) {
        observer.observe(sizer);
      }
    }
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [navRef, signature]);

  return state;
}

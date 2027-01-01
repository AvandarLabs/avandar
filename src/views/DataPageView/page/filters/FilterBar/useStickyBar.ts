import { useEffect, useState } from "react";

/**
 * Follows a bar that sticks to the top of a page. It tells whether the bar is
 * stuck, from a mark just before it, and keeps the bar's height on the element
 * around both, so that the page can scroll its blocks clear of the bar. A bar
 * that does not stick has no height to clear.
 */
export function useStickyBar({ isEnabled }: Readonly<{ isEnabled: boolean }>): {
  markRef: (element: HTMLElement | null) => void;
  barRef: (element: HTMLElement | null) => void;
  isStuck: boolean;
} {
  const [mark, setMark] = useState<HTMLElement | null>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [isStuck, setIsStuck] = useState(false);

  useEffect(
    function observeStickyMarker() {
      if (!mark) {
        return undefined;
      }
      const observer = new IntersectionObserver(([entry]) => {
        setIsStuck(!!entry && !entry.isIntersecting);
      });
      observer.observe(mark);
      return () => {
        observer.disconnect();
      };
    },
    [mark],
  );

  useEffect(
    function observeFilterBarHeight() {
      const around = bar?.parentElement;
      if (!isEnabled || !bar || !around) {
        return undefined;
      }
      const property = "--data-page-filter-bar-height";
      const publishHeight = (): void => {
        around.style.setProperty(property, `${bar.offsetHeight}px`);
      };
      publishHeight();
      const observer = new ResizeObserver(publishHeight);
      observer.observe(bar);
      return () => {
        observer.disconnect();
        around.style.removeProperty(property);
      };
    },
    [bar, isEnabled],
  );

  return { markRef: setMark, barRef: setBar, isStuck };
}

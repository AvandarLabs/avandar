import { useEffect } from "react";
import classes from "./useHighlightTile.module.css";
import type { RefObject } from "react";

/** How long a linked tile stays highlighted, fade included. */
const HIGHLIGHT_DURATION_MS = 2400;

/** How long to keep looking for a tile that has not rendered yet. */
const MAX_WAIT_MS = 2000;

function _hasMeasuredFilterBar(root: HTMLElement | null | undefined): boolean {
  const bar = root?.querySelector<HTMLElement>(
    "[data-page-filter-bar][data-sticky]",
  );
  if (!bar) {
    return true;
  }
  const height = bar.offsetHeight;
  const publishedHeight = bar.parentElement?.style.getPropertyValue(
    "--data-page-filter-bar-height",
  );
  return height > 0 && publishedHeight === `${height}px`;
}

type WaitForElementOptions = {
  selector: string;
  maxWaitMs: number;
  onFound: (element: HTMLElement) => void;
  root?: RefObject<HTMLElement | null>;
  isReady: () => boolean;
};

function _waitForElement(options: WaitForElementOptions): () => void {
  const { selector, maxWaitMs, onFound, root, isReady } = options;
  const startedAt = Date.now();
  let frameId = 0;
  const check = (): void => {
    const element = (
      root === undefined ? document : root.current
    )?.querySelector<HTMLElement>(selector);
    if (element && isReady()) {
      onFound(element);
    } else if (Date.now() - startedAt < maxWaitMs) {
      frameId = window.requestAnimationFrame(check);
    }
  };
  frameId = window.requestAnimationFrame(check);
  return () => {
    window.cancelAnimationFrame(frameId);
  };
}

function _scrollToTile({
  tile,
  place,
}: Readonly<{
  tile: HTMLElement;
  place: "center" | "top";
}>): void {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  tile.scrollIntoView({
    block: place === "top" ? "start" : "center",
    behavior: prefersReducedMotion ? "auto" : "smooth",
  });
  if (place === "top") {
    if (!tile.hasAttribute("tabindex")) {
      tile.setAttribute("tabindex", "-1");
    }
    tile.focus({ preventScroll: true });
    tile.classList.add(classes.highlightTileTop!);
  }
}

/**
 * Scrolls the data page tile whose `data-tile-id` is `tileId` into view and
 * highlights it briefly, for a link that names one tile on a data page, such
 * as a tile mentioned in a comment. Tiles render after their queries start,
 * so it waits briefly for the tile to appear. An unknown or absent id does
 * nothing.
 */
export function useHighlightTile(
  tileId: string | undefined,
  options?: { place?: "center" | "top"; root?: RefObject<HTMLElement | null> },
): void {
  const { place = "center", root } = options ?? {};
  useEffect(
    function highlightLinkedTile() {
      if (!tileId) {
        return undefined;
      }
      const highlightedClass = classes.highlighted!;
      let highlightedTile: HTMLElement | undefined;
      let timerId = 0;
      const stopWaiting = _waitForElement({
        selector: `[data-tile-id="${CSS.escape(tileId)}"]`,
        maxWaitMs: MAX_WAIT_MS,
        root,
        isReady: () => {
          return place !== "top" || _hasMeasuredFilterBar(root?.current);
        },
        onFound: (tile) => {
          _scrollToTile({ tile, place });
          // The CSS fades the highlight out. This drops it afterwards, which
          // is all that happens under reduced motion.
          tile.classList.add(highlightedClass);
          highlightedTile = tile;
          timerId = window.setTimeout(() => {
            tile.classList.remove(highlightedClass, classes.highlightTileTop!);
          }, HIGHLIGHT_DURATION_MS);
        },
      });
      return () => {
        stopWaiting();
        window.clearTimeout(timerId);
        highlightedTile?.classList.remove(
          highlightedClass,
          classes.highlightTileTop!,
        );
      };
    },
    [tileId, place, root],
  );
}

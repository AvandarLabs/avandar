/** A tile and its distance from the top of the readable part of a scroller. */
export type PagePlace = { blockId: string; offset: number };

const TILE_SELECTOR = "[data-tile-id]";

function _isVisible(element: HTMLElement): boolean {
  return element.closest("[hidden]") === null;
}

function _visibleTiles(scroller: HTMLElement): HTMLElement[] {
  return Array.from(
    scroller.querySelectorAll<HTMLElement>(TILE_SELECTOR),
  ).filter(_isVisible);
}

function _getFilterBar(scroller: HTMLElement): HTMLElement | undefined {
  return Array.from(
    scroller.querySelectorAll<HTMLElement>(
      "[data-page-filter-bar][data-sticky]",
    ),
  ).find(_isVisible);
}

type TileCandidate = { tile: HTMLElement; pageTile: Element; place: PagePlace };

function _getTileCandidates({
  scroller,
  visibleTop,
}: Readonly<{ scroller: HTMLElement; visibleTop: number }>): {
  candidates: TileCandidate[];
  containingTiles: Set<Element>;
} {
  const containingTiles = new Set<Element>();
  const pageTiles = new Map<Element, Element>();
  const candidates = _visibleTiles(scroller).flatMap(
    (tile): TileCandidate[] => {
      const parent = tile.parentElement?.closest(TILE_SELECTOR);
      const parentPageTile = parent ? pageTiles.get(parent) : undefined;
      if (parent && parentPageTile) {
        containingTiles.add(parent);
      }
      // Parents precede their children in the scroller's DOM order.
      const pageTile = parentPageTile ?? tile;
      pageTiles.set(tile, pageTile);

      const blockId = tile.dataset.tileId;
      const bounds = tile.getBoundingClientRect();
      if (
        !blockId ||
        bounds.bottom <= visibleTop ||
        bounds.top >= bounds.bottom
      ) {
        return [];
      }
      return [
        { tile, pageTile, place: { blockId, offset: bounds.top - visibleTop } },
      ];
    },
  );
  return { candidates, containingTiles };
}

function _fromScroller(scroller: HTMLElement): PagePlace | undefined {
  const viewport = scroller.getBoundingClientRect();
  const top = viewport.top + scroller.clientTop;
  const filter = _getFilterBar(scroller);
  const visibleTop = Math.max(
    top,
    filter?.getBoundingClientRect().bottom ?? top,
  );
  const { candidates, containingTiles } = _getTileCandidates({
    scroller,
    visibleTop,
  });
  const layoutsWithVisibleBlocks = new Set(
    candidates
      .filter(({ tile, pageTile, place }) => {
        return (
          tile !== pageTile &&
          !containingTiles.has(tile) &&
          place.offset < viewport.bottom - visibleTop
        );
      })
      .map(({ pageTile }) => {
        return pageTile;
      }),
  );

  return candidates.reduce<PagePlace | undefined>(
    (first, { tile, pageTile, place }) => {
      // A stretched sibling column can be visible even when its contents are
      // offscreen. In this layout, use the visible blocks as anchors.
      if (containingTiles.has(tile) && layoutsWithVisibleBlocks.has(pageTile)) {
        return first;
      }
      return !first || place.offset < first.offset ? place : first;
    },
    undefined,
  );
}

function _restoreInScroller(
  scroller: HTMLElement,
  place: PagePlace | undefined,
): void {
  if (!place) {
    scroller.scrollTop = 0;
    return;
  }

  const tile = _visibleTiles(scroller).find((element) => {
    return element.dataset.tileId === place.blockId;
  });
  if (!tile) {
    return;
  }

  const top = scroller.getBoundingClientRect().top + scroller.clientTop;
  const filter = _getFilterBar(scroller);
  const bar = filter?.getBoundingClientRect();
  const tileTop = tile.getBoundingClientRect().top;
  if (tileTop - Math.max(top, bar?.bottom ?? top) === place.offset) {
    return;
  }

  // At the destination the sticky bar sits at the top, even if it is still
  // below the header before the scroll.
  const inset = filter
    ? Number.parseFloat(getComputedStyle(filter).insetBlockStart) || 0
    : 0;
  const barHeight = bar?.height ?? 0;
  scroller.scrollBy({ top: tileTop - top - inset - barHeight - place.offset });
}

function _getScrollerFromArea(
  area: HTMLElement | undefined,
  isPhoneView: boolean,
): HTMLElement | undefined {
  if (isPhoneView) {
    return (
      area?.querySelector<HTMLElement>("[data-phone-view-scroll]") ?? undefined
    );
  }
  return area?.parentElement ?? undefined;
}

export const PagePlace = {
  /** Captures the first tile below the filter bar when switching page views. */
  fromScroller: _fromScroller,
  /** Restores a captured tile's position after switching page views. */
  restoreInScroller: _restoreInScroller,
  /** Finds the active scroll container for the page view. */
  getScrollerFromArea: _getScrollerFromArea,
};

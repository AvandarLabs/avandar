/** A tile and its distance from the top of the readable part of a scroller. */
export type PagePlace = { blockId: string; offset: number };

function _isVisible(element: HTMLElement): boolean {
  return element.closest("[hidden]") === null;
}

function _visibleTiles(scroller: HTMLElement): HTMLElement[] {
  return Array.from(scroller.querySelectorAll<HTMLElement>("[data-tile-id]")).filter(_isVisible);
}

function _getFilterBar(scroller: HTMLElement): HTMLElement | undefined {
  return Array.from(scroller.querySelectorAll<HTMLElement>("[data-page-filter-bar][data-sticky]")).find(_isVisible);
}

/** Captures the first tile below the filter bar when switching page views. */
export function getPagePlace(scroller: HTMLElement): PagePlace | undefined {
  const top = scroller.getBoundingClientRect().top + scroller.clientTop;
  const filter = _getFilterBar(scroller);
  const visibleTop = Math.max(top, filter?.getBoundingClientRect().bottom ?? top);
  let place: PagePlace | undefined;
  for (const tile of _visibleTiles(scroller)) {
    const blockId = tile.dataset.tileId;
    const bounds = tile.getBoundingClientRect();
    const offset = bounds.top - visibleTop;
    if (blockId && bounds.bottom > visibleTop && (!place || offset < place.offset)) {
      place = { blockId, offset };
    }
  }
  return place;
}

/** Restores a captured tile's position after switching page views. */
export function showPagePlace(
  scroller: HTMLElement,
  place: PagePlace | undefined,
): void {
  if (!place) {
    scroller.scrollTop = 0;
    return;
  }

  const tile = _visibleTiles(scroller).find((element) => element.dataset.tileId === place.blockId);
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
  const inset = filter ? Number.parseFloat(getComputedStyle(filter).insetBlockStart) || 0 : 0;
  const barHeight = bar?.height ?? 0;
  scroller.scrollBy({ top: tileTop - top - inset - barHeight - place.offset });
}

/** Finds the active scroll container for the page view. */
export function getViewScroller(area: HTMLElement | null, isPhoneView: boolean): HTMLElement | null {
  if (isPhoneView) {
    return area?.querySelector<HTMLElement>("[data-phone-view-scroll]") ?? null;
  }
  return area?.parentElement ?? null;
}

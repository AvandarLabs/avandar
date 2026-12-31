import type { GridApi } from "ag-grid-community";
import type { MutableRefObject } from "react";

/** Maximum height in pixels for a compact dashboard result table. */
export const DASHBOARD_TABLE_MAX_HEIGHT = 420;

/** Fixed page size for dashboard result tables. */
export const DASHBOARD_TABLE_PAGE_SIZE = 50;

const DEFAULT_HEADER_HEIGHT = 48;
const DEFAULT_ROW_HEIGHT = 42;
const DEFAULT_BORDERS_HEIGHT = 2;
const DEFAULT_PAGER_HEIGHT = 48;
const MIN_EMPTY_BODY_HEIGHT = 96;

/** Measured dashboard table height and pager visibility. */
export type MeasuredGridLayout = Readonly<{
  height: number;
  showPager: boolean;
}>;

/** True when `api` is present and not destroyed. */
export function isGridApiUsable(api: GridApi | undefined): api is GridApi {
  return (
    api !== undefined &&
    !(typeof api.isDestroyed === "function" && api.isDestroyed())
  );
}

type EstimateHeightOptions = {
  rows: number;
  headerHeight: number;
  rowHeight: number;
  borders: number;
  scrollbar: number;
  pager: number;
};

function _estimateHeight(options: EstimateHeightOptions): number {
  const { rows, headerHeight, rowHeight, borders, scrollbar, pager } = options;
  const bodyHeight =
    rows > 0
      ? rowHeight * rows
      : Math.max(rowHeight * 2, MIN_EMPTY_BODY_HEIGHT);
  return Math.min(
    DASHBOARD_TABLE_MAX_HEIGHT,
    Math.ceil(headerHeight + bodyHeight + borders + scrollbar + pager),
  );
}

function _measureChrome(options: {
  container: HTMLDivElement | undefined;
  showPager: boolean;
}): { borders: number; scrollbar: number; pager: number } {
  const { container, showPager } = options;
  if (!container) {
    return {
      borders: DEFAULT_BORDERS_HEIGHT,
      scrollbar: 0,
      pager: showPager ? DEFAULT_PAGER_HEIGHT : 0,
    };
  }
  const ownerWindow = container.ownerDocument?.defaultView;
  const wrapper = container.querySelector<HTMLElement>(".ag-root-wrapper");
  const styles =
    wrapper && ownerWindow ? ownerWindow.getComputedStyle(wrapper) : undefined;
  const borders = styles
    ? (Number.parseFloat(styles.borderTopWidth) || 0) +
      (Number.parseFloat(styles.borderBottomWidth) || 0)
    : DEFAULT_BORDERS_HEIGHT;
  const horizontalScroll = container.querySelector<HTMLElement>(
    ".ag-body-horizontal-scroll",
  );
  const scrollbar =
    horizontalScroll && !horizontalScroll.classList.contains("ag-hidden")
      ? horizontalScroll.offsetHeight
      : 0;
  const pagerElement = container.querySelector<HTMLElement>(".ag-paging-panel");
  const pager = showPager
    ? pagerElement && pagerElement.offsetHeight > 0
      ? pagerElement.offsetHeight
      : DEFAULT_PAGER_HEIGHT
    : 0;
  return { borders, scrollbar, pager };
}

function _clampGridPage(options: {
  api: GridApi;
  filteredCount: number;
  showPager: boolean;
  isClampingPageRef: MutableRefObject<boolean>;
}): number {
  const { api, filteredCount, showPager, isClampingPageRef } = options;
  const rawPage =
    typeof api.paginationGetCurrentPage === "function"
      ? api.paginationGetCurrentPage()
      : 0;
  const maxPage = showPager
    ? Math.max(0, Math.ceil(filteredCount / DASHBOARD_TABLE_PAGE_SIZE) - 1)
    : 0;
  const currentPage = Math.min(Math.max(0, rawPage), maxPage);
  if (
    rawPage > currentPage &&
    !isClampingPageRef.current &&
    typeof api.paginationGoToPage === "function"
  ) {
    isClampingPageRef.current = true;
    try {
      api.paginationGoToPage(currentPage);
    } finally {
      isClampingPageRef.current = false;
    }
  }
  return currentPage;
}

/** Fallback height before AG Grid mounts or emits ready. */
export function makeFallbackGridLayoutFromRowCount(
  options: Readonly<{
    enabled: boolean;
    pagination: boolean;
    rows: number;
    container: HTMLDivElement | undefined;
  }>,
): MeasuredGridLayout {
  const showPager =
    options.enabled &&
    options.pagination &&
    options.rows > DASHBOARD_TABLE_PAGE_SIZE;
  const chrome = _measureChrome({ container: options.container, showPager });
  return {
    height: _estimateHeight({
      rows: Math.min(options.rows, DASHBOARD_TABLE_PAGE_SIZE),
      headerHeight: DEFAULT_HEADER_HEIGHT,
      rowHeight: DEFAULT_ROW_HEIGHT,
      ...chrome,
    }),
    showPager,
  };
}

/** Keeps the existing layout reference when height and pager are unchanged. */
export function mergeGridLayout(
  options: Readonly<{
    currentLayout: MeasuredGridLayout;
    nextLayout: MeasuredGridLayout;
  }>,
): MeasuredGridLayout {
  const { currentLayout, nextLayout } = options;
  return currentLayout.height === nextLayout.height &&
    currentLayout.showPager === nextLayout.showPager
    ? currentLayout
    : nextLayout;
}

type MeasureGridLayoutFromApiOptions = {
  api: GridApi;
  fallbackRows: number;
  pagination: boolean;
  container: HTMLDivElement | undefined;
  isClampingPageRef: MutableRefObject<boolean>;
};

/** Computes measured height and pager state from a live AG Grid API. */
export function measureGridLayoutFromApi(
  options: Readonly<MeasureGridLayoutFromApiOptions>,
): MeasuredGridLayout {
  const { api, fallbackRows, pagination, container, isClampingPageRef } =
    options;
  const filteredCount =
    typeof api.getDisplayedRowCount === "function"
      ? api.getDisplayedRowCount()
      : fallbackRows;
  const showPager = pagination && filteredCount > DASHBOARD_TABLE_PAGE_SIZE;
  const currentPage = _clampGridPage({
    api,
    filteredCount,
    showPager,
    isClampingPageRef,
  });
  const remaining = Math.max(
    0,
    filteredCount - currentPage * DASHBOARD_TABLE_PAGE_SIZE,
  );
  const currentPageRows = showPager
    ? Math.min(DASHBOARD_TABLE_PAGE_SIZE, remaining)
    : filteredCount;
  const sizes =
    typeof api.getSizesForCurrentTheme === "function"
      ? api.getSizesForCurrentTheme()
      : undefined;
  const chrome = _measureChrome({ container, showPager });
  return {
    height: _estimateHeight({
      rows: currentPageRows,
      headerHeight: sizes?.headerHeight ?? DEFAULT_HEADER_HEIGHT,
      rowHeight: sizes?.rowHeight ?? DEFAULT_ROW_HEIGHT,
      ...chrome,
    }),
    showPager,
  };
}

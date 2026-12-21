import { useCallback, useEffect, useRef, useState } from "react";
import type { GridApi } from "ag-grid-community";
import type { RefObject } from "react";

/** Maximum height in pixels for a compact dashboard result table. */
export const DASHBOARD_TABLE_MAX_HEIGHT = 420;

/** Fixed page size for dashboard result tables. */
export const DASHBOARD_TABLE_PAGE_SIZE = 50;

const DEFAULT_HEADER_HEIGHT = 48;
const DEFAULT_ROW_HEIGHT = 42;
const DEFAULT_BORDERS_HEIGHT = 2;
const DEFAULT_PAGER_HEIGHT = 48;
const MIN_EMPTY_BODY_HEIGHT = 96;

type DashboardGridHeightOptions = Readonly<{
  enabled: boolean;
  pagination: boolean;
  rows: number;
  containerRef: RefObject<HTMLDivElement | null>;
}>;

type MeasuredLayout = Readonly<{
  height: number;
  showPager: boolean;
}>;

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
  container: HTMLDivElement | null;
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
  const win = container.ownerDocument?.defaultView;
  const wrapper = container.querySelector<HTMLElement>(".ag-root-wrapper");
  const styles = wrapper && win ? win.getComputedStyle(wrapper) : undefined;
  const borders = styles
    ? (Number.parseFloat(styles.borderTopWidth) || 0) +
      (Number.parseFloat(styles.borderBottomWidth) || 0)
    : DEFAULT_BORDERS_HEIGHT;
  const hScroll = container.querySelector<HTMLElement>(
    ".ag-body-horizontal-scroll",
  );
  const scrollbar =
    hScroll && !hScroll.classList.contains("ag-hidden")
      ? hScroll.offsetHeight
      : 0;
  const pagerEl = container.querySelector<HTMLElement>(".ag-paging-panel");
  const pager = showPager
    ? pagerEl && pagerEl.offsetHeight > 0
      ? pagerEl.offsetHeight
      : DEFAULT_PAGER_HEIGHT
    : 0;
  return { borders, scrollbar, pager };
}

function _isApiUsable(api: GridApi | null): api is GridApi {
  return (
    api !== null &&
    !(typeof api.isDestroyed === "function" && api.isDestroyed())
  );
}

function _readApiCounts(options: {
  api: GridApi;
  fallbackRows: number;
  pagination: boolean;
}): {
  showPager: boolean;
  currentPageRows: number;
  headerHeight: number;
  rowHeight: number;
} {
  const { api, fallbackRows, pagination } = options;
  const filteredCount =
    typeof api.getDisplayedRowCount === "function"
      ? api.getDisplayedRowCount()
      : fallbackRows;
  const showPager = pagination && filteredCount > DASHBOARD_TABLE_PAGE_SIZE;
  const rawPage =
    typeof api.paginationGetCurrentPage === "function"
      ? api.paginationGetCurrentPage()
      : 0;
  const maxPage = showPager
    ? Math.max(0, Math.ceil(filteredCount / DASHBOARD_TABLE_PAGE_SIZE) - 1)
    : 0;
  const currentPage = Math.min(Math.max(0, rawPage), maxPage);
  if (rawPage > currentPage && typeof api.paginationGoToPage === "function") {
    api.paginationGoToPage(currentPage);
  }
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
  return {
    showPager,
    currentPageRows,
    headerHeight: sizes?.headerHeight ?? DEFAULT_HEADER_HEIGHT,
    rowHeight: sizes?.rowHeight ?? DEFAULT_ROW_HEIGHT,
  };
}

function _computeFallbackLayout(options: {
  enabled: boolean;
  pagination: boolean;
  rows: number;
  container: HTMLDivElement | null;
}): MeasuredLayout {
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

function _mergeLayout(options: {
  currentLayout: MeasuredLayout;
  nextLayout: MeasuredLayout;
}): MeasuredLayout {
  const { currentLayout, nextLayout } = options;
  return currentLayout.height === nextLayout.height &&
    currentLayout.showPager === nextLayout.showPager
    ? currentLayout
    : nextLayout;
}

function _attachGridObservers(options: {
  container: HTMLDivElement;
  remeasure: () => void;
}): { syncTargets: () => void; disconnect: () => void } {
  const { container, remeasure } = options;
  const win = container.ownerDocument?.defaultView;
  const observedResize = new Set<Element>();
  let observedHScroll: HTMLElement | null = null;
  const resizeObs = win?.ResizeObserver
    ? new win.ResizeObserver(remeasure)
    : undefined;
  const mutationObs = win?.MutationObserver
    ? new win.MutationObserver(remeasure)
    : undefined;
  const syncTargets = () => {
    const hScroll = container.querySelector<HTMLElement>(
      ".ag-body-horizontal-scroll",
    );
    const viewport = container.querySelector<HTMLElement>(
      ".ag-center-cols-viewport",
    );
    [container, hScroll, viewport].forEach((el) => {
      if (resizeObs && el && !observedResize.has(el)) {
        observedResize.add(el);
        resizeObs.observe(el);
      }
    });
    if (mutationObs && hScroll && hScroll !== observedHScroll) {
      mutationObs.disconnect();
      observedHScroll = hScroll;
      mutationObs.observe(hScroll, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
  };
  return {
    syncTargets,
    disconnect: () => {
      resizeObs?.disconnect();
      mutationObs?.disconnect();
      observedResize.clear();
    },
  };
}

function useGridResizeObserver(options: {
  enabled: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  apiRef: RefObject<GridApi | null>;
  measure: (api: GridApi) => void;
}): () => void {
  const { enabled, containerRef, apiRef, measure } = options;
  const syncTargetsRef = useRef<() => void>(() => {});
  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) {
      return;
    }
    const controller = _attachGridObservers({
      container,
      remeasure: () => {
        if (_isApiUsable(apiRef.current)) {
          measure(apiRef.current);
        }
      },
    });
    syncTargetsRef.current = controller.syncTargets;
    controller.syncTargets();
    return () => {
      syncTargetsRef.current = () => {};
      controller.disconnect();
    };
  }, [enabled, containerRef, apiRef, measure]);
  return useCallback(() => {
    syncTargetsRef.current();
  }, []);
}

function _measureLayoutFromApi(options: {
  api: GridApi;
  fallbackRows: number;
  pagination: boolean;
  container: HTMLDivElement | null;
}): MeasuredLayout {
  const counts = _readApiCounts({
    api: options.api,
    fallbackRows: options.fallbackRows,
    pagination: options.pagination,
  });
  const chrome = _measureChrome({
    container: options.container,
    showPager: counts.showPager,
  });
  return {
    height: _estimateHeight({
      rows: counts.currentPageRows,
      headerHeight: counts.headerHeight,
      rowHeight: counts.rowHeight,
      ...chrome,
    }),
    showPager: counts.showPager,
  };
}

type UseSyncGridHeightEffectOptions = {
  enabled: boolean;
  pagination: boolean;
  rows: number;
  containerRef: RefObject<HTMLDivElement | null>;
  apiRef: RefObject<GridApi | null>;
  measure: (api: GridApi) => void;
  setLayout: React.Dispatch<React.SetStateAction<MeasuredLayout>>;
};

function useSyncGridHeightEffect(
  options: UseSyncGridHeightEffectOptions,
): void {
  const {
    enabled,
    pagination,
    rows,
    containerRef,
    apiRef,
    measure,
    setLayout,
  } = options;
  useEffect(() => {
    if (!enabled) {
      return;
    }
    if (_isApiUsable(apiRef.current)) {
      measure(apiRef.current);
      return;
    }
    const nextLayout = _computeFallbackLayout({
      enabled,
      pagination,
      rows,
      container: containerRef.current,
    });
    setLayout((currentLayout) => {
      return _mergeLayout({ currentLayout, nextLayout });
    });
  }, [enabled, pagination, rows, containerRef, apiRef, measure, setLayout]);
}

type DashboardGridHeightResult = {
  height: number;
  showPager: boolean;
  measure: (api: GridApi) => void;
};

/**
 * Computes a compact height for dashboard result tables capped at 420px and
 * hides the pager when filtered rows fit on a single 50-row page.
 */
export function useDashboardGridHeight(
  options: DashboardGridHeightOptions,
): DashboardGridHeightResult {
  const { enabled, pagination, rows, containerRef } = options;
  const [layout, setLayout] = useState<MeasuredLayout>(() => {
    return _computeFallbackLayout({ ...options, container: null });
  });
  const apiRef = useRef<GridApi | null>(null);
  const syncObserversRef = useRef<() => void>(() => {});
  useEffect(() => {
    return () => {
      apiRef.current = null;
    };
  }, []);
  const measure = useCallback(
    (api: GridApi) => {
      if (!enabled || !_isApiUsable(api)) {
        return;
      }
      apiRef.current = api;
      syncObserversRef.current();
      const nextLayout = _measureLayoutFromApi({
        api,
        fallbackRows: rows,
        pagination,
        container: containerRef.current,
      });
      setLayout((currentLayout) => {
        return _mergeLayout({ currentLayout, nextLayout });
      });
    },
    [enabled, pagination, rows, containerRef],
  );
  useSyncGridHeightEffect({ ...options, apiRef, measure, setLayout });
  syncObserversRef.current = useGridResizeObserver({
    ...options,
    apiRef,
    measure,
  });
  return {
    height: enabled ? layout.height : 500,
    showPager: enabled ? layout.showPager : pagination,
    measure,
  };
}

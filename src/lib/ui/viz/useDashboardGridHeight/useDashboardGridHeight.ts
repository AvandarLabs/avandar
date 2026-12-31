import { useCallback, useEffect, useRef, useState } from "react";
import {
  makeFallbackGridLayoutFromRowCount,
  DASHBOARD_TABLE_MAX_HEIGHT,
  DASHBOARD_TABLE_PAGE_SIZE,
  isGridApiUsable,
  measureGridLayoutFromApi,
  mergeGridLayout,
  type MeasuredGridLayout,
} from "@/lib/ui/viz/useDashboardGridHeight/dashboardGridHeightHelpers";
import type { GridApi } from "ag-grid-community";
import type { RefObject } from "react";

export { DASHBOARD_TABLE_MAX_HEIGHT, DASHBOARD_TABLE_PAGE_SIZE };

type DashboardGridHeightOptions = Readonly<{
  enabled: boolean;
  pagination: boolean;
  rows: number;
  containerRef: RefObject<HTMLDivElement | null>;
}>;

function _observeClassChanges(options: {
  mutationObserver: MutationObserver;
  element: HTMLElement;
}): void {
  const { mutationObserver, element } = options;
  mutationObserver.disconnect();
  mutationObserver.observe(element, {
    attributes: true,
    attributeFilter: ["class"],
  });
}

function _attachGridObservers(options: {
  container: HTMLDivElement;
  remeasure: () => void;
}): { syncTargets: () => void; disconnect: () => void } {
  const { container, remeasure } = options;
  const ownerWindow = container.ownerDocument?.defaultView;
  const observedResize = new Set<Element>();
  let observedHorizontalScroll: HTMLElement | undefined;
  const resizeObserver = ownerWindow?.ResizeObserver
    ? new ownerWindow.ResizeObserver(remeasure)
    : undefined;
  const mutationObserver = ownerWindow?.MutationObserver
    ? new ownerWindow.MutationObserver(remeasure)
    : undefined;
  const syncTargets = () => {
    const horizontalScroll = container.querySelector<HTMLElement>(
      ".ag-body-horizontal-scroll",
    );
    const viewport = container.querySelector<HTMLElement>(
      ".ag-center-cols-viewport",
    );
    [container, horizontalScroll, viewport].forEach((element) => {
      if (resizeObserver && element && !observedResize.has(element)) {
        observedResize.add(element);
        resizeObserver.observe(element);
      }
    });
    if (
      mutationObserver &&
      horizontalScroll &&
      horizontalScroll !== observedHorizontalScroll
    ) {
      observedHorizontalScroll = horizontalScroll;
      _observeClassChanges({ mutationObserver, element: horizontalScroll });
    }
  };
  return {
    syncTargets,
    disconnect: () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      observedResize.clear();
    },
  };
}

function useGridResizeObserver(options: {
  enabled: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  apiRef: RefObject<GridApi | undefined>;
  measure: (api: GridApi) => void;
}): () => void {
  const { enabled, containerRef, apiRef, measure } = options;
  const syncTargetsRef = useRef<() => void>(() => {});
  useEffect(
    function observeGridContainerChanges() {
      const container = containerRef.current;
      if (!enabled || !container) {
        return;
      }
      const controller = _attachGridObservers({
        container,
        remeasure: () => {
          if (isGridApiUsable(apiRef.current)) {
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
    },
    [enabled, containerRef, apiRef, measure],
  );
  return useCallback(() => {
    syncTargetsRef.current();
  }, []);
}

type UseSyncGridHeightEffectOptions = DashboardGridHeightOptions & {
  apiRef: RefObject<GridApi | undefined>;
  measure: (api: GridApi) => void;
  setLayout: React.Dispatch<React.SetStateAction<MeasuredGridLayout>>;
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
  useEffect(
    function syncGridLayoutWithInputs() {
      if (!enabled) {
        return;
      }
      if (isGridApiUsable(apiRef.current)) {
        measure(apiRef.current);
        return;
      }
      const nextLayout = makeFallbackGridLayoutFromRowCount({
        enabled,
        pagination,
        rows,
        container: containerRef.current ?? undefined,
      });
      setLayout((currentLayout) => {
        return mergeGridLayout({ currentLayout, nextLayout });
      });
    },
    [enabled, pagination, rows, containerRef, apiRef, measure, setLayout],
  );
}

function useLatestGridRefs(options: { rows: number; pagination: boolean }) {
  const apiRef = useRef<GridApi | undefined>(undefined);
  const rowsRef = useRef(options.rows);
  const paginationRef = useRef(options.pagination);
  const isClampingPageRef = useRef(false);
  const syncObserversRef = useRef<() => void>(() => {});
  rowsRef.current = options.rows;
  paginationRef.current = options.pagination;
  const clearApi = useCallback(() => {
    apiRef.current = undefined;
  }, []);
  useEffect(() => {
    return clearApi;
  }, [clearApi]);
  return {
    apiRef,
    rowsRef,
    paginationRef,
    isClampingPageRef,
    syncObserversRef,
    clearApi,
  };
}

function useMeasureGrid(options: {
  enabled: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  refs: ReturnType<typeof useLatestGridRefs>;
  setLayout: React.Dispatch<React.SetStateAction<MeasuredGridLayout>>;
}): (api: GridApi) => void {
  const { enabled, containerRef, refs, setLayout } = options;
  return useCallback(
    (api) => {
      if (!enabled || !isGridApiUsable(api)) {
        return;
      }
      refs.apiRef.current = api;
      refs.syncObserversRef.current();
      const nextLayout = measureGridLayoutFromApi({
        api,
        fallbackRows: refs.rowsRef.current,
        pagination: refs.paginationRef.current,
        container: containerRef.current ?? undefined,
        isClampingPageRef: refs.isClampingPageRef,
      });
      setLayout((currentLayout) => {
        return mergeGridLayout({ currentLayout, nextLayout });
      });
    },
    [
      enabled,
      containerRef,
      refs.apiRef,
      refs.syncObserversRef,
      refs.rowsRef,
      refs.paginationRef,
      refs.isClampingPageRef,
      setLayout,
    ],
  );
}

/**
 * Computes a compact height for dashboard result tables capped at 420px and
 * hides the pager when filtered rows fit on a single 50-row page.
 */
export function useDashboardGridHeight(
  options: DashboardGridHeightOptions,
): MeasuredGridLayout & {
  measure: (api: GridApi) => void;
  clearApi: () => void;
} {
  const { enabled, pagination, rows, containerRef } = options;
  const [layout, setLayout] = useState<MeasuredGridLayout>(() => {
    return makeFallbackGridLayoutFromRowCount({
      ...options,
      container: undefined,
    });
  });
  const refs = useLatestGridRefs({ rows, pagination });
  const measure = useMeasureGrid({ enabled, containerRef, refs, setLayout });
  useSyncGridHeightEffect({
    ...options,
    apiRef: refs.apiRef,
    measure,
    setLayout,
  });
  refs.syncObserversRef.current = useGridResizeObserver({
    ...options,
    apiRef: refs.apiRef,
    measure,
  });
  return {
    height: enabled ? layout.height : 500,
    showPager: enabled ? layout.showPager : pagination,
    measure,
    clearApi: refs.clearApi,
  };
}

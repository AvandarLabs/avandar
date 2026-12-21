import { useCallback, useEffect, useRef, useState } from "react";
import {
  computeFallbackGridLayout,
  DASHBOARD_TABLE_MAX_HEIGHT,
  DASHBOARD_TABLE_PAGE_SIZE,
  isGridApiUsable,
  measureGridLayoutFromApi,
  mergeGridLayout,
  type MeasuredGridLayout,
} from "@/lib/ui/viz/dashboardGridHeightHelpers";
import type { GridApi } from "ag-grid-community";
import type { RefObject } from "react";

export { DASHBOARD_TABLE_MAX_HEIGHT, DASHBOARD_TABLE_PAGE_SIZE };

type DashboardGridHeightOptions = Readonly<{
  enabled: boolean;
  pagination: boolean;
  rows: number;
  containerRef: RefObject<HTMLDivElement | null>;
}>;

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
  }, [enabled, containerRef, apiRef, measure]);
  return useCallback(() => {
    syncTargetsRef.current();
  }, []);
}

type UseSyncGridHeightEffectOptions = {
  enabled: boolean;
  pagination: boolean;
  rows: number;
  containerRef: RefObject<HTMLDivElement | null>;
  apiRef: RefObject<GridApi | null>;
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
  useEffect(() => {
    if (!enabled) {
      return;
    }
    if (isGridApiUsable(apiRef.current)) {
      measure(apiRef.current);
      return;
    }
    const nextLayout = computeFallbackGridLayout({
      enabled,
      pagination,
      rows,
      container: containerRef.current,
    });
    setLayout((currentLayout) => {
      return mergeGridLayout({ currentLayout, nextLayout });
    });
  }, [enabled, pagination, rows, containerRef, apiRef, measure, setLayout]);
}

function useLatestGridRefs(options: { rows: number; pagination: boolean }) {
  const apiRef = useRef<GridApi | null>(null);
  const rowsRef = useRef(options.rows);
  const paginationRef = useRef(options.pagination);
  const isClampingPageRef = useRef(false);
  const syncObserversRef = useRef<() => void>(() => {});
  rowsRef.current = options.rows;
  paginationRef.current = options.pagination;
  const clearApi = useCallback(() => {
    apiRef.current = null;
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

type DashboardGridHeightResult = {
  height: number;
  showPager: boolean;
  measure: (api: GridApi) => void;
  clearApi: () => void;
};

function useMeasureGrid(options: {
  enabled: boolean;
  containerRef: RefObject<HTMLDivElement | null>;
  refs: ReturnType<typeof useLatestGridRefs>;
  setLayout: React.Dispatch<React.SetStateAction<MeasuredGridLayout>>;
}): (api: GridApi) => void {
  const { enabled, containerRef, refs, setLayout } = options;
  return useCallback(
    (api: GridApi) => {
      if (!enabled || !isGridApiUsable(api)) {
        return;
      }
      refs.apiRef.current = api;
      refs.syncObserversRef.current();
      const nextLayout = measureGridLayoutFromApi({
        api,
        fallbackRows: refs.rowsRef.current,
        pagination: refs.paginationRef.current,
        container: containerRef.current,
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
): DashboardGridHeightResult {
  const { enabled, pagination, rows, containerRef } = options;
  const [layout, setLayout] = useState<MeasuredGridLayout>(() => {
    return computeFallbackGridLayout({ ...options, container: null });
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

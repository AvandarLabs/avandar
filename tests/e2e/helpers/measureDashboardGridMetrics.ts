import type { FrameLocator } from "@playwright/test";

type MeasureDashboardGridMetricsResult = {
  gridHeight: number;
  headerHeight: number;
  rowHeight: number;
  borders: number;
  scrollbarHeight: number;
  scrollWidth: number;
  clientWidth: number;
};

/** Measures a dashboard grid for the table sizing browser test. */
export async function measureDashboardGridMetrics(
  frame: FrameLocator,
): Promise<MeasureDashboardGridMetricsResult> {
  return frame
    .locator("[data-tile-id]")
    .first()
    .evaluate((tile) => {
      const wrapper = tile.querySelector<HTMLElement>(".ag-root-wrapper");
      const header = tile.querySelector<HTMLElement>(".ag-header");
      const row = tile.querySelector<HTMLElement>(
        ".ag-center-cols-container .ag-row",
      );
      const horizontalScrollbar = tile.querySelector<HTMLElement>(
        ".ag-body-horizontal-scroll",
      );
      const viewport = tile.querySelector<HTMLElement>(
        ".ag-center-cols-viewport",
      );
      const styles = wrapper ? getComputedStyle(wrapper) : undefined;
      const borders = styles
        ? (Number.parseFloat(styles.borderTopWidth) || 0) +
          (Number.parseFloat(styles.borderBottomWidth) || 0)
        : 0;
      return {
        gridHeight: wrapper?.getBoundingClientRect().height ?? 0,
        headerHeight: header?.getBoundingClientRect().height ?? 0,
        rowHeight: row?.getBoundingClientRect().height ?? 0,
        borders,
        scrollbarHeight:
          horizontalScrollbar &&
          !horizontalScrollbar.classList.contains("ag-hidden")
            ? horizontalScrollbar.getBoundingClientRect().height
            : 0,
        scrollWidth: viewport?.scrollWidth ?? 0,
        clientWidth: viewport?.clientWidth ?? 0,
      };
    });
}

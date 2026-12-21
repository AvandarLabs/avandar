import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { createDashboardWithDataVizBlock } from "./helpers/createDashboardWithDataVizBlock";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { FrameLocator } from "@playwright/test";

const SCREENSHOT_DIR =
  ".temp/feat-ava-873-dashboard-chat-title-placement/acceptance";

async function _measureGridMetrics(frame: FrameLocator) {
  return frame.locator("[data-tile-id]").first().evaluate((tile) => {
    const wrapper = tile.querySelector<HTMLElement>(".ag-root-wrapper");
    const header = tile.querySelector<HTMLElement>(".ag-header");
    const row = tile.querySelector<HTMLElement>(".ag-center-cols-container .ag-row");
    const hScroll = tile.querySelector<HTMLElement>(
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
        hScroll && !hScroll.classList.contains("ag-hidden")
          ? hScroll.getBoundingClientRect().height
          : 0,
      scrollWidth: viewport?.scrollWidth ?? 0,
      clientWidth: viewport?.clientWidth ?? 0,
    };
  });
}

test.describe("dashboard table sizing", () => {
  test("sizes 0, 1, wide, 50, and 51 row tables accurately while keeping charts at 420px", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: e2eWorkerDb.workspaceSlug,
    });
    const createdIds: string[] = [];

    try {
      const zeroRowId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql: "SELECT 1 AS id, 'None' AS label WHERE 1 = 0",
        vizConfig: { vizType: "table" },
        name: "Zero Row Table",
      });
      createdIds.push(zeroRowId);

      const oneRowId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql: "SELECT 1 AS id, 'Alpha' AS label",
        vizConfig: { vizType: "table" },
        name: "One Row Table",
      });
      createdIds.push(oneRowId);

      const wideOneRowId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql:
          "SELECT 1 AS c1, 2 AS c2, 3 AS c3, 4 AS c4, 5 AS c5, 6 AS c6, 7 AS c7, 8 AS c8, 9 AS c9, 10 AS c10, 11 AS c11, 12 AS c12",
        vizConfig: { vizType: "table" },
        name: "Wide One Row Table",
      });
      createdIds.push(wideOneRowId);

      const fiftyRowId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql:
          "SELECT range AS id, 'Item ' || range AS label FROM range(1, 51)",
        vizConfig: { vizType: "table" },
        name: "Fifty Row Table",
      });
      createdIds.push(fiftyRowId);

      const fiftyOneRowId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql:
          "SELECT range AS id, 'Item ' || range AS label FROM range(1, 52)",
        vizConfig: { vizType: "table" },
        name: "Fifty One Row Table",
      });
      createdIds.push(fiftyOneRowId);

      const chartId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql: "SELECT 'A' AS category, 10 AS total",
        vizConfig: {
          vizType: "bar",
          xAxisKey: "category",
          yAxisKey: "total",
          withLegend: false,
        },
        name: "Bar Chart 420px",
      });
      createdIds.push(chartId);

      await signInWithEmailPassword(page, {
        email: e2eWorkerDb.primaryUser.email,
        password: e2eWorkerDb.primaryUser.password,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
      });

      // 1. 0 rows: legible empty state, no pager
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${zeroRowId}`,
      );
      const frame0 = page.locator("iframe").first().contentFrame();
      await expect(
        frame0.locator("[data-tile-id]").getByText("No Rows To Show"),
      ).toBeVisible({ timeout: LONG_WAIT });
      const metrics0 = await _measureGridMetrics(frame0);
      expect(metrics0.gridHeight).toBeGreaterThanOrEqual(120);
      expect(metrics0.gridHeight).toBeLessThan(240);
      await expect(
        frame0.locator("[data-tile-id] .ag-paging-panel:not(.ag-hidden)"),
      ).toHaveCount(0);

      // 2. 1 row: fits header + 1 row + borders tightly, no pager
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${oneRowId}`,
      );
      const frame1 = page.locator("iframe").first().contentFrame();
      await expect(
        frame1
          .locator("[data-tile-id]")
          .getByRole("gridcell", { name: "Alpha", exact: true }),
      ).toBeVisible({ timeout: LONG_WAIT });
      const metrics1 = await _measureGridMetrics(frame1);
      const expected1 =
        metrics1.headerHeight +
        metrics1.rowHeight +
        metrics1.borders +
        metrics1.scrollbarHeight;
      expect(Math.abs(metrics1.gridHeight - expected1)).toBeLessThanOrEqual(4);
      await expect(
        frame1.locator("[data-tile-id] .ag-paging-panel:not(.ag-hidden)"),
      ).toHaveCount(0);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/01-table-1-row.png` });

      // 3. 1-row wide table: includes horizontal scrollbar without clipping row
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${wideOneRowId}`,
      );
      const frameWide = page.locator("iframe").first().contentFrame();
      await expect(
        frameWide
          .locator("[data-tile-id]")
          .getByRole("gridcell", { name: "1", exact: true }),
      ).toBeVisible({ timeout: LONG_WAIT });
      const metricsWide = await _measureGridMetrics(frameWide);
      expect(metricsWide.scrollWidth).toBeGreaterThan(metricsWide.clientWidth);
      const expectedWide =
        metricsWide.headerHeight +
        metricsWide.rowHeight +
        metricsWide.borders +
        metricsWide.scrollbarHeight;
      expect(
        Math.abs(metricsWide.gridHeight - expectedWide),
      ).toBeLessThanOrEqual(4);

      // 4. 50 rows: capped at 420px, no pager
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${fiftyRowId}`,
      );
      const frame50 = page.locator("iframe").first().contentFrame();
      await expect(
        frame50
          .locator("[data-tile-id]")
          .getByRole("gridcell", { name: "Item 1", exact: true }),
      ).toBeVisible({ timeout: LONG_WAIT });
      const metrics50 = await _measureGridMetrics(frame50);
      expect(Math.round(metrics50.gridHeight)).toBeLessThanOrEqual(422);
      expect(Math.round(metrics50.gridHeight)).toBeGreaterThanOrEqual(416);
      await expect(
        frame50.locator("[data-tile-id] .ag-paging-panel:not(.ag-hidden)"),
      ).toHaveCount(0);

      // 5. 51 rows: capped at 420px, visible pager, Next Page reaches Item 51
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${fiftyOneRowId}`,
      );
      const frame51 = page.locator("iframe").first().contentFrame();
      await expect(
        frame51
          .locator("[data-tile-id]")
          .getByRole("gridcell", { name: "Item 1", exact: true }),
      ).toBeVisible({ timeout: LONG_WAIT });
      const metrics51 = await _measureGridMetrics(frame51);
      expect(Math.round(metrics51.gridHeight)).toBeLessThanOrEqual(422);
      expect(Math.round(metrics51.gridHeight)).toBeGreaterThanOrEqual(416);
      const pager = frame51.locator(
        "[data-tile-id] .ag-paging-panel:not(.ag-hidden)",
      );
      await expect(pager).toBeVisible({ timeout: MEDIUM_WAIT });
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/02-table-51-rows-pager.png`,
      });

      // Open preview (no Puck drag overlay) and click Next Page
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${fiftyOneRowId}`,
      );
      const previewTile = page.locator("[data-tile-id]").first();
      await expect(
        previewTile.getByRole("gridcell", { name: "Item 1", exact: true }),
      ).toBeVisible({ timeout: LONG_WAIT });
      const previewPager = previewTile.locator(
        ".ag-paging-panel:not(.ag-hidden)",
      );
      await expect(previewPager).toBeVisible({ timeout: MEDIUM_WAIT });
      await previewPager.getByRole("button", { name: "Next Page" }).click();
      await expect(
        previewTile.getByRole("gridcell", { name: "Item 51", exact: true }),
      ).toBeVisible({ timeout: MEDIUM_WAIT });
      // Page 2 has 1 row + pager, so height shrinks dynamically below 420px.
      await expect
        .poll(
          async () => {
            const box = await previewTile
              .locator(".ag-root-wrapper")
              .boundingBox();
            return box ? Math.round(box.height) : 999;
          },
          { timeout: MEDIUM_WAIT },
        )
        .toBeLessThan(240);

      // Navigate back to Page 1 -> returns to 420px cap.
      await previewPager.getByRole("button", { name: "Previous Page" }).click();
      await expect
        .poll(
          async () => {
            const box = await previewTile
              .locator(".ag-root-wrapper")
              .boundingBox();
            return box ? Math.round(box.height) : 0;
          },
          { timeout: MEDIUM_WAIT },
        )
        .toBeGreaterThanOrEqual(416);

      // Live column filter changes displayed rows (51 -> 1 -> 0 -> 51)
      const labelFilterBtn = previewTile
        .locator('.ag-header-cell[col-id="label"] .ag-header-cell-filter-button')
        .first();
      await labelFilterBtn.click();
      const filterInput = page
        .locator('.ag-filter input[type="text"], .ag-filter input.ag-input-field-input')
        .first();
      await expect(filterInput).toBeVisible({ timeout: MEDIUM_WAIT });
      await filterInput.fill("Item 51");
      await expect(
        previewTile.getByRole("gridcell", { name: "Item 51", exact: true }),
      ).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(previewPager).toHaveCount(0);
      await expect
        .poll(
          async () => {
            const box = await previewTile
              .locator(".ag-root-wrapper")
              .boundingBox();
            return box ? Math.round(box.height) : 999;
          },
          { timeout: MEDIUM_WAIT },
        )
        .toBeLessThan(200);

      // Filter to 0 rows -> empty state, still compact
      await filterInput.fill("NoSuchItem999");
      await expect(
        previewTile.locator(".ag-overlay-no-matching-rows-center"),
      ).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await expect(previewPager).toHaveCount(0);

      // Clear filter -> 51 rows, 420px cap, pager returns
      await filterInput.fill("");
      await page.keyboard.press("Escape");
      await expect(previewPager).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect
        .poll(
          async () => {
            const box = await previewTile
              .locator(".ag-root-wrapper")
              .boundingBox();
            return box ? Math.round(box.height) : 0;
          },
          { timeout: MEDIUM_WAIT },
        )
        .toBeGreaterThanOrEqual(416);

      // Widen a column at fixed 1280x800 viewport until overflow appears
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${oneRowId}`,
      );
      const narrowPreviewTile = page.locator("[data-tile-id]").first();
      await expect(
        narrowPreviewTile.getByRole("gridcell", { name: "Alpha", exact: true }),
      ).toBeVisible({ timeout: LONG_WAIT });
      const resizeGrabber = narrowPreviewTile
        .locator('.ag-header-cell[col-id="id"] .ag-header-cell-resize')
        .first();
      const grabberBox = await resizeGrabber.boundingBox();
      expect(grabberBox).not.toBeNull();
      const grabberY = grabberBox!.y + grabberBox!.height / 2;
      await page.mouse.move(grabberBox!.x + grabberBox!.width / 2, grabberY);
      await page.mouse.down();
      await page.mouse.move(grabberBox!.x + 1100, grabberY, { steps: 10 });
      await page.mouse.up();

      // Assert horizontal overflow, visible scrollbar, and unclipped row
      await expect
        .poll(
          async () => {
            return narrowPreviewTile.evaluate((tile) => {
              const viewport = tile.querySelector<HTMLElement>(
                ".ag-center-cols-viewport",
              );
              const row = tile.querySelector<HTMLElement>(
                ".ag-center-cols-container .ag-row",
              );
              const hScroll = tile.querySelector<HTMLElement>(
                ".ag-body-horizontal-scroll",
              );
              if (!viewport || !row || !hScroll) {
                return false;
              }
              if (hScroll.classList.contains("ag-hidden")) {
                return false;
              }
              const rowRect = row.getBoundingClientRect();
              const scrollRect = hScroll.getBoundingClientRect();
              return (
                viewport.scrollWidth > viewport.clientWidth &&
                scrollRect.height > 0 &&
                rowRect.height >= 36 &&
                rowRect.bottom <= scrollRect.top + 2
              );
            });
          },
          { timeout: MEDIUM_WAIT },
        )
        .toBe(true);

      // 6. Bar chart retains 420px container height
      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${chartId}`,
      );
      const frameChart = page.locator("iframe").first().contentFrame();
      await expect(frameChart.locator(".recharts-bar").first()).toBeVisible({
        timeout: LONG_WAIT,
      });
      const chartBox = await frameChart
        .locator("[data-tile-id] .recharts-responsive-container")
        .first()
        .boundingBox();
      expect(chartBox).not.toBeNull();
      expect(Math.round(chartBox!.height)).toBeGreaterThanOrEqual(400);
    } finally {
      await deleteDashboardsByIds({ admin, dashboardIds: createdIds });
    }
  });
});

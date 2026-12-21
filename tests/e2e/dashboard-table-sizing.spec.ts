import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { createDashboardWithDataVizBlock } from "./helpers/createDashboardWithDataVizBlock";
import { deleteDashboardsByIds } from "./helpers/seedDashboard";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";

test.describe("dashboard table sizing", () => {
  test("fits a one-row table tightly and caps a 51-row table at 420px with pager", async ({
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
      const oneRowId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql: "SELECT 1 AS id, 'Alpha' AS label",
        vizConfig: { vizType: "table" },
        name: "One Row Table",
      });
      createdIds.push(oneRowId);

      const largeId = await createDashboardWithDataVizBlock({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        rawSql:
          "SELECT range AS id, 'Row ' || range AS label FROM range(1, 52)",
        vizConfig: { vizType: "table" },
        name: "Fifty One Row Table",
      });
      createdIds.push(largeId);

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

      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${oneRowId}`,
      );
      const frame1 = page.locator("iframe").first().contentFrame();
      await expect(frame1.getByText("Alpha")).toBeVisible({
        timeout: LONG_WAIT,
      });
      const grid1Box = await frame1
        .locator("[data-tile-id] .ag-root-wrapper")
        .first()
        .boundingBox();
      expect(grid1Box).not.toBeNull();
      expect(grid1Box!.height).toBeLessThan(200);
      await expect(
        frame1.locator("[data-tile-id] .ag-paging-panel:not(.ag-hidden)"),
      ).toHaveCount(0);

      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${largeId}`,
      );
      const frame2 = page.locator("iframe").first().contentFrame();
      await expect(frame2.getByText("Row 1")).toBeVisible({
        timeout: LONG_WAIT,
      });
      const grid2Box = await frame2
        .locator("[data-tile-id] .ag-root-wrapper")
        .first()
        .boundingBox();
      expect(grid2Box).not.toBeNull();
      expect(Math.round(grid2Box!.height)).toBeLessThanOrEqual(422);
      expect(Math.round(grid2Box!.height)).toBeGreaterThanOrEqual(416);
      await expect(
        frame2.locator("[data-tile-id] .ag-paging-panel:not(.ag-hidden)"),
      ).toBeVisible({ timeout: MEDIUM_WAIT });

      await page.goto(
        `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${chartId}`,
      );
      const frame3 = page.locator("iframe").first().contentFrame();
      await expect(frame3.locator(".recharts-bar").first()).toBeVisible({
        timeout: LONG_WAIT,
      });
      const chartBox = await frame3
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

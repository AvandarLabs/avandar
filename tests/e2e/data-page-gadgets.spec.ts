import { chromium } from "@playwright/test";
import {
  getGadgetLabels,
  getGadgetMarkValues,
  toCurrentGadgetConfig,
} from "./dataPageGadgetParityTestHelpers";
import { exerciseGadgetChartSetup } from "./dataPageGadgetSetupTestHelpers";
import {
  signInAtPath,
  withDataPageContext,
} from "./dataPagePublicLinkTestHelpers";
/** Checks live page gadgets against their existing dashboard renderers. */
import { expect, test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { createDataPageWithDataVizBlock } from "./helpers/createDataPageWithDataVizBlock";
import { VIZ_TYPE_CASES } from "./helpers/dataVizTypeCases";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { openDevDataPage } from "./helpers/openDevDataPage";
import { installPluginThroughWizard } from "./helpers/pluginFlow";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";

test("charts show the same numbers as the dashboard", async ({
  page,
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: workspaceSlug,
  });
  const ids: string[] = [];
  const blocks = VIZ_TYPE_CASES.map((vizCase) => {
    return {
      id: crypto.randomUUID(),
      type: "gadget",
      kind: "chart",
      name: vizCase.vizType,
      settings: {
        query: { sql: vizCase.sql },
        columns: {
          keyedBy: "columnName",
          vizConfig: toCurrentGadgetConfig(vizCase.vizConfig),
        },
      },
    };
  });
  try {
    const pluginSql =
      "SELECT DATE '2024-01-01' + CAST(day_offset AS INTEGER) AS onset_date FROM range(0, 21) AS t(day_offset)";
    const pluginConfig = {
      vizType: "plugin" as const,
      pluginId: "avandar.epidemiology",
      pluginVizId: "epicurve",
      columnSettings: { dateColumn: "onset_date" },
      settings: { interval: "epiWeek" },
    };
    const firstCase = VIZ_TYPE_CASES[0]!;
    const dashboardId = await createDataPageWithDataVizBlock({
      admin,
      workspaceId,
      ownerEmail: primaryUser.email,
      rawSql: firstCase.sql,
      vizConfig: firstCase.vizConfig,
      additionalBlocks: VIZ_TYPE_CASES.slice(1).map(({ sql, vizConfig }) => {
        return {
          rawSql: sql,
          vizConfig,
        };
      }),
    });
    ids.push(dashboardId);
    const pluginId = await createDataPageWithDataVizBlock({
      admin,
      workspaceId,
      ownerEmail: primaryUser.email,
      rawSql: pluginSql,
      vizConfig: pluginConfig,
    });
    ids.push(pluginId);
    await openDevDataPage(page, { e2eWorkerDb, blocks });
    const actual: string[][] = [];
    const marks: number[][] = [];
    for (const [index, vizCase] of VIZ_TYPE_CASES.entries()) {
      const tile = page.locator(`[data-tile-id="${blocks[index]!.id}"]`);
      await expect(tile.locator(vizCase.visibleSelector).first()).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      marks.push(
        await getGadgetMarkValues({ scope: tile, type: vizCase.vizType }),
      );
      actual.push(
        await getGadgetLabels({
          scope: tile,
          table: vizCase.vizType === "table",
        }),
      );
    }
    const dashboard = await page.context().newPage();
    await dashboard.goto(`/${workspaceSlug}/dashboards/edit/${dashboardId}`);
    for (const [index, vizCase] of VIZ_TYPE_CASES.entries()) {
      const tile = dashboard
        .locator("iframe")
        .first()
        .contentFrame()
        .locator("[data-tile-id]")
        .nth(index);
      await expect(tile.locator(vizCase.visibleSelector).first()).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      const expectedMarks = await getGadgetMarkValues({
        scope: tile,
        type: vizCase.vizType,
      });
      expect(marks[index]).toHaveLength(expectedMarks.length);
      expectedMarks.forEach((value, mark) => {
        expect(marks[index]![mark], vizCase.vizType).toBeCloseTo(value, 2);
      });
      expect(actual[index], vizCase.vizType).toEqual(
        await getGadgetLabels({
          scope: tile,
          table: vizCase.vizType === "table",
        }),
      );
    }
    await dashboard.close();
    const settings = await page.context().newPage();
    await installPluginThroughWizard(settings, {
      workspaceSlug,
      pluginName: "Epidemiology",
    });
    const pluginPage = await page.context().newPage();
    await openDevDataPage(pluginPage, {
      e2eWorkerDb,
      authenticatedTab: settings,
      blocks: [
        {
          id: crypto.randomUUID(),
          type: "gadget",
          kind: "chart",
          name: "Epicurve",
          settings: {
            query: { sql: pluginSql },
            columns: { keyedBy: "columnName", vizConfig: pluginConfig },
          },
        },
      ],
    });
    const pluginChart = pluginPage.getByRole("region", { name: "Epicurve" });
    await expect(
      pluginChart.locator(".recharts-bar-rectangle path"),
    ).toHaveCount(4, { timeout: MEDIUM_WAIT });
    const pluginLabels = await getGadgetLabels({
      scope: pluginChart,
      table: false,
    });
    const pluginHeights = await getGadgetMarkValues({
      scope: pluginChart,
      type: "plugin",
    });
    const pluginDashboard = await page.context().newPage();
    await pluginDashboard.goto(`/${workspaceSlug}/dashboards/edit/${pluginId}`);
    const pluginTile = pluginDashboard
      .locator("iframe")
      .first()
      .contentFrame()
      .locator("[data-tile-id]");
    await expect(
      pluginTile.locator(".recharts-bar-rectangle path"),
    ).toHaveCount(4, { timeout: MEDIUM_WAIT });
    expect(await getGadgetLabels({ scope: pluginTile, table: false })).toEqual(
      pluginLabels,
    );
    const dashboardHeights = await getGadgetMarkValues({
      scope: pluginTile,
      type: "plugin",
    });
    dashboardHeights.forEach((height, index) => {
      return expect(pluginHeights[index]).toBeCloseTo(height, 2);
    });
  } finally {
    await admin
      .from("plugin_installations")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("plugin_id", "avandar.epidemiology")
      .throwOnError();
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

test("mouse and keyboard chart setup show the county totals and a number shows its unit", async ({
  browser,
  browserName,
  e2eWorkerDb,
}, testInfo) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: workspaceSlug,
  });
  const baseURL = testInfo.project.use.baseURL;
  // WebKit uses a persistent profile to store Parquet. Importing the CSV is a
  // fixture.
  const fixtureBrowser =
    browserName === "webkit"
      ? await chromium.launch({ headless: true })
      : browser;
  let datasetId: string | undefined;
  try {
    await withDataPageContext({
      browser: fixtureBrowser,
      baseURL,
      run: async (context) => {
        const page = await context.newPage();
        await signInAtPath({
          page,
          path: `/${workspaceSlug}`,
          user: primaryUser,
        });
        await importDatasetViaUi({
          page,
          workspaceSlug,
          filePath: "tests/data/gadget-cases.csv",
          expectedRowCount: 4,
          onDatasetCreated: (id) => {
            datasetId = id;
          },
        });
      },
    });
    await withDataPageContext({
      browser,
      baseURL,
      run: async (context) => {
        const page = await context.newPage();
        await openDevDataPage(page, {
          e2eWorkerDb,
          blocks: [
            {
              type: "gadget",
              id: crypto.randomUUID(),
              kind: "number",
              name: "Total cases",
              settings: {
                query: { sql: "SELECT 15 AS cases" },
                unit: "cases",
                unitPosition: "after",
              },
            },
            { type: "paragraph", id: crypto.randomUUID(), content: [] },
            { type: "paragraph", id: crypto.randomUUID(), content: [] },
          ],
        });
        await exerciseGadgetChartSetup({ page, browserName });
      },
    });
  } finally {
    if (fixtureBrowser !== browser) {
      await fixtureBrowser.close();
    }
    if (datasetId) {
      await deleteDatasetFixture({ admin, datasetId, workspaceId });
    }
  }
});

test("explains deleted data and a map restricted to another member", async ({
  page,
  e2eWorkerDb,
  e2eViewerMembership,
}) => {
  const { admin, workspaceId } = e2eViewerMembership;
  const mapId = await seedAvaMap({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    name: "Restricted map",
  });
  try {
    await admin
      .from("maps")
      .update({ is_restricted: true })
      .eq("id", mapId)
      .throwOnError();
    await openDevDataPage(page, {
      e2eWorkerDb: { ...e2eWorkerDb, primaryUser: e2eWorkerDb.secondaryUser },
      blocks: [
        {
          type: "gadget",
          id: crypto.randomUUID(),
          kind: "chart",
          settings: {
            query: {
              sql: 'SELECT * FROM "00000000-0000-4000-8000-000000000099"',
            },
            columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
          },
        },
        {
          type: "gadget",
          id: crypto.randomUUID(),
          kind: "map",
          settings: {
            mapId,
            view: { type: "saved" },
            showLegend: true,
            isInteractive: true,
          },
        },
      ],
    });
    await expect(
      page.getByText("The data behind this was deleted."),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(
      page.getByText(
        "You don't have access to this map. Ask its owner to share it with you.",
      ),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
  } finally {
    await deleteMapsByIds({ admin, mapIds: [mapId] });
  }
});

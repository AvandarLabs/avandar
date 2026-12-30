/** Checks live page gadgets against their existing dashboard renderers. */
import { expect, test } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { chromium } from "@playwright/test";
import { signInAtPath, withDataPageContext } from "./dataPagePublicLinkTestHelpers";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { importDatasetViaUi } from "./helpers/importDatasetViaUi";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { createDataPageWithDataVizBlock } from "./helpers/createDataPageWithDataVizBlock";
import { VIZ_TYPE_CASES } from "./helpers/dataVizTypeCases";
import { installPluginThroughWizard } from "./helpers/pluginFlow";
import { openDevDataPage } from "./helpers/openDevDataPage";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { createSupabaseAdminClient, getWorkspaceIdBySlug } from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { SeededVizConfig } from "./helpers/createDataPageWithDataVizBlock";
import type { Locator, Page } from "@playwright/test";

function _currentConfig(config: SeededVizConfig): object {
  switch (config.vizType) {
    case "bar":
      return { vizType: config.vizType, xAxisKey: config.xAxisKey, series: [{ renderAs: "bar", key: config.yAxisKey }], withLegend: config.withLegend };
    case "line":
    case "area":
      return { vizType: config.vizType, xAxisKey: config.xAxisKey, series: [{ renderAs: config.vizType, key: config.yAxisKey, curveType: config.curveType, ...(config.vizType === "area" ? { fillOpacity: 0.6 } : {}) }], withLegend: config.withLegend, ...(config.vizType === "area" ? { layout: "default" } : {}) };
    case "scatter":
      return { vizType: config.vizType, series: [{ xKey: config.xAxisKey, key: config.yAxisKey }] };
    case "bubble":
      return { vizType: config.vizType, series: [{ xKey: config.xAxisKey, key: config.yAxisKey, sizeKey: config.sizeKey }] };
    case "radar":
      return { vizType: config.vizType, nameKey: config.nameKey, series: [{ key: config.valueKey }], withLegend: true };
    default:
      return config;
  }
}

async function _tabTo(control: Locator, tabKey: string): Promise<void> {
  await expect(control).toBeVisible();
  const page = control.page();
  for (let step = 0; step < 40; step += 1) {
    if (await control.evaluate(element => element === document.activeElement)) return;
    await page.keyboard.press(tabKey);
  }
  await expect(control).toBeFocused();
}

async function _labels(scope: Locator, table: boolean): Promise<string[]> {
  if (table) {
    await expect(scope.getByRole("columnheader").first()).toContainText("Admin2");
    await expect(scope.getByRole("columnheader").last()).toContainText("daily_new_cases");
    await expect(scope.getByRole("gridcell").last()).toHaveText("5");
  }
  const labels = await scope.locator(table ? '[role="columnheader"], [role="gridcell"]' : "svg text").allTextContents();
  if (!table) labels.push(...await scope.locator(".recharts-bar-rectangle [aria-label]").evaluateAll((elements) => elements.map((element) => element.getAttribute("aria-label") ?? "")));
  return table ? labels : labels.sort();
}

/** Ratios preserve chart values across the editor and dashboard plot sizes. */
async function _markValues(scope: Locator, type: SeededVizConfig["vizType"]): Promise<number[]> {
  const selector = {
    line: ".recharts-line-curve",
    area: ".recharts-area-curve",
    scatter: ".recharts-scatter-symbol path",
    bubble: ".recharts-scatter-symbol path",
    radar: ".recharts-radar-polygon path",
    funnel: ".recharts-funnel-trapezoid path",
    plugin: ".recharts-bar-rectangle path",
    bar: "", pie: "", table: "",
  }[type];
  if (!selector) return [];
  const marks = scope.locator(selector);
  await expect(marks.first()).toBeVisible();
  return marks.evaluateAll((paths, kind) => {
    function fractions(values: number[]): number[] {
      const minimum = Math.min(...values);
      const span = Math.max(...values) - minimum;
      return values.map(value => span ? (value - minimum) / span : 0);
    }
    if (kind === "plugin" || kind === "funnel") {
      const values = paths.map(path => Number(path.getAttribute(kind === "plugin" ? "height" : "width")));
      return values.map(value => value / Math.max(...values));
    }
    if (kind === "scatter" || kind === "bubble") {
      const points = paths.map(path => ({
        x: Number(path.getAttribute("cx")), y: Number(path.getAttribute("cy")),
        size: Number(path.getAttribute("z")),
      })).sort((a, b) => a.x - b.x);
      return [...fractions(points.map(p => p.x)), ...fractions(points.map(p => p.y)), ...points.map(p => p.size)];
    }
    // The last coordinate pair of each curve command is a plotted observation.
    const segments = (paths[0]?.getAttribute("d") ?? "").match(/[MLC][^MLCZ]+/gi) ?? [];
    const coordinates = segments.map(segment => segment.slice(1).trim().split(/[ ,]+/).map(Number).slice(-2));
    const ys = coordinates.map(point => point[1]!);
    if (kind === "radar") return [...fractions(coordinates.map(point => point[0]!)), ...fractions(ys)];
    const axis = paths[0]?.closest("svg")?.querySelector("clipPath rect");
    const top = Number(axis?.getAttribute("y"));
    const height = Number(paths[0]?.getAttribute("height"));
    return ys.map(y => (y - top) / height);
  }, type);
}

test("charts show the same numbers as the dashboard", async ({ page, e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: workspaceSlug });
  const ids: string[] = [];
  const blocks = VIZ_TYPE_CASES.map((vizCase) => ({
    id: crypto.randomUUID(), type: "gadget", kind: "chart", name: vizCase.vizType,
    settings: { query: { sql: vizCase.sql }, columns: { keyedBy: "columnName", vizConfig: _currentConfig(vizCase.vizConfig) } },
  }));
  try {
    const pluginSql = "SELECT DATE '2024-01-01' + CAST(day_offset AS INTEGER) AS onset_date FROM range(0, 21) AS t(day_offset)";
    const pluginConfig = { vizType: "plugin" as const, pluginId: "avandar.epidemiology", pluginVizId: "epicurve", columnSettings: { dateColumn: "onset_date" }, settings: { interval: "epiWeek" } };
    const firstCase = VIZ_TYPE_CASES[0]!;
    const dashboardId = await createDataPageWithDataVizBlock({
      admin, workspaceId, ownerEmail: primaryUser.email,
      rawSql: firstCase.sql, vizConfig: firstCase.vizConfig,
      additionalBlocks: VIZ_TYPE_CASES.slice(1).map(({ sql, vizConfig }) => ({ rawSql: sql, vizConfig })),
    });
    ids.push(dashboardId);
    const pluginId = await createDataPageWithDataVizBlock({ admin, workspaceId, ownerEmail: primaryUser.email, rawSql: pluginSql, vizConfig: pluginConfig });
    ids.push(pluginId);
    await openDevDataPage(page, { e2eWorkerDb, blocks });
    const actual: string[][] = [];
    const marks: number[][] = [];
    for (const [index, vizCase] of VIZ_TYPE_CASES.entries()) {
      const tile = page.locator(`[data-tile-id="${blocks[index]!.id}"]`);
      await expect(tile.locator(vizCase.visibleSelector).first()).toBeVisible({ timeout: MEDIUM_WAIT });
      marks.push(await _markValues(tile, vizCase.vizType));
      actual.push(await _labels(tile, vizCase.vizType === "table"));
    }
    const dashboard = await page.context().newPage();
    await dashboard.goto(`/${workspaceSlug}/dashboards/edit/${dashboardId}`);
    for (const [index, vizCase] of VIZ_TYPE_CASES.entries()) {
      const tile = dashboard.locator("iframe").first().contentFrame().locator("[data-tile-id]").nth(index);
      await expect(tile.locator(vizCase.visibleSelector).first()).toBeVisible({ timeout: MEDIUM_WAIT });
      const expectedMarks = await _markValues(tile, vizCase.vizType);
      expect(marks[index]).toHaveLength(expectedMarks.length);
      for (const [mark, value] of expectedMarks.entries()) {
        expect(marks[index]![mark], vizCase.vizType).toBeCloseTo(value, 2);
      }
      expect(actual[index], vizCase.vizType).toEqual(await _labels(tile, vizCase.vizType === "table"));
    }
    await dashboard.close();
    const settings = await page.context().newPage();
    await installPluginThroughWizard(settings, { workspaceSlug, pluginName: "Epidemiology" });
    const pluginPage = await page.context().newPage();
    await openDevDataPage(pluginPage, { e2eWorkerDb, authenticatedTab: settings, blocks: [{
      id: crypto.randomUUID(), type: "gadget", kind: "chart", name: "Epicurve",
      settings: { query: { sql: pluginSql }, columns: { keyedBy: "columnName", vizConfig: pluginConfig } },
    }] });
    const pluginChart = pluginPage.getByRole("region", { name: "Epicurve" });
    await expect(pluginChart.locator(".recharts-bar-rectangle path")).toHaveCount(4, { timeout: MEDIUM_WAIT });
    const pluginLabels = await _labels(pluginChart, false);
    const pluginHeights = await _markValues(pluginChart, "plugin");
    const pluginDashboard = await page.context().newPage();
    await pluginDashboard.goto(`/${workspaceSlug}/dashboards/edit/${pluginId}`);
    const pluginTile = pluginDashboard.locator("iframe").first().contentFrame().locator("[data-tile-id]");
    await expect(pluginTile.locator(".recharts-bar-rectangle path")).toHaveCount(4, { timeout: MEDIUM_WAIT });
    expect(await _labels(pluginTile, false)).toEqual(pluginLabels);
    const dashboardHeights = await _markValues(pluginTile, "plugin");
    dashboardHeights.forEach((height, index) => expect(pluginHeights[index]).toBeCloseTo(height, 2));
  } finally {
    await admin.from("plugin_installations").delete().eq("workspace_id", workspaceId).eq("plugin_id", "avandar.epidemiology").throwOnError();
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});


async function _exerciseChartSetup(page: Page, browserName: string): Promise<void> {
  await expect(page.getByRole("region", { name: "Total cases" })).toContainText("15 cases");
  const editor = page.getByLabel("Page content");
  await editor.locator(":scope > p").first().click();
  await page.keyboard.type("/");
  await page.getByRole("option", { name: "Chart", exact: true }).click();
  await page.getByRole("combobox", { name: "From" }).click();
  await page.getByRole("option", { name: /gadget.cases/i }).click();
  await page.getByRole("button", { name: "cases by month" }).click();
  await page.getByRole("button", { name: "Edit chart" }).click();
  await page.getByRole("combobox", { name: "By", exact: true }).click();
  await page.getByRole("option", { name: "county", exact: true }).click();
  await editor.locator(":scope > p").last().click();
  const mouseChart = page.getByRole("region", { name: /cases by county/i });
  await expect(mouseChart.getByRole("img", { name: "Alameda, cases: 5" })).toBeVisible();
  await expect(mouseChart.getByRole("img", { name: "Orange, cases: 10" })).toBeVisible();
  await page.keyboard.type("/chart");
  await page.keyboard.press("Enter");
  const from = page.getByRole("combobox", { name: "From" });
  await expect(from).toBeVisible();
  // macOS WebKit uses Option+Tab to include buttons in keyboard navigation.
  const tabKey = process.platform === "darwin" && browserName === "webkit" ? "Alt+Tab" : "Tab";
  await _tabTo(from, tabKey);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const suggestion = page.getByRole("button", { name: "cases by month" });
  await expect(suggestion).toBeVisible({ timeout: MEDIUM_WAIT });
  await _tabTo(suggestion, tabKey);
  await page.keyboard.press("Enter");
  const monthlyChart = page.getByRole("region", { name: /cases by month/i });
  await _tabTo(monthlyChart.getByRole("button", { name: "Edit chart" }), tabKey);
  await page.keyboard.press("Enter");
  const by = page.getByRole("combobox", { name: "By", exact: true });
  await expect(by).toBeVisible();
  await _tabTo(by, tabKey);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(by).toHaveValue("county");
  await page.keyboard.press("Escape");
  const chart = page.getByRole("region", { name: /cases by county/i }).last();
  await expect(page.getByRole("region", { name: /cases by county/i })).toHaveCount(2);
  await expect(chart).toBeVisible();
  await expect(chart.locator(".recharts-bar-rectangle path")).toHaveCount(2, { timeout: MEDIUM_WAIT });
  await expect(chart.getByRole("img", { name: "Alameda, cases: 5" })).toBeVisible();
  await expect(chart.getByRole("img", { name: "Orange, cases: 10" })).toBeVisible();
}

test("mouse and keyboard chart setup show the county totals and a number shows its unit", async ({ browser, browserName, e2eWorkerDb }, testInfo) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: workspaceSlug });
  const baseURL = testInfo.project.use.baseURL;
  // WebKit uses a persistent profile to store Parquet. Importing the CSV is a fixture.
  const fixtureBrowser = browserName === "webkit" ? await chromium.launch({ headless: true }) : browser;
  let datasetId: string | undefined;
  try {
    await withDataPageContext({ browser: fixtureBrowser, baseURL, run: async (context) => {
      const page = await context.newPage();
      await signInAtPath({ page, path: `/${workspaceSlug}`, user: primaryUser });
      await importDatasetViaUi({
        page, workspaceSlug, filePath: "tests/data/gadget-cases.csv", expectedRowCount: 4,
        onDatasetCreated: id => { datasetId = id; },
      });
    } });
    await withDataPageContext({ browser, baseURL, run: async (context) => {
      const page = await context.newPage();
      await openDevDataPage(page, { e2eWorkerDb, blocks: [{ type: "gadget", id: crypto.randomUUID(), kind: "number", name: "Total cases", settings: { query: { sql: "SELECT 15 AS cases" }, unit: "cases", unitPosition: "after" } }, { type: "paragraph", id: crypto.randomUUID(), content: [] }, { type: "paragraph", id: crypto.randomUUID(), content: [] }] });
      await _exerciseChartSetup(page, browserName);
    } });
  } finally {
    if (fixtureBrowser !== browser) await fixtureBrowser.close();
    if (datasetId) await deleteDatasetFixture({ admin, datasetId, workspaceId });
  }
});

test("explains deleted data and a map restricted to another member", async ({ page, e2eWorkerDb, e2eViewerMembership }) => {
  const { admin, workspaceId } = e2eViewerMembership;
  const mapId = await seedAvaMap({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, name: "Restricted map" });
  try {
    await admin.from("maps").update({ is_restricted: true }).eq("id", mapId).throwOnError();
    await openDevDataPage(page, { e2eWorkerDb: { ...e2eWorkerDb, primaryUser: e2eWorkerDb.secondaryUser }, blocks: [
      { type: "gadget", id: crypto.randomUUID(), kind: "chart", settings: { query: { sql: 'SELECT * FROM "00000000-0000-4000-8000-000000000099"' }, columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } } } },
      { type: "gadget", id: crypto.randomUUID(), kind: "map", settings: { mapId, view: { type: "saved" }, showLegend: true, isInteractive: true } },
    ] });
    await expect(page.getByText("The data behind this was deleted.")).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(page.getByText("You don't have access to this map. Ask its owner to share it with you.")).toBeVisible({ timeout: MEDIUM_WAIT });
  } finally {
    await deleteMapsByIds({ admin, mapIds: [mapId] });
  }
});

import { expect } from "./fixtures/e2e.fixture";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import {
  getPageFilterBlock,
  PAGE_FILTER_BLOCK_IDS,
} from "./helpers/pageFilters/pageFilterBlocksHelpers";
import {
  addCountyFilter,
  chooseCounty,
} from "./helpers/pageFilters/pageFilterControlsHelpers";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import { ROWS } from "./readerScenarioFixtures";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import type { Browser, Locator, Page } from "@playwright/test";

function _total(county: string): string {
  return String(
    ROWS.filter((row) => {
      return row.county === county;
    }).reduce((sum, row) => {
      return sum + row.cases;
    }, 0),
  );
}

async function _checkReaderResetAndReload({
  editor,
  path,
}: Readonly<{
  editor: Page;
  path: string;
}>): Promise<void> {
  const reader = await editor.context().newPage();
  await reader.goto(path);
  const total = getPageFilterBlock({ page: reader, name: "total" });
  await expect(total.getByText(_total("Kern"), { exact: true })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await reader.getByRole("button", { name: "county, Kern" }).click();
  await reader.getByRole("option", { name: "Alpine", exact: true }).click();
  await chooseCounty({ page: reader, county: "Kern" });
  await expect(total.getByText(_total("Alpine"), { exact: true })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await reader.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(total.getByText(_total("Kern"), { exact: true })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await reader.getByRole("button", { name: "county, Kern" }).click();
  await reader.getByRole("option", { name: "Alpine", exact: true }).click();
  await chooseCounty({ page: reader, county: "Kern" });
  await expect(total.getByText(_total("Alpine"), { exact: true })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await reader.reload();
  await expect(total.getByText(_total("Kern"), { exact: true })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
}

async function _testFilterDefaults({
  editor,
  devPage,
  e2eWorkerDb,
}: Readonly<{
  editor: Page;
  devPage: DevDataPage;
  e2eWorkerDb: E2EWorkerDb;
}>): Promise<void> {
  await addCountyFilter(editor);
  await chooseCounty({ page: editor, county: "Kern" });
  const document = await devPage.read();
  expect(document.filters).toMatchObject([{ defaults: ["Kern"] }]);
  document.blocks = document.blocks.filter((block) => {
    return "id" in block && block.id === PAGE_FILTER_BLOCK_IDS.total;
  });
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: e2eWorkerDb.workspaceSlug,
  });
  const id = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    document,
  });
  try {
    await _checkReaderResetAndReload({
      editor,
      path: `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`,
    });
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
}

/** Checks that readers can reset filters to their saved defaults. */
export async function verifyReaderFilterDefaults(
  options: Readonly<{
    browser: Browser;
    baseURL: string | undefined;
    e2eWorkerDb: E2EWorkerDb;
    withPage: ReturnType<typeof setUpPageFilterSuite>["withPage"];
  }>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, withPage } = options;
  await withPage({
    browser,
    baseURL,
    e2eWorkerDb,
    run: (editor, devPage) => {
      return _testFilterDefaults({ editor, devPage, e2eWorkerDb });
    },
  });
}

async function _countChipRows(bar: Locator): Promise<number> {
  return bar.locator("[data-filter-chip]").evaluateAll((chips) => {
    const tops = chips.map((chip) => {
      return chip.getBoundingClientRect().top;
    });
    return new Set(tops).size;
  });
}

async function _checkLinkedChart({
  editor,
  path,
}: Readonly<{
  editor: Page;
  path: string;
}>): Promise<void> {
  const page = await editor.context().newPage();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("https://example.org/**", async (route) => {
    await route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aLsAAAAASUVORK5CYII=",
        "base64",
      ),
    });
  });
  await page.goto(`${path}?tile=${PAGE_FILTER_BLOCK_IDS.beds}`);
  const chart = getPageFilterBlock({ page, name: "beds" });
  await expect(chart.getByText("Beds by county")).toBeInViewport({
    timeout: MEDIUM_WAIT,
  });
  await expect(chart).toBeFocused();
  const bar = page.getByRole("group", { name: "Page filters" });
  expect(await _countChipRows(bar)).toBe(2);
  await expect(async () => {
    const chartBox = (await chart.boundingBox())!;
    const barBox = (await bar.boundingBox())!;
    expect(
      Math.abs(chartBox.y - barBox.y - barBox.height - 16),
    ).toBeLessThanOrEqual(1);
  }).toPass({ timeout: MEDIUM_WAIT });
  const other = await editor.context().newPage();
  await other.goto(`${path}?tile=missing-block`);
  await expect(
    other.getByRole("heading", { name: "Test page" }),
  ).toBeInViewport({ timeout: MEDIUM_WAIT });
}

function _prepareChartLinkDocument(
  document: Awaited<ReturnType<DevDataPage["read"]>>,
): void {
  const county = document.filters[0]!;
  document.filters = Array.from({ length: 4 }, (_, index) => {
    return {
      ...county,
      id: crypto.randomUUID(),
      label: `County ${index + 1} ${"x".repeat(30)}`,
    };
  });
  document.blocks.unshift({
    type: "image",
    id: "link-picture",
    picture: { url: "https://example.org/image.png" },
    alt: "A picture",
  });
}

async function _testChartLink({
  editor,
  devPage,
  e2eWorkerDb,
}: Readonly<{
  editor: Page;
  devPage: DevDataPage;
  e2eWorkerDb: E2EWorkerDb;
}>): Promise<void> {
  await addCountyFilter(editor);
  await chooseCounty({ page: editor, county: "Kern" });
  const document = await devPage.read();
  _prepareChartLinkDocument(document);
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: e2eWorkerDb.workspaceSlug,
  });
  const id = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    document,
  });
  try {
    await _checkLinkedChart({
      editor,
      path: `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`,
    });
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
}

/** Checks that a chart link focuses its tile below the filters. */
export async function verifyReaderChartLink(
  options: Readonly<{
    browser: Browser;
    baseURL: string | undefined;
    e2eWorkerDb: E2EWorkerDb;
    withPage: ReturnType<typeof setUpPageFilterSuite>["withPage"];
  }>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, withPage } = options;
  await withPage({
    browser,
    baseURL,
    e2eWorkerDb,
    run: (editor, devPage) => {
      return _testChartLink({ editor, devPage, e2eWorkerDb });
    },
  });
}

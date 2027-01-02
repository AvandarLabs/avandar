import { expect } from "./fixtures/e2e.fixture";
import { makeLine } from "./helpers/dataPageCanvasHelpers";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { dragBlock, getPointIn } from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import {
  getPageFilterBlock,
  PAGE_FILTER_BLOCK_IDS,
} from "./helpers/pageFilters/pageFilterBlocksHelpers";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import { choosePageView } from "./readerScenarioFixtures";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import type { Locator, Page, Browser, BrowserContext } from "@playwright/test";

async function _tabTo({
  page,
  target,
  browserName,
}: Readonly<{
  page: Page;
  target: Locator;
  browserName: string;
}>): Promise<void> {
  for (let index = 0; index < 80; index += 1) {
    if (
      await target.evaluate((element) => {
        return element === document.activeElement;
      })
    ) {
      return;
    }
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  }
  throw new Error("Could not reach the control by keyboard");
}

async function _checkEditAddress({
  phone,
  mouse,
  path,
}: Readonly<{
  phone: BrowserContext;
  mouse: BrowserContext;
  path: string;
}>): Promise<void> {
  const phonePage = await phone.newPage();
  await phonePage.goto(path);
  await expect(phonePage.getByRole("article")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await expect(
    phonePage.getByText("Open this page on a computer to edit it."),
  ).toBeVisible();
  const mousePage = await mouse.newPage();
  await mousePage.goto(path);
  await expect(mousePage.getByLabel("Page content")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
}

type TouchContext = {
  editor: Page;
  devPage: DevDataPage;
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
};

async function _checkTouchRoute({
  editor,
  devPage,
  browser,
  baseURL,
  e2eWorkerDb,
}: Readonly<TouchContext>): Promise<void> {
  const document = await devPage.read();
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
  const storageState = await editor.context().storageState();
  const phone = await browser.newContext({
    baseURL,
    storageState,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    screen: { width: 390, height: 844 },
  });
  const mouse = await browser.newContext({
    baseURL,
    storageState,
    viewport: { width: 390, height: 844 },
    screen: { width: 390, height: 844 },
  });
  try {
    const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`;
    await _checkEditAddress({ phone, mouse, path });
  } finally {
    await phone.close();
    await mouse.close();
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
}

/** Checks which view opens for touch and mouse input. */
export async function verifyReaderTouchRoute(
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
      return _checkTouchRoute({
        editor,
        devPage,
        browser,
        baseURL,
        e2eWorkerDb,
      });
    },
  });
}

type VerifyPhoneChartControlsOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  browserName: string;
  withPage: ReturnType<typeof setUpPageFilterSuite>["withPage"];
  input: "keyboard" | "pointer";
};

type PhoneInteraction = Pick<
  VerifyPhoneChartControlsOptions,
  "input" | "browserName"
> & { page: Page };

async function _openEditorWithCharts({
  editor,
  sourcePage,
  e2eWorkerDb,
}: Readonly<{
  editor: Page;
  sourcePage: DevDataPage;
  e2eWorkerDb: E2EWorkerDb;
}>): Promise<Page> {
  const document = await sourcePage.read();
  const shares = document.blocks.find((block) => {
    return "id" in block && block.id === PAGE_FILTER_BLOCK_IDS.shares;
  });
  const months = document.blocks.find((block) => {
    return "id" in block && block.id === PAGE_FILTER_BLOCK_IDS.months;
  });
  if (!shares || !months) {
    throw new Error("Missing chart fixtures");
  }
  const page = await editor.context().newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDevDataPage(page, {
    e2eWorkerDb,
    authenticatedTab: editor,
    blocks: [
      makeLine({ id: "before-charts", text: "Before the charts" }),
      {
        type: "row",
        id: "preview-row",
        columns: [
          { id: "preview-column-1", width: 600, blocks: [shares] },
          { id: "preview-column-2", width: 600, blocks: [months] },
        ],
      },
      makeLine({ id: "after-charts", text: "After the charts" }),
    ],
  });
  return page;
}

async function _enterPhonePreview({
  page,
  input,
  browserName,
}: Readonly<PhoneInteraction>): Promise<Locator> {
  const chart = getPageFilterBlock({ page, name: "shares" });
  await chart.scrollIntoViewIfNeeded();
  await expect(chart).toBeInViewport();
  if (input === "pointer") {
    await choosePageView(page, "phone");
  } else {
    await _tabTo({
      page,
      target: page.getByRole("radio", { name: "Edit", exact: true }),
      browserName,
    });
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
  }
  return chart;
}

async function _expectStackedCharts(page: Page): Promise<void> {
  const frame = page.getByRole("region", { name: "Phone view" });
  await expect(frame).toBeVisible({ timeout: MEDIUM_WAIT });
  const first = frame.locator(
    `[data-tile-id="${PAGE_FILTER_BLOCK_IDS.shares}"]`,
  );
  const second = frame.locator(
    `[data-tile-id="${PAGE_FILTER_BLOCK_IDS.months}"]`,
  );
  await expect(first).toBeInViewport();
  await expect(second).toBeVisible();
  const firstBox = await first.boundingBox();
  const secondBox = await second.boundingBox();
  expect(firstBox).not.toBeNull();
  expect(secondBox).not.toBeNull();
  expect(Math.abs(firstBox!.x - secondBox!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(firstBox!.width - secondBox!.width)).toBeLessThanOrEqual(1);
  expect(secondBox!.y).toBeGreaterThanOrEqual(
    firstBox!.y + firstBox!.height - 1,
  );
}

async function _returnToEditor({
  page,
  input,
  browserName,
  chart,
}: Readonly<PhoneInteraction & { chart: Locator }>): Promise<void> {
  const back = page.getByRole("button", { name: "Back to editing" });
  if (input === "pointer") {
    await back.click();
  } else {
    await _tabTo({ page, target: back, browserName });
    await page.keyboard.press("Enter");
  }
  await expect(chart).toBeInViewport();
}

/** Checks chart placement when switching views by keyboard or pointer. */
export async function verifyPhoneChartControls(
  options: Readonly<VerifyPhoneChartControlsOptions>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, browserName, withPage, input } =
    options;
  await withPage({
    browser,
    baseURL,
    e2eWorkerDb,
    run: async (editor, sourcePage) => {
      const page = await _openEditorWithCharts({
        editor,
        sourcePage,
        e2eWorkerDb,
      });
      const interaction = { page, input, browserName };
      const chart = await _enterPhonePreview(interaction);
      await _expectStackedCharts(page);
      await _returnToEditor({ ...interaction, chart });
    },
  });
}

async function _openEditorWithNumbers({
  editor,
  sourcePage,
  e2eWorkerDb,
}: Readonly<{
  editor: Page;
  sourcePage: DevDataPage;
  e2eWorkerDb: E2EWorkerDb;
}>): Promise<{ page: Page; devPage: DevDataPage }> {
  const source = await sourcePage.read();
  const number = source.blocks.find((block) => {
    return block.type === "gadget" && block.kind === "number";
  });
  if (!number || number.type !== "gadget") {
    throw new Error("Missing live number fixture");
  }
  const page = await editor.context().newPage();
  await page.setViewportSize({ width: 500, height: 900 });
  const devPage = await openDevDataPage(page, {
    e2eWorkerDb,
    authenticatedTab: editor,
    blocks: [
      {
        type: "row",
        id: "numbers",
        columns: [0, 1, 2].map((index) => {
          return {
            id: `number-column-${index}`,
            width: 400,
            blocks: [{ ...number, id: `number-${index}` }],
          };
        }),
      },
      makeLine({ id: "move-me", text: "Move this paragraph" }),
    ],
  });
  return { page, devPage };
}

async function _verifyNumberDrop({
  page,
  devPage,
}: Readonly<{ page: Page; devPage: DevDataPage }>): Promise<void> {
  const first = await page.locator('[data-tile-id="number-0"]').boundingBox();
  const second = await page.locator('[data-tile-id="number-1"]').boundingBox();
  const third = page.locator('[data-tile-id="number-2"]');
  expect(Math.abs(first!.y - second!.y)).toBeLessThanOrEqual(1);
  expect((await third.boundingBox())!.y).toBeGreaterThan(first!.y);
  await dragBlock(page, {
    block: page.locator('[data-tile-id="move-me"]'),
    getTarget: () => {
      return getPointIn(third, { x: 0.5, y: 0.8 });
    },
  });
  const stored = await devPage.read();
  const row = stored.blocks.find((block) => {
    return block.type === "row" && block.id === "numbers";
  });
  expect(
    row?.type === "row" &&
      row.columns[2]!.blocks.some((block) => {
        return "id" in block && block.id === "move-me";
      }),
  ).toBe(true);
}

/** Checks dropping a paragraph into a stacked number column. */
export async function verifyPhoneNumberColumnDrop(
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
    run: async (editor, sourcePage) => {
      const opened = await _openEditorWithNumbers({
        editor,
        sourcePage,
        e2eWorkerDb,
      });
      await _verifyNumberDrop(opened);
    },
  });
}

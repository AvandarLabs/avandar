import { expect } from "./fixtures/e2e.fixture";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import { ROWS, makeFullReaderDocument } from "./readerScenarioFixtures";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import type { Browser, Page } from "@playwright/test";

type VerifyPhoneReaderLayoutOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  withPage: ReturnType<typeof setUpPageFilterSuite>["withPage"];
  language: "ar" | undefined;
};

async function _makePhoneFixture({
  editor,
  devPage,
}: Readonly<{
  editor: Page;
  devPage: DevDataPage;
}>): Promise<DataPageDocument.T> {
  const liveDocument = await devPage.read();
  const number = liveDocument.blocks.find((block) => {
    return block.type === "gadget" && block.kind === "number";
  });
  if (!number || number.type !== "gadget") {
    throw new Error("Missing live number fixture");
  }
  const fixtureDocument = await makeFullReaderDocument(editor, number);
  const row = fixtureDocument.blocks.find((block) => {
    return block.type === "row" && block.id === "row-four";
  });
  if (!row || row.type !== "row") {
    throw new Error("Missing four-number row");
  }
  fixtureDocument.blocks.push({
    type: "paragraph",
    id: "arabic-paragraph",
    content: [{ type: "text", text: "هذا نص باللغة العربية" }],
  });
  fixtureDocument.blocks.push({
    ...structuredClone(row),
    id: "row-three",
    columns: row.columns.slice(0, 3).map((column, index) => {
      return {
        ...column,
        id: `column-three-${index}`,
        width: 400,
        blocks: column.blocks.map((block) => {
          return {
            ...block,
            id: `number-three-${index}`,
          };
        }),
      };
    }),
  });
  return fixtureDocument;
}

async function _openPhoneDraft({
  editor,
  path,
}: Readonly<{ editor: Page; path: string }>): Promise<Page> {
  const page = await editor.context().newPage();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.route("https://example.org/**", async (route) => {
    await route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aLsAAAAASUVORK5CYII=",
        "base64",
      ),
    });
  });
  await page.goto(path);
  return page;
}

async function _expectNoOverflow(page: Page): Promise<void> {
  const article = page.getByRole("article");
  await expect(article).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(
    article
      .getByText(
        String(
          ROWS.reduce((sum, record) => {
            return sum + record.cases;
          }, 0),
        ),
      )
      .first(),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  expect(
    await page.evaluate(() => {
      return document.documentElement.scrollWidth;
    }),
  ).toBe(
    await page.evaluate(() => {
      return document.documentElement.clientWidth;
    }),
  );
  const overflowing = await article
    .locator("[data-tile-id]:visible")
    .evaluateAll((elements) => {
      return elements
        .filter((element) => {
          return (
            !element.querySelector("table") &&
            element.scrollWidth > element.clientWidth
          );
        })
        .map((element) => {
          return element.getAttribute("data-tile-id");
        });
    });
  expect(overflowing).toEqual([]);
}

async function _expectPhoneNumberPairs({
  page,
  language,
}: Readonly<{ page: Page; language: "ar" | undefined }>): Promise<void> {
  const boxes = await Promise.all(
    [1, 2, 3, 4].map(async (index) => {
      return page
        .locator(`[data-tile-id="gadget-four-${index}"]`)
        .boundingBox();
    }),
  );
  expect(boxes.every(Boolean)).toBe(true);
  expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(boxes[2]!.y - boxes[3]!.y)).toBeLessThanOrEqual(1);
  expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y);
  if (language === "ar") {
    expect(boxes[0]!.x).toBeGreaterThan(boxes[1]!.x);
  }
}

async function _expectReadingOrder({
  page,
  fixtureDocument,
}: Readonly<{
  page: Page;
  fixtureDocument: DataPageDocument.T;
}>): Promise<void> {
  const orderedIds = fixtureDocument.blocks.flatMap((block) => {
    return "id" in block ? [block.id] : [];
  });
  const positions = await Promise.all(
    orderedIds.map(async (blockId) => {
      return page
        .locator(`[data-tile-id="${blockId}"]:visible`)
        .first()
        .boundingBox();
    }),
  );
  const tops = positions
    .filter((position) => {
      return position !== null;
    })
    .map((position) => {
      return position.y;
    });
  expect(tops).toEqual(
    [...tops].sort((a, b) => {
      return a - b;
    }),
  );
}

async function _expectPhoneCanvasAndDirection({
  page,
  language,
}: Readonly<{ page: Page; language: "ar" | undefined }>): Promise<void> {
  const canvasFirst = await page
    .locator('[data-tile-id="gadget-canvas-map"]:visible')
    .boundingBox();
  const canvasSecond = await page
    .locator('[data-tile-id="canvas-text"]:visible')
    .boundingBox();
  expect(canvasFirst!.y).toBeLessThan(canvasSecond!.y);
  if (!language) {
    const alignment = await page
      .locator('[data-tile-id="arabic-paragraph"]:visible')
      .evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return {
          textRight: range.getBoundingClientRect().right,
          blockRight: element.getBoundingClientRect().right,
        };
      });
    expect(
      Math.abs(alignment.textRight - alignment.blockRight),
    ).toBeLessThanOrEqual(1);
  }
}

async function _expectFinalNumberWidth(page: Page): Promise<void> {
  const third = await page
    .locator('[data-tile-id="number-three-2"]')
    .boundingBox();
  const rowBox = await page.locator('[data-tile-id="row-three"]').boundingBox();
  expect(third).not.toBeNull();
  expect(rowBox).not.toBeNull();
  expect(Math.abs(third!.width - rowBox!.width)).toBeLessThanOrEqual(1);
}

type LayoutCheck = Pick<
  VerifyPhoneReaderLayoutOptions,
  "e2eWorkerDb" | "language"
> & {
  editor: Page;
  devPage: DevDataPage;
};

async function _checkPhoneLayout({
  editor,
  devPage,
  e2eWorkerDb,
  language,
}: Readonly<LayoutCheck>): Promise<void> {
  const fixtureDocument = await _makePhoneFixture({ editor, devPage });
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: e2eWorkerDb.workspaceSlug,
  });
  const id = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    document: fixtureDocument,
  });
  try {
    const page = await _openPhoneDraft({
      editor,
      path: `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`,
    });
    await _expectNoOverflow(page);
    await _expectPhoneNumberPairs({ page, language });
    await _expectReadingOrder({ page, fixtureDocument });
    await _expectPhoneCanvasAndDirection({ page, language });
    await _expectFinalNumberWidth(page);
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
}

/** Checks block widths and number order in the phone reader. */
export async function verifyPhoneReaderLayout(
  options: Readonly<VerifyPhoneReaderLayoutOptions>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, withPage, language } = options;
  await withPage({
    browser,
    baseURL,
    e2eWorkerDb,
    language,
    hasTouch: true,
    run: (editor, devPage) => {
      return _checkPhoneLayout({ editor, devPage, e2eWorkerDb, language });
    },
  });
}

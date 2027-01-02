import { match } from "ts-pattern";
import { expect } from "./fixtures/e2e.fixture";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import {
  captureEditorBlocks,
  compareReaderBlocks,
} from "./readerDesktopParityPictures";
import {
  ROWS,
  makeFullReaderDocument,
  choosePageView,
} from "./readerScenarioFixtures";
import {
  expectCanvasPicture,
  expectDistinctSurfaces,
} from "./readerScreenshotChecks";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import type { Page, Browser, TestInfo } from "@playwright/test";

function _clearFilterDefaults(
  inputFilter: DataPageDocument.Filter,
): DataPageDocument.Filter {
  return match(inputFilter)
    .with({ mode: "select_single" }, { mode: "select_multi" }, (filter) => {
      return { ...filter, defaults: [] };
    })
    .with({ mode: "contains" }, (filter) => {
      return { ...filter, default: "" };
    })
    .with({ mode: "date_range" }, (filter) => {
      const { start: _start, end: _end, ...empty } = filter;
      return empty;
    })
    .exhaustive();
}

function _clearBlockFilterDefaults(
  blocks: readonly DataPageDocument.Block[],
): void {
  blocks.forEach((block) => {
    if (block.type === "gadget" && block.ownFilters) {
      block.ownFilters = block.ownFilters.map(_clearFilterDefaults);
    } else if (block.type === "row") {
      block.columns.forEach((column) => {
        return _clearBlockFilterDefaults(column.blocks);
      });
    } else if (block.type === "canvas") {
      block.items.forEach((item) => {
        return _clearBlockFilterDefaults(item.blocks);
      });
    } else if (block.type === "container") {
      _clearBlockFilterDefaults(block.blocks);
    }
  });
}

async function _gapMidpoint({
  page,
  first,
  second,
}: Readonly<{ page: Page; first: string; second: string }>): Promise<number> {
  const a = await page
    .locator(`[data-tile-id="${first}"]:visible`)
    .first()
    .boundingBox();
  const b = await page
    .locator(`[data-tile-id="${second}"]:visible`)
    .first()
    .boundingBox();
  if (!a || !b) {
    throw new Error("Missing row columns");
  }
  return a.x < b.x ? (a.x + a.width + b.x) / 2 : (b.x + b.width + a.x) / 2;
}

type VerifyDesktopReaderParityOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  withPage: ReturnType<typeof setUpPageFilterSuite>["withPage"];
  width: "narrow" | "standard" | "full";
  language: "ar" | undefined;
  testInfo: TestInfo;
};

function _addSurfaceFixtures(fixtureDocument: DataPageDocument.T): void {
  (["subtle", "neutral"] as const).forEach((surface) => {
    fixtureDocument.blocks.push({
      type: "container",
      id: `surface-${surface}`,
      surface,
      blocks: [
        {
          type: "paragraph",
          id: `surface-text-${surface}`,
          content: [{ type: "text", text: `${surface} surface` }],
        },
      ],
    });
  });
}

function _addDesktopBlocks({
  fixtureDocument,
  number,
  canvas,
}: Readonly<{
  fixtureDocument: DataPageDocument.T;
  number: DataPageDocument.GadgetBlock;
  canvas: DataPageDocument.CanvasBlock;
}>): void {
  fixtureDocument.blocks.push({
    type: "row",
    id: "row-aligned",
    wide: true,
    columns: [300, 900].map((columnWidth, index) => {
      return {
        id: `aligned-column-${index}`,
        width: columnWidth,
        blocks: [{ ...number, id: `aligned-number-${index}` }],
      };
    }),
  });
  canvas.items.push({
    id: "picture-item",
    x: 100,
    y: 80,
    width: 300,
    height: 180,
    blocks: [
      {
        type: "image",
        id: "canvas-picture",
        picture: { url: "https://example.org/image.png" },
        alt: "Canvas picture",
      },
    ],
  });
}

async function _makeDesktopFixture({
  editor,
  devPage,
  width,
}: Readonly<{
  editor: Page;
  devPage: DevDataPage;
  width: VerifyDesktopReaderParityOptions["width"];
}>): Promise<DataPageDocument.T> {
  await editor.setViewportSize({ width: 1440, height: 900 });
  const liveDocument = await devPage.read();
  const number = liveDocument.blocks.find((block) => {
    return block.type === "gadget" && block.kind === "number";
  });
  if (!number || number.type !== "gadget") {
    throw new Error("Missing live number fixture");
  }
  const fixtureDocument = await makeFullReaderDocument(editor, number);
  fixtureDocument.style.width = width;
  fixtureDocument.filters = fixtureDocument.filters.map(_clearFilterDefaults);
  _clearBlockFilterDefaults(fixtureDocument.blocks);
  const urlPicture = fixtureDocument.blocks.find((block) => {
    return block.type === "image" && block.id === "image-url";
  });
  if (!urlPicture || urlPicture.type !== "image") {
    throw new Error("Missing URL picture fixture");
  }
  urlPicture.alt = "A clinic";
  const four = fixtureDocument.blocks.find((block) => {
    return block.type === "row" && block.id === "row-four";
  });
  const canvas = fixtureDocument.blocks.find((block) => {
    return block.type === "canvas" && block.id === "canvas-1";
  });
  if (!four || four.type !== "row" || !canvas || canvas.type !== "canvas") {
    throw new Error("Missing layout fixture");
  }
  _addDesktopBlocks({ fixtureDocument, number, canvas });
  _addSurfaceFixtures(fixtureDocument);
  return fixtureDocument;
}

async function _openDesktopEditor({
  editor,
  path,
}: Readonly<{ editor: Page; path: string }>): Promise<Page> {
  const page = await editor.context().newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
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
  await expect(page.locator(".ProseMirror")).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  return page;
}

async function _expectDesktopLayout(page: Page): Promise<void> {
  expect(
    Math.abs(
      (await _gapMidpoint({
        page,
        first: "column-four-1",
        second: "column-four-2",
      })) -
        (await _gapMidpoint({
          page,
          first: "aligned-column-0",
          second: "aligned-column-1",
        })),
    ),
  ).toBeLessThanOrEqual(1);
  await expectDistinctSurfaces(page);
  await expectCanvasPicture(page);
}

async function _captureReadOnlyEditor(page: Page) {
  const editorRoot = page.locator(".ProseMirror");
  const previousReadOnly = await editorRoot.getAttribute("aria-readonly");
  await editorRoot.evaluate((element) => {
    return element.setAttribute("aria-readonly", "true");
  });
  await expect(
    page
      .getByText(
        String(
          ROWS.reduce((sum, record) => {
            return sum + record.cases;
          }, 0),
        ),
      )
      .first(),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  await page.evaluate(async () => {
    return document.fonts.ready;
  });
  await page.mouse.move(0, 0);
  const capture = await captureEditorBlocks(page);
  await editorRoot.evaluate((element, previous) => {
    if (previous === null) {
      element.removeAttribute("aria-readonly");
    } else {
      element.setAttribute("aria-readonly", previous);
    }
  }, previousReadOnly);
  return capture;
}

async function _openReaderForComparison(page: Page): Promise<void> {
  await choosePageView(page, "reader");
  const article = page.getByRole("article");
  await expect(article).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(
    article
      .getByText(
        String(
          ROWS.reduce((sum, row) => {
            return sum + row.cases;
          }, 0),
        ),
      )
      .first(),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  await page.evaluate(async () => {
    return document.fonts.ready;
  });
  await page.mouse.move(0, 0);
}

type DesktopComparison = Pick<
  VerifyDesktopReaderParityOptions,
  "e2eWorkerDb" | "width" | "testInfo"
> & {
  editor: Page;
  devPage: DevDataPage;
};

async function _compareDesktopLayouts({
  editor,
  devPage,
  width,
  e2eWorkerDb,
  testInfo,
}: Readonly<DesktopComparison>): Promise<void> {
  const fixtureDocument = await _makeDesktopFixture({ editor, devPage, width });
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
    const page = await _openDesktopEditor({
      editor,
      path: `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`,
    });
    await _expectDesktopLayout(page);
    const capturedEditor = await _captureReadOnlyEditor(page);
    await _openReaderForComparison(page);
    await _expectDesktopLayout(page);
    await compareReaderBlocks({ page, editor: capturedEditor, testInfo });
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
}

/** Compares desktop reader blocks with their editor equivalents. */
export async function verifyDesktopReaderParity(
  options: Readonly<VerifyDesktopReaderParityOptions>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, withPage, width, language, testInfo } =
    options;
  await withPage({
    browser,
    baseURL,
    e2eWorkerDb,
    language,
    deviceScaleFactor: 1,
    numberOnly: true,
    run: (editor, devPage) => {
      return _compareDesktopLayouts({
        editor,
        devPage,
        width,
        e2eWorkerDb,
        testInfo,
      });
    },
  });
}

import { expect, test } from "../fixtures/e2e.fixture";
import { openDevDataPage } from "./openDevDataPage";
import { LONG_WAIT } from "./timeouts";
import type { E2EWorkerDb } from "../fixtures/e2e.fixture";
import type { Locator, Page } from "@playwright/test";

/** What the save status says when another tab stored a newer version. */
export const STALE_STATUS =
  "Not saved. This page was changed somewhere else. Copy anything you want to keep, then reload. Reloading loses your unsaved changes.";

/** One language and chat state to measure the toolbar in. */
export type ToolbarCell = {
  name: string;
  language?: "ar" | "fr" | "sw";
  isChatOpen: boolean;

  /** The tallest the toolbar may be in stale: one line short of another. */
  maxStaleHeight: number;
  labels: {
    saved: string;
    saving: string;
    undo: string;
    redo: string;
    chat: string;
  };
};

const ENGLISH_LABELS = {
  saved: "Saved in this browser",
  saving: "Saving...",
  undo: "Undo",
  redo: "Redo",
  chat: "Chat",
};

/** English with chat closed and open, then Arabic, French and Swahili. */
export const TOOLBAR_CELLS: readonly ToolbarCell[] = [
  {
    name: "en-chat-closed",
    isChatOpen: false,
    maxStaleHeight: 80,
    labels: ENGLISH_LABELS,
  },
  {
    name: "en-chat-open",
    isChatOpen: true,
    maxStaleHeight: 80,
    labels: ENGLISH_LABELS,
  },
  {
    name: "ar-chat-open",
    language: "ar",
    isChatOpen: true,
    maxStaleHeight: 60,
    labels: {
      saved: "تم الحفظ في هذا المتصفح",
      saving: "جارٍ الحفظ...",
      undo: "تراجع",
      redo: "إعادة",
      chat: "محادثة",
    },
  },
  {
    name: "fr-chat-open",
    language: "fr",
    isChatOpen: true,
    maxStaleHeight: 100,
    labels: {
      saved: "Enregistré dans ce navigateur",
      saving: "Enregistrement...",
      undo: "Annuler",
      redo: "Rétablir",
      chat: "Chat",
    },
  },
  {
    name: "sw-chat-open",
    language: "sw",
    isChatOpen: true,
    maxStaleHeight: 100,
    labels: {
      saved: "Imehifadhiwa katika kivinjari hiki",
      saving: "Inahifadhi...",
      undo: "Futa",
      redo: "Rudia",
      chat: "Mazungumzo",
    },
  },
];

type Box = { x: number; y: number; width: number; height: number };

type ToolbarParts = {
  status: Locator;
  toolbar: Locator;
  title: Locator;
  undo: Locator;
  redo: Locator;
  chat: Locator;
};

/** How many pixels two boxes share from top to bottom. */
function _getVerticalOverlap(options: { first: Box; second: Box }): number {
  const { first, second } = options;
  return (
    Math.min(first.y + first.height, second.y + second.height) -
    Math.max(first.y, second.y)
  );
}

async function _getBox(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`No box for ${locator.toString()}`);
  }
  return box;
}

/** Whether any part of the element, or of anything inside it, is cut off. */
async function _isClipped(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    return [element, ...element.querySelectorAll("*")].some((part) => {
      return (
        part.scrollWidth > part.clientWidth + 1 ||
        part.scrollHeight > part.clientHeight + 1
      );
    });
  });
}

/** Tells the open page's storage that another tab saved after this one. */
async function _storeNewerRevision(page: Page): Promise<void> {
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => {
      return name.startsWith("avandar:dev-data-page:");
    });
    if (!key) {
      throw new Error("No stored development page");
    }
    const stored = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(
      key,
      JSON.stringify({ ...stored, revision: stored.revision + 1 }),
    );
  });
}

/** The toolbar is the nearest box around the save status with the title. */
function _getToolbarParts(options: {
  page: Page;
  cell: ToolbarCell;
}): ToolbarParts {
  const { page, cell } = options;
  const { labels } = cell;
  const status = page.locator("p[role='status']");
  const toolbar = status.locator("xpath=ancestor::*[.//h2][1]");
  return {
    status,
    toolbar,
    title: toolbar.locator("h2"),
    undo: toolbar.getByRole("button", { name: labels.undo, exact: true }),
    redo: toolbar.getByRole("button", { name: labels.redo, exact: true }),
    chat: toolbar.locator("button[aria-pressed]", { hasText: labels.chat }),
  };
}

async function _openPage(options: {
  page: Page;
  e2eWorkerDb: E2EWorkerDb;
  cell: ToolbarCell;
  parts: ToolbarParts;
}): Promise<void> {
  const { page, e2eWorkerDb, cell, parts } = options;
  await openDevDataPage(page, {
    e2eWorkerDb,
    language: cell.language,
    blocks: [
      {
        type: "paragraph",
        id: "00000000-0000-4000-8000-000000000001",
        content: [{ type: "text", text: "Hello" }],
      },
    ],
  });
  if (!cell.language) {
    await expect(parts.title).toHaveText("Page");
  }
  await expect(
    parts.chat,
    "The Chat toggle must be in the toolbar for this check",
  ).toBeVisible();
  if (cell.isChatOpen) {
    await parts.chat.click();
    await expect(parts.chat).toHaveAttribute("aria-pressed", "true");
  }
}

/** Saves one edit, then makes the next one meet a newer stored revision. */
async function _reachStale(options: {
  page: Page;
  cell: ToolbarCell;
  parts: ToolbarParts;
}): Promise<number> {
  const { page, cell, parts } = options;
  const { labels } = cell;
  await page.getByText("Hello", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" world");
  await expect(parts.status).toHaveText(labels.saved, { timeout: LONG_WAIT });
  const savedHeight = (await _getBox(parts.toolbar)).height;
  await _storeNewerRevision(page);
  await page.keyboard.type("!");
  await expect
    .poll(
      async () => {
        const text = (await parts.status.textContent()) ?? "";
        return [labels.saved, labels.saving, ""].includes(text)
          ? text
          : "stale";
      },
      { timeout: LONG_WAIT },
    )
    .toBe("stale");
  if (!cell.language) {
    await expect(parts.status).toHaveText(STALE_STATUS);
  }
  await expect(parts.status).toBeVisible();
  return savedHeight;
}

/** Records the toolbar's size and a picture of it, for the run's report. */
async function _record(options: {
  page: Page;
  cell: ToolbarCell;
  parts: ToolbarParts;
  savedHeight: number;
}): Promise<void> {
  const { page, cell, parts, savedHeight } = options;
  const measured = {
    viewport: page.viewportSize(),
    savedHeight,
    staleHeight: (await _getBox(parts.toolbar)).height,
    status: await parts.status.textContent(),
  };
  console.log(`toolbar ${cell.name}: ${JSON.stringify(measured)}`);
  test.info().annotations.push({
    type: "toolbar",
    description: JSON.stringify(measured),
  });
  await page.screenshot({
    path: test.info().outputPath(`stale-${cell.name}.png`),
  });
}

async function _expectOneRow(options: {
  page: Page;
  cell: ToolbarCell;
  parts: ToolbarParts;
  savedHeight: number;
}): Promise<void> {
  const { page, cell, parts, savedHeight } = options;
  const { title, status, undo, redo, chat, toolbar } = parts;
  const [titleBox, statusBox, undoBox, redoBox, chatBox, toolbarBox] =
    await Promise.all([
      _getBox(title),
      _getBox(status),
      _getBox(undo),
      _getBox(redo),
      _getBox(chat),
      _getBox(toolbar),
    ]);
  const viewportWidth = page.viewportSize()!.width;
  const sharedRows: Array<[first: Box, second: Box]> = [
    [titleBox, statusBox],
    [titleBox, chatBox],
    [statusBox, undoBox],
    [statusBox, redoBox],
  ];
  sharedRows.forEach(([first, second]) => {
    expect(_getVerticalOverlap({ first, second })).toBeGreaterThan(0);
  });
  expect(chatBox.x).toBeGreaterThanOrEqual(0);
  expect(chatBox.x + chatBox.width).toBeLessThanOrEqual(viewportWidth);
  expect(await _isClipped(chat)).toBe(false);
  expect(await _isClipped(status)).toBe(false);
  expect(toolbarBox.height).toBeLessThan(cell.maxStaleHeight);
  expect(savedHeight).toBeLessThan(45);
}

/**
 * Opens the development page at 1440x720, brings its save status to the
 * stale message, and checks that the title, the status, Undo, Redo and Chat
 * share one toolbar row with nothing cut off.
 */
export async function expectToolbarOnOneRowWhenStale(options: {
  page: Page;
  e2eWorkerDb: E2EWorkerDb;
  cell: ToolbarCell;
}): Promise<void> {
  const { page, e2eWorkerDb, cell } = options;
  await page.setViewportSize({ width: 1440, height: 720 });
  const parts = _getToolbarParts({ page, cell });
  await _openPage({ page, e2eWorkerDb, cell, parts });
  const savedHeight = await _reachStale({ page, cell, parts });
  await _record({ page, cell, parts, savedHeight });
  await _expectOneRow({ page, cell, parts, savedHeight });
}

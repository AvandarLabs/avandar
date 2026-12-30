import { expect, test } from "../fixtures/e2e.fixture";
import { openDevDataPage } from "./openDevDataPage";
import { LONG_WAIT } from "./timeouts";
import type { E2EWorkerDb } from "../fixtures/e2e.fixture";
import type { Locator, Page } from "@playwright/test";

/** One language and chat state to measure the toolbar in. */
export type ToolbarCell = {
  name: string;
  language?: "ar" | "fr" | "sw";
  isChatOpen: boolean;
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
  saving: "Saving",
  undo: "Undo",
  redo: "Redo",
  chat: "Chat",
};

/** English with chat closed and open, then Arabic, French and Swahili. */
export const TOOLBAR_CELLS: readonly ToolbarCell[] = [
  {
    name: "en-chat-closed",
    isChatOpen: false,
    labels: ENGLISH_LABELS,
  },
  {
    name: "en-chat-open",
    isChatOpen: true,
    labels: ENGLISH_LABELS,
  },
  {
    name: "ar-chat-open",
    language: "ar",
    isChatOpen: true,
    labels: {
      saved: "تم الحفظ في هذا المتصفح",
      saving: "جارٍ الحفظ",
      undo: "تراجع",
      redo: "إعادة",
      chat: "محادثة",
    },
  },
  {
    name: "fr-chat-open",
    language: "fr",
    isChatOpen: true,
    labels: {
      saved: "Enregistré dans ce navigateur",
      saving: "Enregistrement",
      undo: "Annuler",
      redo: "Rétablir",
      chat: "Chat",
    },
  },
  {
    name: "sw-chat-open",
    language: "sw",
    isChatOpen: true,
    labels: {
      saved: "Imehifadhiwa katika kivinjari hiki",
      saving: "Inahifadhi",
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
  const title = page.locator("main h2").first();
  const toolbar = title.locator(
    "xpath=ancestor::*[.//button[@aria-pressed]][1]",
  );
  const status = toolbar.getByText(labels.saved, { exact: true });
  return {
    status,
    toolbar,
    title,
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
  const band = page.getByRole("alert");
  await expect(band).toBeVisible({ timeout: LONG_WAIT });
  if (!cell.language) {
    await expect(band).toContainText("Someone else changed this page");
  }
  await expect(parts.status).toBeHidden();
  return savedHeight;
}

/** Records the toolbar size and status text for the run report. */
async function _record(options: {
  page: Page;
  cell: ToolbarCell;
  parts: ToolbarParts;
  savedHeight: number;
}): Promise<void> {
  const { page, parts, savedHeight } = options;
  const measured = {
    viewport: page.viewportSize(),
    savedHeight,
    staleHeight: (await _getBox(parts.toolbar)).height,
    status: await page.getByRole("alert").textContent(),
  };
  test.info().annotations.push({
    type: "toolbar",
    description: JSON.stringify(measured),
  });
}

/** Each box lies inside the toolbar, give or take a pixel on every side. */
function _expectInsideToolbar(options: {
  boxes: readonly Box[];
  toolbarBox: Box;
}): void {
  const { boxes, toolbarBox } = options;
  boxes.forEach((box) => {
    expect(box.x).toBeGreaterThanOrEqual(toolbarBox.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(
      toolbarBox.x + toolbarBox.width + 1,
    );
    expect(box.y).toBeGreaterThanOrEqual(toolbarBox.y - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(
      toolbarBox.y + toolbarBox.height + 1,
    );
  });
}

async function _expectOneRow(options: {
  parts: ToolbarParts;
  savedHeight: number;
  stale: boolean;
}): Promise<void> {
  const { parts, savedHeight, stale } = options;
  const { title, status, undo, redo, chat, toolbar } = parts;
  const [titleBox, undoBox, redoBox, chatBox, toolbarBox] = await Promise.all([
    _getBox(title),
    _getBox(undo),
    _getBox(redo),
    _getBox(chat),
    _getBox(toolbar),
  ]);
  const sharedRows: Array<[first: Box, second: Box]> = [
    [titleBox, chatBox],
    [titleBox, undoBox],
    [titleBox, redoBox],
  ];
  sharedRows.forEach(([first, second]) => {
    expect(_getVerticalOverlap({ first, second })).toBeGreaterThan(0);
  });
  expect(await _isClipped(chat)).toBe(false);
  const statusBoxes: Box[] = [];
  if (!stale) {
    const statusBox = await _getBox(status);
    expect(
      _getVerticalOverlap({ first: titleBox, second: statusBox }),
    ).toBeGreaterThan(0);
    expect(await _isClipped(status)).toBe(false);
    statusBoxes.push(statusBox);
  }
  _expectInsideToolbar({
    boxes: [titleBox, ...statusBoxes, undoBox, redoBox, chatBox],
    toolbarBox,
  });
  expect(
    await toolbar.evaluate((element) => {
      return element.scrollWidth > element.clientWidth + 1;
    }),
  ).toBe(false);
  expect(toolbarBox.height).toBeCloseTo(savedHeight, 0);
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
  const initialHeight = (await _getBox(parts.toolbar)).height;
  await _expectOneRow({ parts, savedHeight: initialHeight, stale: false });
  const savedHeight = await _reachStale({ page, cell, parts });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await _record({ page, cell, parts, savedHeight });
  await _expectOneRow({ parts, savedHeight, stale: true });
}

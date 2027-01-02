import { expect } from "./fixtures/e2e.fixture";
import {
  AREA,
  createCanvasPage,
  makeLine,
  narrowCanvasPage,
} from "./helpers/dataPageCanvasHelpers";
import { dragBlock, getPointIn } from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { Page } from "@playwright/test";

type CanvasPage = ReturnType<typeof createCanvasPage>;
type Bounds = { x: number; y: number; width: number; height: number };
type Placement = {
  areaBox: Bounds;
  itemBox: Bounds;
  pointer: { x: number; y: number };
  added: Awaited<ReturnType<CanvasPage["getItems"]>>[number];
  direction: string;
};

function _expectCanvasItemAtPoint({
  areaBox,
  itemBox,
  pointer,
  added,
  direction,
}: Readonly<Placement>): void {
  const expectedX =
    direction === "rtl"
      ? areaBox.x + (areaBox.width * (1200 - added.x - added.width)) / 1200
      : areaBox.x + (areaBox.width * added.x) / 1200;
  expect(Math.abs(itemBox.x - expectedX)).toBeLessThanOrEqual(1);
  expect(Math.abs(itemBox.y - (areaBox.y + added.y))).toBeLessThanOrEqual(1);
  expect(
    Math.abs(itemBox.width - (areaBox.width * added.width) / 1200),
  ).toBeLessThanOrEqual(1);
  expect(pointer.x).toBeGreaterThanOrEqual(itemBox.x);
  expect(pointer.x).toBeLessThanOrEqual(itemBox.x + itemBox.width);
  expect(pointer.y).toBeGreaterThanOrEqual(itemBox.y);
  expect(pointer.y).toBeLessThanOrEqual(itemBox.y + itemBox.height);
}

async function _findDroppedItem(canvas: CanvasPage) {
  const items = await canvas.getItems();
  expect(items).toHaveLength(AREA.items.length + 1);
  const added = items.find((item) => {
    return item.blocks.some((block) => {
      return "id" in block && block.id === "after";
    });
  });
  expect(added).toBeDefined();
  return added!;
}

async function _expectWideCanvasDrop({
  page,
  canvas,
}: Readonly<{
  page: Page;
  canvas: CanvasPage;
}>): Promise<void> {
  const area = canvas.getBlock("area");
  const direction = await area.evaluate((element) => {
    return getComputedStyle(element).direction;
  });
  let pointer: { x: number; y: number } | undefined;
  await dragBlock(page, {
    block: canvas.getBlock("after"),
    gripName: direction === "rtl" ? "تحريك وخيارات" : "Move and options",
    getTarget: async () => {
      pointer = await getPointIn(area, {
        x: direction === "rtl" ? 0.35 : 0.65,
        y: 0.85,
      });
      return pointer;
    },
  });
  const added = await _findDroppedItem(canvas);
  const [areaBox, itemBox] = await Promise.all([
    area.boundingBox(),
    canvas.getBlock(added.id).boundingBox(),
  ]);
  expect(areaBox).not.toBeNull();
  expect(itemBox).not.toBeNull();
  expect(pointer).toBeDefined();
  _expectCanvasItemAtPoint({
    areaBox: areaBox!,
    itemBox: itemBox!,
    pointer: pointer!,
    added,
    direction,
  });
}

async function _exerciseStackedCanvasControls({
  canvas,
  page,
}: Readonly<{ canvas: CanvasPage; page: Page }>): Promise<void> {
  await canvas.selectByEdge("note");
  await page.keyboard.press("ArrowDown");
  expect(await canvas.getItem("note")).toMatchObject({ x: 60, y: 40 });
  await canvas.selectByEdge("note");
  await page.keyboard.press("Shift+F10");
  const menu = page.getByRole("menu", { name: "Block options" });
  await expect(
    menu.getByRole("menuitem", { name: "Take off the canvas area" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Wider", exact: true }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("menuitem", { name: "Bring forward" }),
  ).toHaveCount(0);
}

/** Checks wide and stacked canvas drop placement. */
export async function verifyStackedCanvasDrop(
  options: Readonly<{
    page: Page;
    e2eWorkerDb: E2EWorkerDb;
  }>,
): Promise<void> {
  const { page, e2eWorkerDb } = options;
  const devPage = await openDevDataPage(page, {
    e2eWorkerDb,
    blocks: [
      makeLine({ id: "before", text: "Before" }),
      AREA,
      makeLine({ id: "after", text: "After" }),
    ],
  });
  const canvas = createCanvasPage({ page, devPage });
  const area = canvas.getBlock("area");
  await _expectWideCanvasDrop({ page, canvas });
  await page.keyboard.press("ControlOrMeta+z");
  await narrowCanvasPage({ page, area });
  await dragBlock(page, {
    block: canvas.getBlock("after"),
    getTarget: () => {
      return getPointIn(area, { x: 0.3, y: 0.25 });
    },
  });
  const blocks = (await devPage.read()).blocks;
  expect(
    blocks.map((block) => {
      return "id" in block ? block.id : "unknown";
    }),
  ).toEqual(["before", "after", "area"]);
  expect(await canvas.getItems()).toHaveLength(AREA.items.length);
  await _exerciseStackedCanvasControls({ canvas, page });
}

/** Checks canvas drop placement in a right-to-left page. */
export async function verifyArabicCanvasDrop(
  options: Readonly<{
    page: Page;
    e2eWorkerDb: E2EWorkerDb;
  }>,
): Promise<void> {
  const { page, e2eWorkerDb } = options;
  const devPage = await openDevDataPage(page, {
    e2eWorkerDb,
    language: "ar",
    blocks: [
      makeLine({ id: "before", text: "Before" }),
      AREA,
      makeLine({ id: "after", text: "After" }),
    ],
  });
  const canvas = createCanvasPage({ page, devPage });
  await expect(canvas.getBlock("area")).toHaveCSS("direction", "rtl");
  await _expectWideCanvasDrop({ page, canvas });
}

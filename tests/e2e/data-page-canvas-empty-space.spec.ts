import { prop } from "@avandar/utils";
import { expect, test } from "./fixtures/e2e.fixture";
import {
  AREA,
  createCanvasPage,
  makeLine,
  narrowCanvasPage,
} from "./helpers/dataPageCanvasHelpers";
import { getPointIn, makeSampleGadgets } from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { Page } from "@playwright/test";

type CanvasItem = DataPageDocument.CanvasItem;

/** Opens a page that starts with an area of two maps, one above the other. */
async function _openTwoMapArea(
  options: Parameters<typeof openDevDataPage>[1] & { page: Page },
): Promise<DevDataPage> {
  const { page, ...pageOptions } = options;
  const [first, second] = makeSampleGadgets(["map", "other"]);
  const box = { x: 24, width: 400, height: 160 };
  return await openDevDataPage(page, {
    ...pageOptions,
    blocks: [
      {
        type: "canvas",
        id: "area",
        height: 400,
        items: [
          { ...box, id: "top", y: 24, blocks: [first!] },
          { ...box, id: "low", y: 200, blocks: [second!] },
        ],
      },
      makeLine({ id: "below", text: "Below" }),
    ],
  });
}

test.describe("Data page: empty space of a canvas area", () => {
  const [map, number] = makeSampleGadgets(["map", "number"]);
  const mapItem = { id: "first", x: 24, y: 24, width: 560, height: 300 };
  const layouts = {
    "a map alone": [{ ...mapItem, blocks: [map!] }],
    "a number on a map": [
      { ...mapItem, blocks: [map!] },
      { id: "on", x: 400, y: 60, width: 200, height: 100, blocks: [number!] },
    ],
  };
  const points = [
    { x: 0.85, y: 0.3 },
    { x: 0.3, y: 0.03 },
    { x: 0.2, y: 0.9 },
    { x: 0.93, y: 0.25 },
  ];

  Object.entries(layouts).forEach(([name, items]) => {
    test(`a click on empty space beside ${name} moves nothing and adds nothing`, async ({
      page,
      e2eWorkerDb,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        blocks: [
          makeLine({ id: "above", text: "Above" }),
          { type: "canvas", id: "area", height: 400, items },
        ],
      });
      const canvas = createCanvasPage({ page, devPage });
      const getMapInset = async () => {
        const item = (await canvas.getBlock("first").boundingBox())!;
        const drawing = (await canvas.getBlock("map").boundingBox())!;
        return { x: drawing.x - item.x, y: drawing.y - item.y };
      };
      const describeItems = (stored: readonly CanvasItem[]) => {
        return stored.map(({ blocks, ...box }) => {
          return { ...box, blocks: blocks.map(prop("id")) };
        });
      };
      const inset = await getMapInset();
      await canvas.getBlock("above").click();
      await points.reduce(async (previousPoint, point) => {
        await previousPoint;
        const { x, y } = await getPointIn(canvas.getBlock("area"), point);
        await page.mouse.click(x, y);
        const moved = await getMapInset();
        expect(Math.abs(moved.x - inset.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(moved.y - inset.y)).toBeLessThanOrEqual(1);
        await page.keyboard.type("Hi");
        expect(describeItems(await canvas.getItems())).toEqual(
          describeItems(items),
        );
      }, Promise.resolve());
    });
  });

  test("a press on empty space of an area closes the add menu", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [makeLine({ id: "above", text: "Above" }), AREA],
    });
    const canvas = createCanvasPage({ page, devPage });
    const stored = (await devPage.read()).blocks;
    const menu = page.getByRole("listbox");
    const temporary = page.getByLabel("Page content").getByText("/", {
      exact: true,
    });
    // The menu opens at the start of the line, away from this corner.
    const empty = await getPointIn(canvas.getBlock("area"), {
      x: 0.95,
      y: 0.05,
    });
    await page.mouse.move(empty.x, empty.y);
    await page.getByRole("button", { name: "Add below" }).click();
    await expect(menu).toBeVisible();
    await expect(temporary).toBeVisible();

    await page.mouse.click(empty.x, empty.y);

    await expect(menu).toBeHidden();
    await expect(temporary).toHaveCount(0);
    expect((await devPage.read()).blocks).toEqual(stored);
  });

  [
    { name: "its empty space", isStacked: false },
    { name: "the gap between its stacked items", isStacked: true },
  ].forEach(({ name, isStacked }) => {
    test(`a press on ${name} after the plus of a selected area keeps the area selected`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const devPage = await _openTwoMapArea({ page, e2eWorkerDb });
      const canvas = createCanvasPage({ page, devPage });
      const area = canvas.getBlock("area");
      const corner = await getPointIn(area, { x: 0.95, y: 0.05 });
      await canvas.selectByEdge("top");
      await page.keyboard.press("Escape");
      await expect(area).toHaveClass(/ProseMirror-selectednode/);
      await page.mouse.move(corner.x, corner.y);
      await page.getByRole("button", { name: "Add below" }).click();
      await expect(page.getByRole("listbox")).toBeVisible();
      // A narrow page has no plus, so the menu opens before the items stack.
      if (isStacked) {
        await narrowCanvasPage({ page, area });
        await expect(page.getByRole("listbox")).toBeVisible();
      }
      const top = (await canvas.getBlock("top").boundingBox())!;
      const low = (await canvas.getBlock("low").boundingBox())!;
      const empty = isStacked
        ? { x: top.x + top.width * 0.2, y: (top.y + top.height + low.y) / 2 }
        : corner;

      await page.mouse.click(empty.x, empty.y);

      await expect(page.getByRole("listbox")).toBeHidden();
      await expect(area).toHaveClass(/ProseMirror-selectednode/);
      await page.keyboard.press("Delete");
      expect(await canvas.getItems()).toEqual([]);
    });
  });
});

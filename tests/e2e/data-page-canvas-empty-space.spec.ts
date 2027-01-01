import { prop } from "@avandar/utils";
import { expect, test } from "./fixtures/e2e.fixture";
import {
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

/**
 * Opens a page with two areas, one above the other. The first holds a map and
 * a caption, the second two maps.
 */
async function _openTwoAreas(
  options: Parameters<typeof openDevDataPage>[1] & { page: Page },
): Promise<DevDataPage> {
  const { page, ...pageOptions } = options;
  const [map, first, second] = makeSampleGadgets(["map", "first", "second"]);
  const box = { x: 24, width: 400, height: 160 };
  const makeArea = ({ id, blocks }: { id: string; blocks: object[] }) => {
    return {
      type: "canvas",
      id,
      height: 400,
      items: [
        { ...box, id: `${id}1`, y: 24, blocks: [blocks[0]] },
        { ...box, id: `${id}2`, y: 200, blocks: [blocks[1]] },
      ],
    };
  };
  return await openDevDataPage(page, {
    ...pageOptions,
    blocks: [
      makeArea({
        id: "A",
        blocks: [map!, makeLine({ id: "caption", text: "Caption" })],
      }),
      makeArea({ id: "B", blocks: [first!, second!] }),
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

  [
    { name: "its empty space", isStacked: false },
    { name: "the gap between its stacked items", isStacked: true },
  ].forEach(({ name, isStacked }) => {
    test(`a press on ${name} while its add menu is open changes nothing`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const devPage = await _openTwoAreas({ page, e2eWorkerDb });
      const canvas = createCanvasPage({ page, devPage });
      const area = canvas.getBlock("B");
      const stored = (await devPage.read()).blocks;
      const corner = await getPointIn(area, { x: 0.95, y: 0.05 });
      await canvas.selectByEdge("B1");
      await page.keyboard.press("Escape");
      await expect(area).toHaveClass(/ProseMirror-selectednode/);
      await page.mouse.move(corner.x, corner.y);
      await page.getByRole("button", { name: "Add below" }).click();
      await expect(page.getByRole("listbox")).toBeVisible();
      // A narrow page has no plus, so the menu opens before the items stack.
      if (isStacked) {
        await narrowCanvasPage({ page, area });
      }
      const top = (await canvas.getBlock("B1").boundingBox())!;
      const low = (await canvas.getBlock("B2").boundingBox())!;
      const empty = isStacked
        ? { x: top.x + top.width * 0.2, y: (top.y + top.height + low.y) / 2 }
        : await getPointIn(area, { x: 0.95, y: 0.05 });

      await page.mouse.click(empty.x, empty.y);
      await page.keyboard.type("Zed");

      expect((await devPage.read()).blocks).toEqual(stored);
    });
  });
});

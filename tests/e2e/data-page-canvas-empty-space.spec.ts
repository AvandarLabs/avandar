import { prop } from "@avandar/utils";
import { expect, test } from "./fixtures/e2e.fixture";
import {
  AREA,
  createCanvasPage,
  makeLine,
} from "./helpers/dataPageCanvasHelpers";
import {
  getPointIn,
  makeSampleGadgets,
} from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

type CanvasItem = DataPageDocument.CanvasItem;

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
});

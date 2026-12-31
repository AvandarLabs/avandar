import { prop } from "@avandar/utils";
import { expect, test } from "./fixtures/e2e.fixture";
import {
  AREA,
  createCanvasPage,
  makeLine,
} from "./helpers/dataPageCanvasHelpers";
import {
  dragBlock,
  dragMouse,
  getPointIn,
  makeSampleGadgets,
} from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Locator, Page } from "@playwright/test";

type KnownBlock = Exclude<
  DataPageDocument.Block,
  DataPageDocument.UnknownBlock
>;

/** Narrows the window until an area stacks its items. */
async function _narrowPage(options: {
  page: Page;
  area: Locator;
}): Promise<void> {
  const { page, area } = options;
  await page.setViewportSize({ width: 500, height: 900 });
  // The app's sidebar folds away after the window narrows, and moves the
  // page. Measure once the area has arrived and come to rest.
  let previousX: number | undefined;
  await expect
    .poll(
      async () => {
        const { x } = (await area.boundingBox())!;
        const hasArrived = x < 80 && x === previousX;
        previousX = x;
        return hasArrived;
      },
      { intervals: [200] },
    )
    .toBe(true);
}

test.describe("Data page: canvas areas", () => {
  test("the keyboard adds, moves, resizes, reorders, copies, takes off, and deletes items", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, { e2eWorkerDb });
    const canvas = createCanvasPage({ page, devPage });
    const bar = page.getByRole("toolbar", { name: "Add to this area" });
    await page.getByLabel("Page content").focus();

    await test.step("adding the area and two texts", async () => {
      await page.keyboard.type("/canvas");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await expect(bar.getByRole("button", { name: "Text" })).toBeFocused();
      await page.keyboard.press("Enter");
      await page.keyboard.type("First");
      // The block, its area, and from there to the buttons again.
      await page.keyboard.press("Escape");
      await page.keyboard.press("Tab");
      await expect(bar.getByRole("button", { name: "Text" })).toBeFocused();
      await page.keyboard.press("Enter");
      await page.keyboard.type("Second");
      expect(await canvas.getItems()).toMatchObject([
        { x: 24, y: 24, blocks: [{ content: [{ text: "First" }] }] },
        { x: 528, y: 24, blocks: [{ content: [{ text: "Second" }] }] },
      ]);
    });

    await test.step("arrow keys move it, and Shift moves it further", async () => {
      await page.keyboard.press("Escape");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Shift+ArrowDown");
      expect((await canvas.getItems())[1]).toMatchObject({ x: 528, y: 80 });
      const before = (await canvas.getItems())[1]!.x;
      await page.keyboard.press("Shift+ArrowLeft");
      expect((await canvas.getItems())[1]!.x).toBeLessThan(before);
      await expect(
        page.getByText(/^On the canvas area, .+ and 80 pixels down/),
      ).toBeAttached();
      // Keys pressed right after each other are one change.
      await page.keyboard.press("ControlOrMeta+z");
      expect((await canvas.getItems())[1]).toMatchObject({ x: 528, y: 24 });
    });

    await test.step("the menu changes its size and its order", async () => {
      await canvas.choose(["Wider", "Taller", "Taller"]);
      await page.keyboard.press("Escape");
      expect((await canvas.getItems())[1]).toMatchObject({
        width: 530,
        height: 200,
      });
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Shift+ArrowDown");
      const [first] = await canvas.getItems();
      expect(first).toMatchObject({
        y: 64,
        blocks: [{ content: [{ text: "First" }] }],
      });
      await canvas.choose(["Wider", "Bring forward"]);
      expect((await canvas.getItems()).at(-1)).toMatchObject({
        id: first!.id,
      });
    });

    await test.step("copying, taking off and deleting", async () => {
      await canvas.choose(["Duplicate"]);
      expect(await canvas.getItems()).toHaveLength(3);
      await canvas.choose(["Take off the canvas area"]);
      expect(await canvas.getItems()).toHaveLength(2);
      const { blocks } = await devPage.read();
      expect(blocks[1]).toMatchObject({ content: [{ text: "First" }] });
      await page.keyboard.press("ControlOrMeta+z");
      await page.keyboard.press("Delete");
      expect(await canvas.getItems()).toHaveLength(2);
    });
  });

  test("Arabic mirrors moving and nudging", async ({ page, e2eWorkerDb }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [AREA],
      language: "ar",
    });
    const canvas = createCanvasPage({ page, devPage });
    const from = await getPointIn(canvas.getBlock("note"), { x: 0.5, y: 0 });

    // An area is as wide as the page's column, which is 1200 units.
    const left = await getPointIn(canvas.getBlock("area"), { x: 0, y: 0 });
    const right = await getPointIn(canvas.getBlock("area"), { x: 1, y: 0 });
    const shift = (right.x - left.x) / 10;
    await dragMouse(page, {
      from: { x: from.x, y: from.y - 3 },
      to: { x: from.x - shift, y: from.y - 3 },
    });
    expect(await canvas.getItem("note")).toMatchObject({ x: 180, y: 40 });

    await page.keyboard.press("ArrowRight");
    expect((await canvas.getItem("note"))!.x).toBeLessThan(180);
  });

  test("a narrow page stacks the items in reading order", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [first, second] = AREA.items;
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      // On the page the chart lies in front, below the text.
      blocks: [{ ...AREA, items: [second, first] }],
    });
    const canvas = createCanvasPage({ page, devPage });

    await _narrowPage({ page, area: canvas.getBlock("area") });

    const note = await getPointIn(canvas.getBlock("note"), { x: 0, y: 1 });
    const chart = await getPointIn(canvas.getBlock("chart"), { x: 0, y: 0 });
    expect(chart.y).toBeGreaterThan(note.y);
    expect(chart.x).toBeCloseTo(note.x, 0);

    // There is nothing to move while they are stacked.
    await expect(
      canvas.getBlock("note").locator('[class*="canvasItemEdge"]'),
    ).toHaveCSS("cursor", "default");
    await canvas.selectByEdge("note");
    await page.keyboard.press("ArrowDown");
    expect(await canvas.getItem("note")).toMatchObject({ x: 60, y: 40 });
  });

  [
    { name: "a filled area", items: AREA.items },
    { name: "an empty area", items: [] },
  ].forEach(({ name, items }) => {
    test(`a block dropped on ${name} lands on it, or beside it when narrow`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        blocks: [
          makeLine({ id: "first", text: "Above the area" }),
          { ...AREA, items },
          makeLine({ id: "last", text: "Below the area" }),
        ],
      });
      const canvas = createCanvasPage({ page, devPage });
      const area = canvas.getBlock("area");
      const getIds = async () => {
        const blocks = (await devPage.read()).blocks as KnownBlock[];
        return blocks.map(prop("id"));
      };
      const dropOnArea = async ({ id, y }: { id: string; y: number }) => {
        await dragBlock(page, {
          block: canvas.getBlock(id),
          getTarget: () => {
            return getPointIn(area, { x: 0.3, y });
          },
        });
      };

      await dropOnArea({ id: "last", y: 0.8 });
      expect(await getIds()).toEqual(["first", "area"]);
      expect(await canvas.getItems()).toHaveLength(items.length + 1);
      await page.keyboard.press("ControlOrMeta+z");

      await _narrowPage({ page, area });
      await dropOnArea({ id: "last", y: 0.25 });
      expect(await getIds()).toEqual(["first", "last", "area"]);
      await page.keyboard.press("ControlOrMeta+z");
      await dropOnArea({ id: "first", y: 0.75 });
      expect(await getIds()).toEqual(["area", "first", "last"]);
      expect(await canvas.getItems()).toHaveLength(items.length);
    });
  });

  test("nothing inside an item paints over an item that lies on it", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [note] = AREA.items;
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          ...AREA,
          items: [
            note!,
            { ...note!, id: "top", blocks: [makeLine({ id: "up", text: "" })] },
          ],
        },
      ],
    });
    // Gadgets have layers of their own, as a map's legend and buttons do.
    await page.addStyleTag({
      content: '[data-tile-id="words"] { position: relative; z-index: 5; }',
    });
    const words = page.locator('[contenteditable] [data-tile-id="words"]');
    const { x, y } = await getPointIn(words, { x: 0.1, y: 0.5 });

    const itemAtPoint = await page.evaluate(
      (point) => {
        return document
          .elementFromPoint(point.x, point.y)
          ?.closest("[data-tile-id='note'], [data-tile-id='top']")
          ?.getAttribute("data-tile-id");
      },
      { x, y },
    );

    expect(itemAtPoint).toBe("top");
  });

  test("the corner of an item at the bottom of its area changes the item", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [note] = AREA.items;
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      // It ends where the area ends, and well before the area's end edge.
      blocks: [{ ...AREA, items: [{ ...note!, y: 300 }] }],
    });
    const canvas = createCanvasPage({ page, devPage });

    await test.step("the corner changes the item's size", async () => {
      const corner = await getPointIn(canvas.getBlock("note"), { x: 1, y: 1 });
      await dragMouse(page, {
        from: { x: corner.x + 4, y: corner.y + 4 },
        to: { x: corner.x + 48, y: corner.y - 26 },
      });
      expect(await canvas.getItem("note")).toMatchObject({
        width: 460,
        height: 70,
      });
      expect((await devPage.read()).blocks[0]).toMatchObject({ height: 400 });
    });

    await test.step("beside the item the area still grows", async () => {
      const edge = await getPointIn(canvas.getBlock("area"), { x: 0.8, y: 1 });
      await dragMouse(page, {
        from: { x: edge.x, y: edge.y + 6 },
        to: { x: edge.x, y: edge.y + 46 },
      });
      const [area] = (await devPage.read()).blocks;
      expect(area?.type === "canvas" && area.height).toBeGreaterThan(400);
    });
  });

  test("a click on empty space of an area moves nothing and adds nothing", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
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
    await Object.entries(layouts).reduce(async (previous, [name, items]) => {
      await previous;
      await test.step(name, async () => {
        const devPage = await openDevDataPage(page, {
          e2eWorkerDb,
          authenticatedTab: name === "a map alone" ? undefined : page,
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
        const describeItems = (
          stored: readonly DataPageDocument.CanvasItem[],
        ) => {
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
    }, Promise.resolve());
  });
});

import { expect, test } from "./fixtures/e2e.fixture";
import {
  dragBlock,
  dragMouse,
  getPointIn,
  makeSampleGadgets,
} from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { Locator, Page } from "@playwright/test";

type CanvasItem = DataPageDocument.CanvasItem;
type KnownBlock = Exclude<
  DataPageDocument.Block,
  DataPageDocument.UnknownBlock
>;

/** Two items that lie apart, the first a text and the second a gadget. */
const AREA = {
  type: "canvas",
  id: "area",
  height: 400,
  items: [
    {
      id: "note",
      x: 60,
      y: 40,
      width: 400,
      height: 100,
      blocks: [
        {
          type: "paragraph",
          id: "words",
          content: [{ type: "text", text: "Beds are full" }],
        },
      ],
    },
    {
      id: "chart",
      x: 600,
      y: 120,
      width: 480,
      height: 200,
      blocks: makeSampleGadgets(["a"]),
    },
  ],
} satisfies DataPageDocument.CanvasBlock;

function _makeLine(id: string, text: string): DataPageDocument.TextBlock {
  return { type: "paragraph", id, content: [{ type: "text", text }] };
}

/** What the browser makes of one of the app's color variables. */
async function _getColor(page: Page, variable: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement("span"));
    probe.style.color = `var(${name})`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, variable);
}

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

/** The page under test, with what these tests do on it. */
function _createCanvasPage(options: { page: Page; devPage: DevDataPage }) {
  const { page, devPage } = options;
  const menu = page.getByRole("menu", { name: "Block options" });
  const getBlock = (id: string): Locator => {
    return page.locator(`[contenteditable] [data-tile-id="${id}"]`);
  };
  const getItems = async (): Promise<readonly CanvasItem[]> => {
    return (await devPage.read()).blocks.flatMap((block) => {
      return block.type === "canvas" ? block.items : [];
    });
  };
  return {
    getBlock,
    getItems,

    /** The item with this id, as it is stored. */
    getItem: async (id: string): Promise<CanvasItem | undefined> => {
      return (await getItems()).find((item) => {
        return item.id === id;
      });
    },

    /** Selects a whole item by pressing its edge. */
    selectByEdge: async (id: string): Promise<void> => {
      const { x, y } = await getPointIn(getBlock(id), { x: 0.2, y: 0 });
      await page.mouse.click(x, y - 3);
      await expect(getBlock(id)).toHaveClass(/ProseMirror-selectednode/);
    },

    /** Chooses from the selected block's menu without the mouse. */
    choose: async (names: readonly string[]): Promise<void> => {
      await page.keyboard.press("Shift+F10");
      // The menu takes the focus a moment after it opens.
      await expect(menu.locator(":focus")).toHaveCount(1);
      await names.reduce(async (previous, name) => {
        await previous;
        await menu.getByRole("menuitem", { name }).focus();
        await page.keyboard.press("Enter");
      }, Promise.resolve());
    },
  };
}

test.describe("Data page: canvas areas", () => {
  test("a page with a canvas area is stored exactly as it was", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [AREA, { type: "paragraph", id: "after", content: [] }],
    });
    const canvas = _createCanvasPage({ page, devPage });
    // Whatever lies on top of something else has to stay readable.
    await Promise.all(
      ["note", "chart"].map(async (id) => {
        const item = canvas.getBlock(id);
        await expect(item).toHaveCSS("border-top-width", "1px");
        await expect(item).toHaveCSS("background-color", "rgb(255, 255, 255)");
      }),
    );

    await canvas.getBlock("after").click();
    await page.keyboard.type("After");

    const { blocks } = await devPage.read();
    expect(blocks[1]).toMatchObject({ content: [{ text: "After" }] });
    expect(blocks[0]).toEqual(AREA);
  });

  test("a selected empty area is outlined as selected", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [{ ...AREA, items: [] }, _makeLine("after", "Below the area")],
    });
    const area = page.locator('[contenteditable] [data-tile-id="area"]');
    const bar = page.getByRole("toolbar", { name: "Add to this area" });

    // Escape on the area's buttons selects the area.
    await bar.getByRole("button", { name: "Text" }).focus();
    await page.keyboard.press("Escape");

    await expect(area).toHaveClass(/ProseMirror-selectednode/);
    await expect(area).toHaveCSS("outline-style", "solid");
    await expect(area).toHaveCSS(
      "outline-color",
      await _getColor(page, "--ava-border-focus"),
    );

    // Once nobody is in the page, the area keeps the frame of an empty one.
    await page.evaluate(() => {
      (document.activeElement as HTMLElement).blur();
    });
    await expect(area).toHaveCSS("outline-style", "dashed");
    await expect(area).toHaveCSS(
      "outline-color",
      await _getColor(page, "--ava-border-strong"),
    );
  });

  test("a page nobody is in shows no handles for its selection", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [AREA],
    });
    const canvas = _createCanvasPage({ page, devPage });
    const note = canvas.getBlock("note");
    const corner = note.locator('[class*="canvasItemCorner"]');
    const heightBar = canvas.getBlock("area").locator("> [data-height-handle]");
    const getHeightBarOpacity = async () => {
      return heightBar.evaluate((handle) => {
        return getComputedStyle(handle, "::after").opacity;
      });
    };
    const leavePage = async () => {
      await page.mouse.move(0, 0);
      await page.evaluate(() => {
        (document.activeElement as HTMLElement).blur();
      });
    };

    await canvas.selectByEdge("note");
    await expect(corner).toHaveCSS("opacity", "1");
    await leavePage();

    await expect(note).toHaveClass(/ProseMirror-selectednode/);
    await expect(corner).toHaveCSS("opacity", "0");
    // The pointer still finds it.
    await note.hover();
    await expect(corner).toHaveCSS("opacity", "1");

    // From the item to the area around it.
    await canvas.selectByEdge("note");
    await page.keyboard.press("Escape");
    await expect(canvas.getBlock("area")).toHaveClass(
      /ProseMirror-selectednode/,
    );
    const buttonBar = canvas.getBlock("area").locator("> [data-canvas-bar]");
    await page.mouse.move(0, 0);
    await expect(buttonBar).toHaveCSS("opacity", "1");
    await leavePage();
    await expect.poll(getHeightBarOpacity).toBe("0");
    await expect(buttonBar).toHaveCSS("opacity", "0");
  });

  test("items overlap, change size and order, and undo", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [AREA],
    });
    const canvas = _createCanvasPage({ page, devPage });
    const note = canvas.getBlock("note");
    const chart = canvas.getBlock("chart");

    await test.step("the edge moves an item on top of another", async () => {
      const from = await getPointIn(chart, { x: 0.5, y: 0 });
      const area = await getPointIn(canvas.getBlock("area"), { x: 0, y: 0 });
      await dragMouse(page, {
        from: { x: from.x, y: from.y - 3 },
        to: { x: from.x - 220, y: from.y - 63 },
      });
      const moved = await getPointIn(chart, { x: 0, y: 0 });
      expect(moved.y - area.y).toBeCloseTo(60, 0);
      expect(await canvas.getItem("chart")).toMatchObject({
        x: 300,
        y: 60,
        width: 480,
        height: 200,
      });
    });

    await test.step("the corner changes its size", async () => {
      const corner = await getPointIn(chart, { x: 1, y: 1 });
      await dragMouse(page, {
        from: { x: corner.x + 4, y: corner.y + 4 },
        to: { x: corner.x + 48, y: corner.y + 34 },
      });
      expect(await canvas.getItem("chart")).toMatchObject({
        x: 300,
        y: 60,
        width: 540,
        height: 230,
      });
    });

    await test.step("an item cannot leave its area", async () => {
      const from = await getPointIn(note, { x: 0.5, y: 0 });
      await dragMouse(page, {
        from: { x: from.x, y: from.y - 3 },
        to: { x: from.x - 200, y: from.y - 100 },
      });
      expect(await canvas.getItem("note")).toMatchObject({ x: 0, y: 0 });
    });

    await test.step("the lower one comes forward", async () => {
      await page.keyboard.press("ControlOrMeta+z");
      await canvas.choose(["Bring forward"]);
      const ids = (await canvas.getItems()).map(({ id }) => {
        return id;
      });
      expect(ids).toEqual(["chart", "note"]);
    });

    await test.step("each undo takes back one change", async () => {
      await page.keyboard.press("ControlOrMeta+z");
      await page.keyboard.press("ControlOrMeta+z");
      expect(await canvas.getItem("chart")).toMatchObject({
        x: 300,
        width: 480,
      });
      await page.keyboard.press("ControlOrMeta+z");
      expect((await devPage.read()).blocks[0]).toEqual(AREA);
    });
  });

  test("a gadget goes onto an area and off it again, still running", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [AREA, ...makeSampleGadgets(["b"])],
    });
    const canvas = _createCanvasPage({ page, devPage });
    const gadget = canvas.getBlock("b");
    const button = gadget.getByRole("button");
    await button.click();

    await dragBlock(page, {
      block: gadget,
      getTarget: () => {
        return getPointIn(canvas.getBlock("area"), { x: 0.3, y: 0.5 });
      },
    });
    const items = await canvas.getItems();
    expect(items).toHaveLength(3);
    expect(items[2]?.blocks).toMatchObject([{ id: "b" }]);
    await expect(button).toHaveText("Pressed 1 times");

    await page.keyboard.press("ControlOrMeta+x");
    await expect(
      page.getByText("Copied. It stays here until you delete it."),
    ).toBeVisible();
    expect(await canvas.getItems()).toHaveLength(3);

    await page.keyboard.press("ControlOrMeta+z");
    expect(await canvas.getItems()).toHaveLength(2);
    await expect(button).toHaveText("Pressed 1 times");
  });

  test("every action on a canvas area works without a mouse", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, { e2eWorkerDb });
    const canvas = _createCanvasPage({ page, devPage });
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
    const canvas = _createCanvasPage({ page, devPage });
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
    const canvas = _createCanvasPage({ page, devPage });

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

  for (const { name, items } of [
    { name: "a filled area", items: AREA.items },
    { name: "an empty area", items: [] },
  ]) {
    test(`a block dropped on ${name} lands on it, or beside it when narrow`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        blocks: [
          _makeLine("first", "Above the area"),
          { ...AREA, items },
          _makeLine("last", "Below the area"),
        ],
      });
      const canvas = _createCanvasPage({ page, devPage });
      const area = canvas.getBlock("area");
      const getIds = async () => {
        const blocks = (await devPage.read()).blocks as KnownBlock[];
        return blocks.map(({ id }) => {
          return id;
        });
      };
      const dropOnArea = async (id: string, y: number) => {
        await dragBlock(page, {
          block: canvas.getBlock(id),
          getTarget: () => {
            return getPointIn(area, { x: 0.3, y });
          },
        });
      };

      await dropOnArea("last", 0.8);
      expect(await getIds()).toEqual(["first", "area"]);
      expect(await canvas.getItems()).toHaveLength(items.length + 1);
      await page.keyboard.press("ControlOrMeta+z");

      await _narrowPage({ page, area });
      await dropOnArea("last", 0.25);
      expect(await getIds()).toEqual(["first", "last", "area"]);
      await page.keyboard.press("ControlOrMeta+z");
      await dropOnArea("first", 0.75);
      expect(await getIds()).toEqual(["area", "first", "last"]);
      expect(await canvas.getItems()).toHaveLength(items.length);
    });
  }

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
            { ...note!, id: "top", blocks: [_makeLine("up", "")] },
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
    const canvas = _createCanvasPage({ page, devPage });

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

  test("a gadget that shares an item with text keeps its frame and handle", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [note] = AREA.items;
    const [gadget] = makeSampleGadgets(["a"]);
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          ...AREA,
          items: [
            // Just tall enough for the line and the gadget under it.
            {
              ...note!,
              height: 175,
              blocks: [...note!.blocks, { ...gadget, height: 100 }],
            },
            {
              ...note!,
              id: "plain",
              x: 600,
              blocks: [_makeLine("alone", "Staff are short")],
            },
          ],
        },
      ],
    });
    const getBox = async (selector: string) => {
      return (await page
        .locator(`[contenteditable] ${selector}`)
        .boundingBox())!;
    };
    const content = page.locator(
      '[contenteditable] [data-tile-id="note"] > [class*="content"]',
    );
    const contentBox = (await content.boundingBox())!;
    const frame = await getBox('[data-tile-id="a"] > [class*="gadgetBorder"]');
    const handle = await getBox('[data-tile-id="a"] > [data-height-handle]');

    // Nothing of the frame or the handle is cut off, and nothing scrolls.
    expect(frame.x).toBeGreaterThanOrEqual(contentBox.x);
    expect(frame.x + frame.width).toBeLessThanOrEqual(
      contentBox.x + contentBox.width,
    );
    expect(handle.y + handle.height).toBeLessThanOrEqual(
      contentBox.y + contentBox.height,
    );
    expect(
      await content.evaluate((element) => {
        return element.scrollHeight - element.clientHeight;
      }),
    ).toBe(0);

    // The text lies where it does in an item without a gadget.
    const getInset = async (item: string, line: string) => {
      const outer = await getBox(`[data-tile-id="${item}"]`);
      const inner = await getBox(`[data-tile-id="${line}"]`);
      return { x: inner.x - outer.x, y: inner.y - outer.y };
    };
    const inset = await getInset("note", "words");
    const plainInset = await getInset("plain", "alone");
    expect(inset.x).toBeCloseTo(plainInset.x);
    expect(inset.y).toBeCloseTo(plainInset.y);
  });

  test("a word cut inside an item is pasted back into it", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [note] = AREA.items;
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          ...AREA,
          items: [
            {
              ...note!,
              blocks: [
                _makeLine("words", "Beds are full"),
                _makeLine("next", "Staff are short"),
              ],
            },
          ],
        },
      ],
    });
    const canvas = _createCanvasPage({ page, devPage });
    const start = await getPointIn(canvas.getBlock("words"), { x: 0, y: 0.5 });

    await page.mouse.dblclick(start.x + 10, start.y);
    await expect
      .poll(async () => {
        return page.evaluate(() => {
          return window.getSelection()?.toString().trim();
        });
      })
      .toBe("Beds");
    await page.keyboard.press("ControlOrMeta+x");
    await expect(canvas.getBlock("words")).not.toContainText("Beds");

    await canvas.getBlock("next").click();
    await page.keyboard.press("End");
    // Typing puts the editor's own caret here, so the paste cannot run ahead of
    // the click.
    await page.keyboard.type(" ");
    await page.keyboard.press("ControlOrMeta+v");

    await expect(canvas.getBlock("next")).toContainText("Staff are short Beds");
    const { blocks } = await devPage.read();
    expect(blocks).toHaveLength(1);
    expect(await canvas.getItems()).toMatchObject([
      {
        id: "note",
        blocks: [
          { id: "words" },
          { id: "next", content: [{ text: "Staff are short Beds" }] },
        ],
      },
    ]);
  });

  for (const { name, target, lands } of [
    {
      name: "beside an item moves nothing",
      target: { id: "area", x: 0.8, y: 0.8 },
      lands: false,
    },
    {
      name: "over an item's text moves into it",
      target: { id: "words", x: 0.9, y: 0.5 },
      lands: true,
    },
  ]) {
    test(`a word dragged onto an area and let go ${name}`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const blocks: DataPageDocument.Block[] = [
        _makeLine("above", "Wards"),
        { ...AREA, type: "canvas", items: [AREA.items[0]!] },
      ];
      const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks });
      const canvas = _createCanvasPage({ page, devPage });
      const line = await getPointIn(canvas.getBlock("above"), {
        x: 0,
        y: 0.5,
      });
      const from = { x: line.x + 20, y: line.y };
      const to = await getPointIn(canvas.getBlock(target.id), target);

      await page.mouse.dblclick(from.x, from.y);
      // A third click in quick succession would select the whole line.
      await page.waitForTimeout(600);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      // On macOS selected text is dragged only once the button has been held
      // for a moment.
      await page.waitForTimeout(400);
      await page.mouse.move(from.x + 12, from.y + 4, { steps: 4 });
      await page.mouse.move(to.x, to.y, { steps: 10 });
      await page.mouse.up();

      if (!lands) {
        expect((await devPage.read()).blocks).toEqual(blocks);
        return;
      }
      await expect(canvas.getBlock("words")).toContainText("Wards");
      const [left, area] = (await devPage.read()).blocks;
      expect(left).toMatchObject({ id: "above", content: [] });
      expect(area?.type === "canvas" && area.items).toHaveLength(1);
    });
  }

  test("text selected across two items cannot be dragged apart", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [first] = AREA.items;
    const blocks: DataPageDocument.Block[] = [
      {
        ...AREA,
        type: "canvas",
        items: [
          first!,
          {
            ...first!,
            id: "other",
            y: 200,
            blocks: [_makeLine("more", "Staff are short")],
          },
        ],
      },
      _makeLine("after", "Below the area"),
    ];
    const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks });
    const canvas = _createCanvasPage({ page, devPage });
    const getPointInLine = async (id: string, inset: number) => {
      const start = await getPointIn(canvas.getBlock(id), { x: 0, y: 0.5 });
      return { x: start.x + inset, y: start.y };
    };

    const anchor = await getPointInLine("words", 30);
    const head = await getPointInLine("more", 70);
    await page.mouse.click(anchor.x, anchor.y);
    await page.keyboard.down("Shift");
    await page.mouse.click(head.x, head.y);
    await page.keyboard.up("Shift");
    const from = await getPointInLine("words", 70);
    const to = await getPointInLine("after", 30);
    // Records whether the drag that starts next was refused.
    await page.evaluate(() => {
      document.addEventListener(
        "dragstart",
        (event) => {
          setTimeout(() => {
            document.body.dataset.wasRefused = String(event.defaultPrevented);
          });
        },
        { once: true },
      );
    });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    // On macOS selected text is dragged only once the button has been held
    // for a moment. A quicker move selects anew.
    await page.waitForTimeout(400);
    await page.mouse.move(from.x + 12, from.y + 4, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();

    await expect(page.locator("body")).toHaveAttribute(
      "data-was-refused",
      "true",
    );
    expect((await devPage.read()).blocks).toEqual(blocks);
  });
});

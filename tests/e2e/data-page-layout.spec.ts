import { expect, test } from "./fixtures/e2e.fixture";
import {
  describeLayout,
  dragBlock,
  dragMouse,
  getColumnWidths,
  getDistance,
  getPointIn,
  makeSampleGadgets,
} from "./helpers/dataPageLayout";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { LayoutOutline } from "./helpers/dataPageLayout";
import type { DevDataPage } from "./helpers/openDevDataPage";
import type { Locator, Page } from "@playwright/test";

const FOUR_GADGETS = makeSampleGadgets(["a", "b", "c", "d"]);

/** The page under test, with what these tests do on it. */
function _createLayoutPage(options: { page: Page; devPage: DevDataPage }) {
  const { page, devPage } = options;
  const menu = page.getByRole("menu", { name: "Block options" });
  const getBlock = (id: string): Locator => {
    return page.locator(`[contenteditable] [data-tile-id="${id}"]`);
  };
  return {
    getBlock,
    menu,

    /** Checks what is stored. */
    expectLayout: async (outline: LayoutOutline): Promise<void> => {
      expect(describeLayout((await devPage.read()).blocks)).toEqual(outline);
    },

    getWidths: async (): Promise<number[][]> => {
      return getColumnWidths((await devPage.read()).blocks);
    },

    /** Drops one block at a place on another, in shares of its size. */
    dropAt: async (
      id: string,
      target: { on: string; x: number; y: number },
    ): Promise<void> => {
      await dragBlock(page, {
        block: getBlock(id),
        getTarget: () => {
          return getPointIn(getBlock(target.on), target);
        },
      });
    },

    /** Selects a whole block without the mouse. */
    select: async (id: string): Promise<void> => {
      await getBlock(id).getByRole("button").focus();
      await page.keyboard.press("Escape");
    },

    /** Chooses from the selected block's menu without the mouse. */
    choose: async (name: string): Promise<void> => {
      await page.keyboard.press("Shift+F10");
      // The menu takes the focus a moment after it opens.
      await expect(menu.locator(":focus")).toHaveCount(1);
      await menu.getByRole("menuitem", { name }).focus();
      await page.keyboard.press("Enter");
    },
  };
}

test.describe("Data page: arranging blocks", () => {
  test("three layouts by mouse, and one undo for one drop", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = _createLayoutPage({ page, devPage });

    await test.step("a tall block beside two stacked ones", async () => {
      await layout.dropAt("b", { on: "a", x: 0.97, y: 0.5 });
      await layout.expectLayout([{ row: [["a"], ["b"]] }, "c", "d"]);
      await layout.dropAt("c", { on: "b", x: 0.5, y: 0.9 });
      await layout.expectLayout([{ row: [["a"], ["b", "c"]] }, "d"]);
    });

    await test.step("one undo takes back one drop", async () => {
      await page.keyboard.press("ControlOrMeta+z");
      await layout.expectLayout([{ row: [["a"], ["b"]] }, "c", "d"]);
    });

    await test.step("two by two", async () => {
      await layout.dropAt("d", { on: "c", x: 0.97, y: 0.5 });
      await layout.expectLayout([
        { row: [["a"], ["b"]] },
        { row: [["c"], ["d"]] },
      ]);
    });

    await test.step("four in a row, and the emptied row goes away", async () => {
      await layout.dropAt("c", { on: "b", x: 0.97, y: 0.5 });
      await layout.dropAt("d", { on: "c", x: 0.97, y: 0.5 });
      await layout.expectLayout([{ row: [["a"], ["b"], ["c"], ["d"]] }]);
      expect(await layout.getWidths()).toEqual([[300, 300, 300, 300]]);
    });

    await test.step("the last block out of a column takes it away", async () => {
      const row = page.locator("[data-page-row]");
      await dragBlock(page, {
        block: layout.getBlock("b"),
        getTarget: async () => {
          const { x, y } = await getPointIn(row, { x: 0.4, y: 1 });
          return { x, y: y + 20 };
        },
      });
      await layout.expectLayout([{ row: [["a"], ["c"], ["d"]] }, "b"]);
    });
  });

  test("a label says what is being dragged", async ({ page, e2eWorkerDb }) => {
    const [gadget] = makeSampleGadgets(["a"]);
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        { ...gadget, name: "Cases by county" },
        {
          type: "paragraph",
          id: "words",
          content: [{ type: "text", text: "Two counties need more beds" }],
        },
      ],
    });
    const layout = page.getByLabel("Page content");
    const label = page.locator("[data-drag-label]");
    const line = page.locator("[data-drop-line]");
    const drag = async (options: {
      id: string;
      text: string;
      to: { id: string; x: number; y: number };
    }) => {
      const { id, text, to } = options;
      const target = await getPointIn(
        layout.locator(`[data-tile-id="${to.id}"]`),
        to,
      );
      await layout.locator(`[data-tile-id="${id}"]`).hover();
      const grip = page.getByRole("button", { name: "Move and options" });
      await dragMouse(page, {
        from: await getPointIn(grip.last(), { x: 0.5, y: 0.5 }),
        to: target,
        whileDragging: async () => {
          await expect(label).toHaveText(text);
          await expect(label).toHaveAttribute("aria-hidden", "true");
          const point = { ...target, width: 0, height: 0 };
          expect(await getDistance(label, point)).toBeLessThan(30);
          // The line shows where the block goes, so nothing may cover it.
          const lineBox = (await line.boundingBox())!;
          expect(await getDistance(label, lineBox)).toBeGreaterThan(0);
          await expect(label).toBeInViewport({ ratio: 1 });
        },
      });
      await expect(label).toHaveCount(0);
    };
    const gadgetA = { id: "a", text: "Cases by county" };
    const words = { id: "words", text: "Two counties need more beds" };

    await drag({ ...gadgetA, to: { id: "words", x: 0.5, y: 0.9 } });
    await drag({ ...gadgetA, to: { id: "words", x: 0.5, y: 0.2 } });
    await drag({ ...words, to: { id: "a", x: 0.97, y: 0.5 } });
    await drag({ ...words, to: { id: "a", x: 0.03, y: 0.5 } });
    await page.setViewportSize({ width: 640, height: 800 });
    await drag({ ...words, to: { id: "a", x: 0.7, y: 0.1 } });
  });

  test("the same three layouts with only the keyboard", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = _createLayoutPage({ page, devPage });
    const beside = "Put beside the block above";

    await test.step("a tall block beside two stacked ones", async () => {
      await layout.select("b");
      await page.keyboard.press("Shift+F10");
      const deleteItem = layout.menu.getByRole("menuitem", { name: "Delete" });
      const moveItem = layout.menu.getByRole("menuitem", { name: "Move down" });
      await expect(deleteItem).toBeEnabled();
      await expect(moveItem).toBeEnabled();
      const moveColor = await moveItem.evaluate((item) => {
        return getComputedStyle(item).color;
      });
      await expect(deleteItem).toHaveCSS("color", moveColor);
      await page.keyboard.press("Escape");
      await layout.choose(beside);
      await layout.select("c");
      await layout.choose(beside);
      await layout.choose("Move left");
      await page.keyboard.press("Escape");
      await layout.expectLayout([{ row: [["a"], ["b", "c"]] }, "d"]);
      await expect(
        page.getByText("Column 2 of 2, block 2 of 2"),
      ).toBeAttached();
    });

    await test.step("two by two", async () => {
      await page.keyboard.press("Alt+Shift+ArrowDown");
      await layout.select("d");
      await layout.choose(beside);
      await layout.expectLayout([
        { row: [["a"], ["b"]] },
        { row: [["c"], ["d"]] },
      ]);
    });

    await test.step("four in a row", async () => {
      await layout.select("c");
      await page.keyboard.press("Alt+Shift+ArrowUp");
      await layout.choose(beside);
      await layout.select("d");
      await layout.choose(beside);
      await layout.expectLayout([{ row: [["a"], ["b"], ["c"], ["d"]] }]);
    });
  });

  test("a gadget that moves keeps what someone did in it", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = _createLayoutPage({ page, devPage });
    const button = layout.getBlock("b").getByRole("button");
    await button.click();
    await expect(button).toHaveText("Pressed 1 times");

    await layout.dropAt("b", { on: "a", x: 0.97, y: 0.5 });
    await expect(button).toHaveText("Pressed 1 times");
    // A copy is a gadget of its own.
    await page.getByLabel("Page content").focus();
    await layout.choose("Duplicate");
    await expect(
      page.locator("[data-page-row]").getByRole("button"),
    ).toHaveText(["Pressed 0 times", "Pressed 1 times", "Pressed 0 times"]);
  });

  test("a keyboard menu stays on screen after a viewport change", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const [first, second, third] = makeSampleGadgets(["first", "second", "third"]);
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [first, second, third],
    });
    await page.setViewportSize({ width: 400, height: 480 });
    const block = page.locator('[contenteditable] [data-tile-id="third"]');
    const menu = page.getByRole("menu", { name: "Block options" });
    await expect(async () => {
      await block.getByRole("button").focus();
      await page.keyboard.press("Escape");
      await expect(block).toHaveClass(/ProseMirror-selectednode/);
      await page.keyboard.press("Shift+F10");
      await expect(menu).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 10000 });
    await expect(menu).toBeInViewport({ ratio: 1 });
    await expect(menu.locator(":focus")).toHaveCount(1);
  });

  test("a paragraph between a row and a box has even spacing", async ({
    page,
    e2eWorkerDb,
  }) => {
    const paragraph = (id: string, spaceAbove?: number) => ({
      type: "paragraph" as const,
      id,
      content: [{ type: "text" as const, text: id }],
      ...(spaceAbove === undefined ? {} : { spaceAbove }),
    });
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "row",
          id: "row",
          columns: Array.from({ length: 6 }, (_, index) => ({
            id: `column-${index}`,
            width: 200,
            blocks: [paragraph(`column-text-${index}`)],
          })),
        },
        paragraph("between", 12),
        {
          type: "container",
          id: "box",
          surface: "info",
          blocks: [paragraph("box-text")],
        },
      ],
    });
    const bounds = await Promise.all(
      ["row", "between", "box"].map((id) =>
        page.locator(`[contenteditable] [data-tile-id="${id}"]`).boundingBox(),
      ),
    );
    const [row, between, box] = bounds;
    expect(row).not.toBeNull();
    expect(between).not.toBeNull();
    expect(box).not.toBeNull();
    const afterRow = between!.y - (row!.y + row!.height);
    const beforeBox = box!.y - (between!.y + between!.height);
    expect(afterRow - 12).toBeCloseTo(beforeBox, 1);
  });

  test("a short row keeps its column gap and inner grip reachable", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            {
              id: "left",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "left-text",
                  content: [{ type: "text", text: "Left" }],
                },
              ],
            },
            {
              id: "right",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "right-text",
                  content: [{ type: "text", text: "Right" }],
                },
              ],
            },
          ],
        },
      ],
    });
    const gap = page.getByRole("separator", { name: /Column width/ });
    for (const x of [0.05, 0.25, 0.5, 0.75, 0.95]) {
      const point = await getPointIn(gap, { x, y: 0.5 });
      await page.mouse.move(point.x, point.y);
      expect(
        await page.evaluate(({ x, y }) => {
          return document.elementFromPoint(x, y)?.getAttribute("role");
        }, point),
      ).toBe("separator");
    }
    const firstBlock = page.locator('[data-tile-id="left-text"]');
    const secondBlock = page.locator('[data-tile-id="right-text"]');
    await secondBlock.hover();
    const innerGrip = page
      .locator('[data-block-handles="inner"]')
      .getByRole("button", { name: "Move and options" });
    await expect(innerGrip).toBeVisible();
    const gripBounds = (await innerGrip.boundingBox())!;
    const blockBounds = (await secondBlock.boundingBox())!;
    const gapBounds = (await gap.boundingBox())!;
    const firstBounds = (await firstBlock.boundingBox())!;
    expect(gapBounds.width).toBe(32);
    expect(gripBounds.width).toBe(24);
    expect(Math.abs(firstBounds.width - blockBounds.width)).toBeLessThan(1);
    expect(firstBounds.x + firstBounds.width).toBeLessThanOrEqual(gapBounds.x);
    expect(gripBounds.x + gripBounds.width).toBeLessThanOrEqual(blockBounds.x);
    expect(gapBounds.x + gapBounds.width).toBeLessThanOrEqual(gripBounds.x);
    await innerGrip.click();
    await expect(page.getByRole("menu", { name: "Block options" })).toBeVisible();
  });

  test("an Arabic short row keeps its column gap and inner grip reachable", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      language: "ar",
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            {
              id: "left",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "left-text",
                  content: [{ type: "text", text: "Left" }],
                },
              ],
            },
            {
              id: "right",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "right-text",
                  content: [{ type: "text", text: "Right" }],
                },
              ],
            },
          ],
        },
      ],
    });
    const gap = page.getByRole("separator", { name: /عرض العمود/ });
    for (const x of [0.05, 0.25, 0.5, 0.75, 0.95]) {
      const point = await getPointIn(gap, { x, y: 0.5 });
      await page.mouse.move(point.x, point.y);
      expect(
        await page.evaluate(({ x, y }) => {
          return document.elementFromPoint(x, y)?.getAttribute("role");
        }, point),
      ).toBe("separator");
    }
    const firstBlock = page.locator('[data-tile-id="left-text"]');
    const secondBlock = page.locator('[data-tile-id="right-text"]');
    await secondBlock.hover();
    const innerGrip = page
      .locator('[data-block-handles="inner"]')
      .getByRole("button", { name: "تحريك وخيارات" });
    await expect(innerGrip).toBeVisible();
    const gripBounds = (await innerGrip.boundingBox())!;
    const blockBounds = (await secondBlock.boundingBox())!;
    const gapBounds = (await gap.boundingBox())!;
    const firstBounds = (await firstBlock.boundingBox())!;
    expect(gapBounds.width).toBe(32);
    expect(gripBounds.width).toBe(24);
    expect(Math.abs(firstBounds.width - blockBounds.width)).toBeLessThan(1);
    expect(gapBounds.x + gapBounds.width).toBeLessThanOrEqual(firstBounds.x);
    expect(blockBounds.x + blockBounds.width).toBeLessThanOrEqual(gripBounds.x);
    expect(gripBounds.x + gripBounds.width).toBeLessThanOrEqual(gapBounds.x);
    await innerGrip.click();
    await expect(page.getByRole("menu", { name: "خيارات الكتلة" })).toBeVisible();
    await page.keyboard.press("Escape");

    const from = await getPointIn(gap, { x: 0.9, y: 0.5 });
    const to = {
      x: from.x - (firstBounds.width + blockBounds.width) / 6 - 5,
      y: from.y,
    };
    await dragMouse(page, { from, to });
    expect(getColumnWidths((await devPage.read()).blocks)).toEqual([[800, 400]]);
    const firstAfter = (await firstBlock.boundingBox())!;
    const secondAfter = (await secondBlock.boundingBox())!;
    expect(Math.abs(firstAfter.width - 2 * secondAfter.width)).toBeLessThan(1);
  });

  test("six columns fit inside nested callouts on a desktop page", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const columns = Array.from({ length: 6 }, (_, index) => ({
      id: `column-${index}`,
      width: 200,
      blocks: [
        {
          type: "paragraph",
          id: `text-${index}`,
          content: [{ type: "text", text: "Word" }],
        },
      ],
    }));
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "container",
          id: "outer",
          surface: "info",
          maxWidth: "narrow",
          blocks: [
            {
              type: "container",
              id: "inner",
              surface: "info",
              blocks: [{ type: "row", id: "nested", columns }],
            },
          ],
        },
      ],
    });
    const layout = _createLayoutPage({ page, devPage });
    const row = layout.getBlock("nested");
    const rowBounds = (await row.boundingBox())!;
    expect(rowBounds.width).toBeLessThan(380);
    const blocks = row.locator("[data-page-column] p");
    await expect(blocks).toHaveCount(6);
    const first = (await blocks.first().boundingBox())!;
    for (const block of await blocks.all()) {
      const bounds = (await block.boundingBox())!;
      expect(bounds.y).toBe(rowBounds.y);
      expect(bounds.width).toBeGreaterThan(0);
      expect(bounds.width).toBeCloseTo(first.width, 0);
      expect(bounds.x + bounds.width - rowBounds.x - rowBounds.width)
        .toBeLessThan(1);
    }
    const gaps = row.getByRole("separator", { name: /Column width/ });
    await expect(gaps).toHaveCount(5);
    await gaps.last().focus();
    await page.keyboard.press("Shift+ArrowLeft");
    const stored = (await devPage.read()).blocks[0];
    const adjusted = [200, 200, 200, 200, 188, 212];
    expect(stored).toMatchObject({
      blocks: [{ blocks: [{ columns: adjusted.map((width) => ({ width })) }] }],
    });
  });

  test("padded callouts fit in dense columns and leave neighboring controls reachable", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const columns = Array.from({ length: 20 }, (_, index) => {
      const paragraph = {
        type: "paragraph",
        id: `text-${index}`,
        content: [{ type: "text", text: index === 17 ? "Keep this note" : "i" }],
      };
      const block = index === 17 || index === 19
        ? { type: "container", id: `box-${index}`, surface: "info", blocks: [paragraph] }
        : paragraph;
      return { id: `column-${index}`, width: 60, blocks: [block] };
    });
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [{ type: "row", id: "padded-row", columns }],
    });
    const layout = _createLayoutPage({ page, devPage });
    const row = layout.getBlock("padded-row");
    const track = (index: number) => layout.getBlock(`column-${index}`);
    for (const index of [17, 19]) {
      const column = (await track(index).boundingBox())!;
      for (const id of [`box-${index}`, `text-${index}`]) {
        const child = (await layout.getBlock(id).boundingBox())!;
        expect(child.width).toBeGreaterThan(0);
        expect(child.x).toBeGreaterThanOrEqual(column.x);
        expect(child.x + child.width - column.x - column.width).toBeLessThan(0.5);
      }
    }

    await layout.getBlock("text-19").hover();
    const grip = page
      .locator('[data-block-handles="inner"]')
      .getByRole("button", { name: "Move and options" });
    const gap = track(19).getByRole("separator");
    const [gripBounds, gapBounds] = await Promise.all([
      grip.boundingBox(), gap.boundingBox(),
    ]);
    expect(gapBounds!.x + gapBounds!.width - gripBounds!.x).toBeLessThan(0.5);
    for (const index of [18, 19]) {
      const separator = track(index).getByRole("separator");
      const point = await getPointIn(separator, { x: 0.5, y: 0.5 });
      expect(
        await page.evaluate(({ x, y }) => {
          return document.elementFromPoint(x, y)?.getAttribute("role");
        }, point),
      ).toBe("separator");
    }
    await grip.click();
    await expect(page.getByRole("menu", { name: "Block options" })).toBeVisible();
    await page.keyboard.press("Escape");
    await layout.getBlock("box-19").hover({ position: { x: 5, y: 20 } });
    await grip.click();
    await expect(page.getByRole("menuitemradio", { name: "Info" })).toBeVisible();
    await expect(row.locator(":scope > [data-page-column]")).toHaveCount(20);
    expect(await layout.getWidths()).toEqual([Array.from({ length: 20 }, () => 60)]);
  });

  for (const language of [undefined, "ar"] as const) {
    const rtl = language === "ar";
    test(`a scrolled compact column keeps separate grip and resize targets in ${rtl ? "RTL" : "LTR"}`, async ({
      page,
      e2eWorkerDb,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const columns = Array.from({ length: 20 }, (_, index) => {
        const block = index === 19
          ? {
              type: "list",
              id: "wide-list",
              list: {
                ordered: false,
                items: [{ content: [{ type: "text", text: "i" }] }],
              },
            }
          : {
              type: "paragraph",
              id: `text-${index}`,
              content: [{ type: "text", text: "i" }],
            };
        return { id: `column-${index}`, width: 60, blocks: [block] };
      });
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        language,
        blocks: [{ type: "row", id: "scroll-row", columns }],
      });
      const layout = _createLayoutPage({ page, devPage });
      const column = layout.getBlock("column-19");
      const content = column.locator("[data-page-column-content]");
      const list = layout.getBlock("wide-list");
      const gap = column.getByRole("separator");
      const grip = page
        .locator('[data-block-handles="inner"]')
        .getByRole("button", { name: rtl ? "تحريك وخيارات" : "Move and options" });
      const direction = rtl ? -1 : 1;
      const columnBefore = await column.boundingBox();
      const listBefore = (await list.boundingBox())!;
      const pointer = await getPointIn(content, { x: 0.5, y: 0.35 });
      await page.mouse.move(pointer.x, pointer.y);
      await expect(grip).toBeVisible();
      await page.mouse.wheel(direction * 10, 0);
      await expect
        .poll(async () => {
          return (listBefore.x - (await list.boundingBox())!.x) * direction;
        })
        .toBeGreaterThan(8);
      expect(await column.boundingBox()).toEqual(columnBefore);

      await page.mouse.move(0, 0);
      await expect(grip).toBeHidden();
      await page.mouse.move(pointer.x, pointer.y);
      await expect(grip).toBeVisible();

      const gripPoint = await getPointIn(grip, { x: 0.5, y: 0.5 });
      const { x: gapX } = await getPointIn(gap, { x: rtl ? 0.35 : 0.65, y: 0.5 });
      const gapPoint = { x: gapX, y: gripPoint.y };
      await page.mouse.move(gapPoint.x, gapPoint.y);
      expect(
        await gap.evaluate((separator, { x, y }) => {
          const hit = document.elementFromPoint(x, y);
          return hit === separator
            ? "separator"
            : hit?.closest("button")?.getAttribute("aria-label");
        }, gapPoint),
      ).toBe("separator");

      await page.mouse.move(gripPoint.x, gripPoint.y);
      expect(
        await grip.evaluate((button, { x, y }) => {
          return button.contains(document.elementFromPoint(x, y));
        }, gripPoint),
      ).toBe(true);
      await page.mouse.click(gripPoint.x, gripPoint.y);
      await expect(
        page.getByRole("menu", { name: rtl ? "خيارات الكتلة" : "Block options" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");

      await dragMouse(page, {
        from: gapPoint,
        to: { x: gapPoint.x + 4 * direction, y: gapPoint.y },
      });
      const resized = (await layout.getWidths())[0]!;
      expect(resized[18]).toBeGreaterThan(60);
      expect(resized[18]! + resized[19]!).toBe(120);
    });
  }

  for (const { count, width, rowWidth, language } of [
    { count: 12, width: "narrow", rowWidth: 680, language: undefined },
    { count: 20, width: "standard", rowWidth: 880, language: "ar" },
  ] as const) {
    test(`an imported ${count}-column row fits and stays editable`, async ({
      page,
      e2eWorkerDb,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const share = 1200 / count;
      const ids = Array.from({ length: count }, (_, index) => `tile-${index}`);
      const paragraph = (id: string) => ({
        type: "paragraph",
        id,
        content: [{ type: "text", text: "i" }],
      });
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        language,
        width,
        blocks: [
          paragraph("source"),
          {
            type: "row",
            id: "dense-row",
            columns: ids.map((id) => ({
              id: `column-${id}`,
              width: share,
              blocks: [paragraph(id)],
            })),
          },
        ],
      });
      const rtl = language === "ar";
      const gripName = rtl ? "تحريك وخيارات" : "Move and options";
      const layout = _createLayoutPage({ page, devPage });
      const row = layout.getBlock("dense-row");
      const columns = row.locator(":scope > [data-page-column]");
      await expect(columns).toHaveCount(count);
      const measure = () =>
        columns.evaluateAll((elements) => {
          return elements.map((element) => {
            const { left, right, top, width } = element.getBoundingClientRect();
            return { left, right, top, width };
          });
        });
      const rowBox = (await row.boundingBox())!;
      expect(rowBox.width).toBeCloseTo(rowWidth, 0);
      const boxes = await measure();
      const first = boxes[0]!;
      const last = boxes.at(-1)!;
      const left = rtl ? last.left : first.left;
      const right = rtl ? first.right : last.right;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(1440);
      expect(Math.abs(right - rowBox.x - rowBox.width)).toBeLessThan(1);
      expect(Math.abs(rowBox.x - left)).toBeLessThan(1);
      for (const box of boxes) {
        expect(box.top).toBe(first.top);
        expect(box.width).toBeGreaterThan(0);
        expect(box.width).toBeCloseTo(first.width, 0);
      }
      expect(await layout.getWidths()).toEqual([ids.map(() => share)]);

      const gaps = row.getByRole("separator", {
        name: rtl ? /عرض العمود/ : /Column width/,
      });
      await expect(gaps).toHaveCount(count - 1);
      const gap = gaps.last();
      const laterBlock = layout.getBlock(ids.at(-1)!);
      await laterBlock.hover();
      const grip = page
        .locator('[data-block-handles="inner"]')
        .getByRole("button", { name: gripName });
      const gripBox = (await grip.boundingBox())!;
      const gapBox = (await gap.boundingBox())!;
      expect(gripBox.width).toBeGreaterThanOrEqual(16);
      expect(gripBox.height).toBe(24);
      expect(gapBox.width).toBeGreaterThanOrEqual(16);
      if (rtl) {
        expect(last.right - gripBox.x).toBeLessThan(0.5);
        expect(gripBox.x + gripBox.width - gapBox.x).toBeLessThan(0.5);
      } else {
        expect(gripBox.x + gripBox.width - last.left).toBeLessThan(0.5);
        expect(gapBox.x + gapBox.width - gripBox.x).toBeLessThan(0.5);
      }
      const point = await getPointIn(gap, { x: 0.5, y: 0.5 });
      expect(
        await page.evaluate(({ x, y }) => {
          return document.elementFromPoint(x, y)?.getAttribute("role");
        }, point),
      ).toBe("separator");
      await grip.click();
      await expect(
        page.getByRole("menu", { name: rtl ? "خيارات الكتلة" : "Block options" }),
      ).toBeVisible();
      await page.keyboard.press("Escape");

      await gap.focus();
      await page.keyboard.press("Shift+ArrowRight");
      const adjusted = ids.map(() => share);
      adjusted[count - 2] = share + (rtl ? -12 : 12);
      adjusted[count - 1] = share + (rtl ? 12 : -12);
      expect(await layout.getWidths()).toEqual([adjusted]);
      const resized = await measure();
      expect(resized.at(-1)!.width / resized.at(-2)!.width).toBeCloseTo(
        adjusted.at(-1)! / adjusted.at(-2)!,
        2,
      );
      await page.keyboard.press("ControlOrMeta+z");
      expect(await layout.getWidths()).toEqual([ids.map(() => share)]);

      const from = await getPointIn(gap, { x: 0.5, y: 0.5 });
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (const dx of [3, 4]) {
        await page.mouse.move(from.x + dx, from.y);
        await expect
          .poll(async () => {
            const current = await getPointIn(gap, { x: 0.5, y: 0.5 });
            return Math.abs(current.x - from.x - dx);
          })
          .toBeLessThan(0.65);
      }
      await page.mouse.up();
      const widthsAfterDrag = (await layout.getWidths())[0]!;
      expect(widthsAfterDrag.slice(0, -2)).toEqual(ids.slice(0, -2).map(() => share));
      expect((widthsAfterDrag[count - 2]! - share) * (rtl ? -1 : 1)).toBeGreaterThan(0);
      expect(widthsAfterDrag[count - 2]! + widthsAfterDrag[count - 1]!).toBe(2 * share);
      await page.keyboard.press("ControlOrMeta+z");
      expect(await layout.getWidths()).toEqual([ids.map(() => share)]);

      const startEdge = { x: rtl ? 0.98 : 0.02, y: 0.5 };
      const firstBlock = layout.getBlock(ids[0]!);
      await dragBlock(page, {
        block: laterBlock,
        gripName,
        getTarget: () => getPointIn(firstBlock, startEdge),
      });
      const movedIds = [ids.at(-1)!, ...ids.slice(0, -1)];
      const { blocks } = await devPage.read();
      const movedRow = blocks.find((block) => block.id === "dense-row");
      expect(movedRow).toMatchObject({
        columns: movedIds.map((id) => ({
          id: `column-${id}`,
          width: share,
          blocks: [expect.objectContaining({ id })],
        })),
      });

      await dragBlock(page, {
        block: layout.getBlock("source"),
        gripName,
        getTarget: () => getPointIn(laterBlock, startEdge),
      });
      const afterDrop = (await devPage.read()).blocks.find(
        (block) => block.id === "dense-row",
      );
      expect(afterDrop).toMatchObject({
        columns: movedIds.map((id) => ({ id: `column-${id}`, width: share })),
      });

      if (rtl) {
        await page.setViewportSize({ width: 1000, height: 900 });
        await expect
          .poll(async () => (await row.boundingBox())!.width)
          .toBeLessThan(rowWidth);
        const middleBlock = layout.getBlock(ids[10]!);
        await middleBlock.hover({ position: { x: 1, y: 10 } });
        const blockBox = (await middleBlock.boundingBox())!;
        const adaptedGrip = (await grip.boundingBox())!;
        expect(Math.abs(adaptedGrip.x - blockBox.x - blockBox.width)).toBeLessThan(
          0.5,
        );
        expect(adaptedGrip.width).toBeLessThan(gripBox.width);
        await grip.click();
        await expect(
          page.getByRole("menu", { name: "خيارات الكتلة" }),
        ).toBeVisible();
      }
    });
  }

  test("a gap stops at common splits, by mouse and by arrow key", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [a, b] = FOUR_GADGETS;
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            { id: "column-1", width: 600, blocks: [a] },
            { id: "column-2", width: 600, blocks: [b] },
          ],
        },
      ],
    });
    const layout = _createLayoutPage({ page, devPage });
    const gap = page.getByRole("separator", { name: /Column width/ });
    const badge = page.locator("[data-size-badge]");

    await test.step("a drag close to two thirds stops on it", async () => {
      const first = (await layout.getBlock("a").boundingBox())!;
      const second = (await layout.getBlock("b").boundingBox())!;
      const from = await getPointIn(gap, { x: 0.5, y: 0.5 });
      await dragMouse(page, {
        from,
        to: { x: from.x + (first.width + second.width) / 6 + 5, y: from.y },
        whileDragging: async () => {
          await expect(badge).toHaveText("2/3 and 1/3");
        },
      });
      await expect(badge).toHaveCount(0);
      expect(await layout.getWidths()).toEqual([[800, 400]]);
      const firstAfter = (await layout.getBlock("a").boundingBox())!;
      const secondAfter = (await layout.getBlock("b").boundingBox())!;
      expect(Math.abs(firstAfter.width - 2 * secondAfter.width)).toBeLessThan(1);
    });

    await test.step("with Alt the gap follows an off-center press in both directions", async () => {
      const from = await getPointIn(gap, { x: 0.1, y: 0.5 });
      const center = await getPointIn(gap, { x: 0.5, y: 0.5 });
      const firstColumn = (await layout.getBlock("a").boundingBox())!;
      const secondColumn = (await layout.getBlock("b").boundingBox())!;
      const nearHalf = 5 - (firstColumn.width + secondColumn.width) / 6;
      await page.keyboard.down("Alt");
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (const dx of [24, nearHalf]) {
        await page.mouse.move(from.x + dx, from.y, { steps: 6 });
        await expect
          .poll(async () => {
            const current = await getPointIn(gap, { x: 0.5, y: 0.5 });
            return Math.abs(current.x - center.x - dx);
          })
          .toBeLessThan(2);
      }
      await page.mouse.up();
      await page.keyboard.up("Alt");
      const first = (await layout.getWidths())[0]?.[0];
      expect(first).not.toBe(600);
      expect(first).toBeGreaterThan(580);
      expect(first).toBeLessThan(620);
      await page.keyboard.press("ControlOrMeta+z");
      expect(await layout.getWidths()).toEqual([[800, 400]]);
    });

    await test.step("arrow keys go to the next stop, or 1%", async () => {
      await gap.focus();
      await page.keyboard.press("ArrowLeft");
      await expect(gap).toHaveAttribute("aria-valuetext", "1/2 and 1/2");
      await page.keyboard.press("Shift+ArrowRight");
      await expect(gap).toHaveAttribute("aria-valuenow", "51");
      expect(await layout.getWidths()).toEqual([[612, 588]]);
      await page.keyboard.press("Escape");
      await layout.choose("Make columns equal");
      expect(await layout.getWidths()).toEqual([[600, 600]]);
    });
  });

  test("a callout takes blocks in, and Enter leaves it", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, { e2eWorkerDb });
    const layout = _createLayoutPage({ page, devPage });
    const text = page.getByLabel("Page content");

    await text.click();
    await page.keyboard.type("Before");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/callout");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Beds are full");
    await layout.expectLayout(["Before", { box: ["Beds are full"] }]);

    // The page learns about a click a moment later.
    await expect(async () => {
      await text.getByText("Before").click();
      await page.keyboard.press("Escape");
      await expect(text.locator(".ProseMirror-selectednode")).toHaveText(
        "Before",
        { timeout: 500 },
      );
    }).toPass();
    await page.keyboard.press("Alt+Shift+ArrowDown");
    await expect(page.getByText("In the callout, block 1 of 2")).toBeAttached();

    // The callout around the block, and then a line below that.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Shift+F10");
    await page.getByRole("menuitemradio", { name: "Warning" }).click();
    await expect(
      page.getByRole("menuitemradio", { name: "Warning" }),
    ).toBeChecked();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Enter");
    await page.keyboard.type("After");

    await layout.expectLayout([{ box: ["Before", "Beds are full"] }, "After"]);
    expect((await devPage.read()).blocks[0]).toMatchObject({
      surface: "warning",
    });
  });

  test("Arabic mirrors dropping and moving", async ({ page, e2eWorkerDb }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
      language: "ar",
    });
    const layout = _createLayoutPage({ page, devPage });

    await dragBlock(page, {
      block: layout.getBlock("b"),
      gripName: "تحريك وخيارات",
      getTarget: () => {
        return getPointIn(layout.getBlock("a"), { x: 0.03, y: 0.5 });
      },
    });

    await layout.expectLayout([{ row: [["a"], ["b"]] }, "c", "d"]);
    const first = await getPointIn(layout.getBlock("a"), { x: 0, y: 0 });
    const second = await getPointIn(layout.getBlock("b"), { x: 0, y: 0 });
    expect(first.x).toBeGreaterThan(second.x);
  });

  test("Arabic block menus show shortcut modifiers before the arrow", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
      language: "ar",
    });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await page.locator('[contenteditable] [data-tile-id="a"]').hover();
    await page.getByRole("button", { name: "تحريك وخيارات" }).click();
    const menu = page.getByRole("menu", { name: "خيارات الكتلة" });
    const shortcut = menu.getByText(/↑$/);
    await expect(shortcut).toBeVisible();

    const characterPositions = await shortcut.evaluate((element) => {
      const first = element.firstChild!;
      const last = element.lastChild!;
      const length = last.textContent!.length;
      const range = document.createRange();
      range.setStart(first, 0);
      range.setEnd(first, 1);
      const modifier = range.getBoundingClientRect().left;
      range.setStart(last, length - 1);
      range.setEnd(last, length);
      return { modifier, arrow: range.getBoundingClientRect().left };
    });
    expect(characterPositions.modifier).toBeLessThan(characterPositions.arrow);
  });

  test("a disabled menu activation leaves a temporary add line in place", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = _createLayoutPage({ page, devPage });
    await layout.select("a");
    await page.keyboard.press("Shift+F10");
    await expect(layout.menu.locator(":focus")).toHaveCount(1);

    await layout.getBlock("a").hover();
    const add = page.getByRole("button", { name: "Add below" });
    // A semantic button activation can arrive without a pointer press.
    await add.evaluate((button) => {
      button.click();
    });
    const temporary = page.getByLabel("Page content").getByText("/", {
      exact: true,
    });
    await expect(temporary).toBeVisible();
    const disabled = layout.menu.getByRole("menuitem", {
      name: "Less space above",
    });
    await expect(disabled).toBeDisabled();

    await disabled.evaluate((button) => {
      button.click();
    });
    await expect(temporary).toBeVisible();
    await expect(layout.menu).toBeVisible();
  });

  test("columns stack on a narrow page and keep their widths", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = _createLayoutPage({ page, devPage });
    await layout.dropAt("b", { on: "a", x: 0.97, y: 0.5 });

    await page.setViewportSize({ width: 500, height: 800 });

    await expect
      .poll(async () => {
        const first = await getPointIn(layout.getBlock("a"), { x: 0, y: 1 });
        const second = await getPointIn(layout.getBlock("b"), { x: 0, y: 0 });
        return second.y - first.y;
      })
      .toBeGreaterThan(0);
    await expect(
      page.getByRole("separator", { name: /Column width/ }),
    ).toBeHidden();
    expect(await layout.getWidths()).toEqual([[600, 600]]);

    await layout.dropAt("c", { on: "b", x: 0.5, y: 0.8 });
    await layout.expectLayout([{ row: [["a"], ["b", "c"]] }, "d"]);
  });
});

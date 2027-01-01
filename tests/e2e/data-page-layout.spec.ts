import { expect, test } from "./fixtures/e2e.fixture";
import { FOUR_GADGETS, createLayoutPage } from "./helpers/createLayoutPage";
import {
  dragBlock,
  dragMouse,
  getDistance,
  getPointIn,
  makeSampleGadgets,
} from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";

test.describe("Data page: arranging blocks", () => {
  test("three layouts by mouse, and one undo for one drop", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = createLayoutPage({ page, devPage });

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
    const layout = createLayoutPage({ page, devPage });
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
    const layout = createLayoutPage({ page, devPage });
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
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: makeSampleGadgets(["first", "second", "third"]),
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
    const paragraph = (options: { id: string; spaceAbove?: number }) => {
      const { id, spaceAbove } = options;
      return {
        type: "paragraph" as const,
        id,
        content: [{ type: "text" as const, text: id }],
        ...(spaceAbove === undefined ? {} : { spaceAbove }),
      };
    };
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "row",
          id: "row",
          columns: Array.from({ length: 6 }, (_, index) => {
            return {
              id: `column-${index}`,
              width: 200,
              blocks: [paragraph({ id: `column-text-${index}` })],
            };
          }),
        },
        paragraph({ id: "between", spaceAbove: 12 }),
        {
          type: "container",
          id: "box",
          surface: "info",
          blocks: [paragraph({ id: "box-text" })],
        },
      ],
    });
    const bounds = await Promise.all(
      ["row", "between", "box"].map((id) => {
        return page
          .locator(`[contenteditable] [data-tile-id="${id}"]`)
          .boundingBox();
      }),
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
        await page.evaluate(({ x: px, y: py }) => {
          return document.elementFromPoint(px, py)?.getAttribute("role");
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
    await expect(
      page.getByRole("menu", { name: "Block options" }),
    ).toBeVisible();
  });
});

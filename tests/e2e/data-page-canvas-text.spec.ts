import { expect, test } from "./fixtures/e2e.fixture";
import {
  AREA,
  createCanvasPage,
  makeLine,
} from "./helpers/dataPageCanvasHelpers";
import { getPointIn, makeSampleGadgets } from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

test.describe("Data page: canvas areas", () => {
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
              blocks: [makeLine({ id: "alone", text: "Staff are short" })],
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
      '[contenteditable] [data-tile-id="note"] > [class*="canvasItemContent"]',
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
    const getInset = async ({ item, line }: { item: string; line: string }) => {
      const outer = await getBox(`[data-tile-id="${item}"]`);
      const inner = await getBox(`[data-tile-id="${line}"]`);
      return { x: inner.x - outer.x, y: inner.y - outer.y };
    };
    const inset = await getInset({ item: "note", line: "words" });
    const plainInset = await getInset({ item: "plain", line: "alone" });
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
                makeLine({ id: "words", text: "Beds are full" }),
                makeLine({ id: "next", text: "Staff are short" }),
              ],
            },
          ],
        },
      ],
    });
    const canvas = createCanvasPage({ page, devPage });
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

  [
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
  ].forEach(({ name, target, lands }) => {
    test(`a word dragged onto an area and let go ${name}`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const blocks: DataPageDocument.Block[] = [
        makeLine({ id: "above", text: "Wards" }),
        { ...AREA, type: "canvas", items: [AREA.items[0]!] },
      ];
      const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks });
      const canvas = createCanvasPage({ page, devPage });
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
  });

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
            blocks: [makeLine({ id: "more", text: "Staff are short" })],
          },
        ],
      },
      makeLine({ id: "after", text: "Below the area" }),
    ];
    const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks });
    const canvas = createCanvasPage({ page, devPage });
    const getPointInLine = async (options: { id: string; inset: number }) => {
      const { id, inset } = options;
      const start = await getPointIn(canvas.getBlock(id), { x: 0, y: 0.5 });
      return { x: start.x + inset, y: start.y };
    };

    const anchor = await getPointInLine({ id: "words", inset: 30 });
    const head = await getPointInLine({ id: "more", inset: 70 });
    await page.mouse.click(anchor.x, anchor.y);
    await page.keyboard.down("Shift");
    await page.mouse.click(head.x, head.y);
    await page.keyboard.up("Shift");
    const from = await getPointInLine({ id: "words", inset: 70 });
    const to = await getPointInLine({ id: "after", inset: 30 });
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

import { prop } from "@avandar/utils";
import { expect, test } from "./fixtures/e2e.fixture";
import { createCanvasPage, makeLine } from "./helpers/dataPageCanvasHelpers";
import { getPointIn, makeSampleGadgets } from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import type { Locator, Page } from "@playwright/test";

/** A large item, with a gadget standing in for a map. */
const COVER = {
  id: "cover",
  x: 0,
  y: 0,
  width: 700,
  height: 380,
  blocks: makeSampleGadgets(["a"]),
};

/** A small text that lies wholly inside `COVER`. */
const NOTE = {
  id: "note",
  x: 120,
  y: 40,
  width: 400,
  height: 100,
  blocks: [makeLine({ id: "words", text: "Beds are full" })],
};

/** A text above `LOW_COVER`, so that its words can be clicked. */
const ABOVE = {
  id: "above",
  x: 120,
  y: 0,
  width: 400,
  height: 80,
  blocks: [makeLine({ id: "first", text: "Wards" })],
};

/** A large item that leaves the top of its area free. */
const LOW_COVER = { ...COVER, y: 100, height: 280 };

/**
 * Whether the focus color is painted anywhere in a part of the screen. Frames
 * take no presses, so only the pixels say what can be seen. The color is made
 * opaque magenta, which nothing else on the page is.
 */
async function _isPainted({
  page,
  clip,
}: {
  page: Page;
  clip: { x: number; y: number; width: number; height: number };
}): Promise<boolean> {
  await page.addStyleTag({
    content: "* { --ava-border-focus: #f0f !important; }",
  });
  const image = await page.screenshot({ clip, scale: "css" });
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob(),
    );
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return Array.from({ length: data.length / 4 }, (_, pixel) => {
      const [red, green, blue] = data.subarray(pixel * 4);
      return red! > 200 && green! < 80 && blue! > 200;
    }).includes(true);
  }, image.toString("base64"));
}

/** Whether a frame is painted on every side of an item, 5 pixels outside it. */
async function _isFramed({
  page,
  item,
}: {
  page: Page;
  item: Locator;
}): Promise<boolean> {
  const { x, y, width, height } = (await item.boundingBox())!;
  const middle = { x: x + width / 2, y: y + height / 2 };
  const painted = await Promise.all(
    [
      { x: x - 7, y: middle.y, width: 5, height: 1 },
      { x: x + width + 2, y: middle.y, width: 5, height: 1 },
      { x: middle.x, y: y - 7, width: 1, height: 5 },
      { x: middle.x, y: y + height + 2, width: 1, height: 5 },
    ].map(async (strip) => {
      return _isPainted({ page, clip: strip });
    }),
  );
  return painted.every(Boolean);
}

/**
 * Whether the frame's line shows across the square that marks the corner of an
 * item. The part of the screen looked at lies inside the square.
 */
async function _isCornerCrossed({
  page,
  item,
}: {
  page: Page;
  item: Locator;
}): Promise<boolean> {
  const { x, y, width, height } = (await item.boundingBox())!;
  return _isPainted({
    page,
    clip: {
      x: x + width + 1,
      y: y + height + 1,
      width: 4,
      height: 4,
    },
  });
}

/** The id of the canvas item that gets a press at a point. */
async function _getItemAt({
  page,
  point,
}: {
  page: Page;
  point: { x: number; y: number };
}): Promise<string | undefined> {
  return page.evaluate(({ x, y }) => {
    return document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>("[data-page-canvas-item]")?.dataset.tileId;
  }, point);
}

/** The id of the canvas item that can be seen where the caret is. */
async function _getItemAtCaret(page: Page): Promise<string | undefined> {
  const point = await page.evaluate(() => {
    const range = window.getSelection()!.getRangeAt(0);
    const { x, y, height } = range.getBoundingClientRect();
    return { x, y: y + height / 2 };
  });
  return _getItemAt({ page, point });
}

/** Selects the area from its buttons, and then its first item. */
async function _selectFirstItem(page: Page): Promise<void> {
  await page
    .getByRole("toolbar", { name: "Add to this area" })
    .getByRole("button", { name: "Text" })
    .focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Tab");
  await page.mouse.move(0, 0);
}

test.describe("Data page: what lies on what on a canvas area", () => {
  test("the keyboard shows a covered item's frame and caret", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        { type: "canvas", id: "area", height: 400, items: [NOTE, COVER] },
      ],
    });
    const canvas = createCanvasPage({ page, devPage });
    const note = canvas.getBlock("note");
    const getItemAtWords = async () => {
      return _getItemAt({
        page,
        point: await getPointIn(canvas.getBlock("words"), { x: 0.05, y: 0.5 }),
      });
    };
    await _selectFirstItem(page);

    await test.step("the frame is above what covers the item", async () => {
      await expect(note).toHaveClass(/ProseMirror-selectednode/);
      await expect
        .poll(() => {
          return _isFramed({ page, item: note });
        })
        .toBe(true);
      await expect
        .poll(() => {
          return _isCornerCrossed({ page, item: note });
        })
        .toBe(false);
      // The contents keep their place, and so does what a press reaches.
      expect(await getItemAtWords()).toBe("cover");
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => {
          return _isFramed({ page, item: note });
        })
        .toBe(true);
    });

    await test.step("the caret and new words can be seen", async () => {
      await page.keyboard.press("Enter");
      await expect
        .poll(() => {
          return _getItemAtCaret(page);
        })
        .toBe("note");
      await page.keyboard.type(" now");
      expect(await _getItemAtCaret(page)).toBe("note");
    });

    await test.step("leaving puts the order back", async () => {
      await page.keyboard.press("Escape");
      expect(await getItemAtWords()).toBe("cover");
      await expect
        .poll(() => {
          return _isFramed({ page, item: note });
        })
        .toBe(true);

      await page.keyboard.press("Enter");
      await expect.poll(getItemAtWords).toBe("note");
      // Nobody is in the page.
      await page.evaluate(() => {
        (document.activeElement as HTMLElement).blur();
      });
      await expect.poll(getItemAtWords).toBe("cover");
    });
  });

  test("an arrow key from another item's text shows the covered one", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "canvas",
          id: "area",
          height: 400,
          items: [ABOVE, { ...NOTE, y: 120 }, LOW_COVER],
        },
      ],
    });
    const canvas = createCanvasPage({ page, devPage });

    await canvas.getBlock("first").click();
    await page.keyboard.press("End");
    // Not every browser goes into the next item with the arrow to the side.
    await page.keyboard.press("ArrowDown");

    await expect
      .poll(() => {
        return _getItemAtCaret(page);
      })
      .toBe("note");
    const words = await getPointIn(canvas.getBlock("words"), {
      x: 0.05,
      y: 0.5,
    });

    await test.step("it stays in front while a link is typed", async () => {
      // Browsers differ in where the caret lands, but none at the line's start.
      await page.keyboard.press("Shift+ArrowLeft");
      await page.keyboard.press("Shift+ArrowLeft");
      // The toolbar's keys work once it is up.
      await expect(
        page.getByRole("toolbar", { name: "Text formatting" }),
      ).toBeVisible();
      await page.keyboard.press("ControlOrMeta+k");
      const field = page.getByRole("textbox", { name: "Link address" });
      await expect(field).toBeFocused();
      await page.keyboard.type("example.org");
      expect(await _getItemAt({ page, point: words })).toBe("note");
      await page.keyboard.press("Enter");
      await expect
        .poll(async () => {
          return JSON.stringify(await canvas.getItem("note"));
        })
        .toContain("https://example.org");
    });

    await canvas.getBlock("first").click();
    await expect
      .poll(() => {
        return _getItemAt({ page, point: words });
      })
      .toBe("cover");
  });

  test("send back still hides the words at once", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        { type: "canvas", id: "area", height: 400, items: [COVER, NOTE] },
      ],
    });
    const canvas = createCanvasPage({ page, devPage });

    await canvas.selectByEdge("note");
    await canvas.choose(["Send back"]);
    // The menu stays open, and would hide part of the frame.
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await page.mouse.move(0, 0);

    const words = await getPointIn(canvas.getBlock("words"), {
      x: 0.05,
      y: 0.5,
    });
    expect(await _getItemAt({ page, point: words })).toBe("cover");
    await expect
      .poll(() => {
        return _isFramed({ page, item: canvas.getBlock("note") });
      })
      .toBe(true);
  });

  test("writing beside a small item leaves it in sight", async ({
    page,
    e2eWorkerDb,
  }) => {
    const small = {
      ...NOTE,
      id: "small",
      x: 500,
      y: 200,
      width: 120,
      height: 60,
      blocks: [makeLine({ id: "number", text: "42" })],
    };
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "canvas",
          id: "area",
          height: 400,
          items: [{ ...NOTE, x: 0, width: 700, height: 340 }, small],
        },
      ],
    });
    const canvas = createCanvasPage({ page, devPage });
    const number = await getPointIn(canvas.getBlock("small"), {
      x: 0.5,
      y: 0.5,
    });

    await canvas.getBlock("words").click();
    expect(await _getItemAt({ page, point: number })).toBe("small");
    await page.keyboard.press("End");
    await page.keyboard.type(" now");
    expect(await _getItemAt({ page, point: number })).toBe("small");
  });

  test("looking at a covered item adds nothing to undo", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        { type: "canvas", id: "area", height: 400, items: [NOTE, COVER] },
      ],
    });
    const canvas = createCanvasPage({ page, devPage });
    await _selectFirstItem(page);
    await page.keyboard.press("ArrowRight");
    const moved = await canvas.getItem("note");

    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");

    expect(moved!.x).toBeGreaterThan(NOTE.x);
    expect(await canvas.getItem("note")).toMatchObject({ x: NOTE.x });
    expect((await canvas.getItems()).map(prop("id"))).toEqual([
      "note",
      "cover",
    ]);
  });
});

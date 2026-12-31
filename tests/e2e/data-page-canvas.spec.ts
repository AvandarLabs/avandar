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
import type { Page } from "@playwright/test";

/** What the browser makes of one of the app's color variables. */
async function _getColor({
  page,
  variable,
}: {
  page: Page;
  variable: string;
}): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement("span"));
    probe.style.color = `var(${name})`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, variable);
}

/** An item with a gadget that fills the whole area. */
const COVER = {
  id: "cover",
  x: 0,
  y: 0,
  width: 1200,
  height: 400,
  blocks: makeSampleGadgets(["drawing"]),
};

test.describe("Data page: canvas areas", () => {
  test("a page with a canvas area is stored exactly as it was", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [AREA, { type: "paragraph", id: "after", content: [] }],
    });
    const canvas = createCanvasPage({ page, devPage });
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
      blocks: [
        { ...AREA, items: [] },
        makeLine({ id: "after", text: "Below the area" }),
      ],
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
      await _getColor({ page, variable: "--ava-border-focus" }),
    );

    // Once nobody is in the page, the area keeps the frame of an empty one.
    await page.evaluate(() => {
      (document.activeElement as HTMLElement).blur();
    });
    await expect(area).toHaveCSS("outline-style", "dashed");
    await expect(area).toHaveCSS(
      "outline-color",
      await _getColor({ page, variable: "--ava-border-strong" }),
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
    const canvas = createCanvasPage({ page, devPage });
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

  test("a selected item leaves the area's buttons in reach", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [{ ...AREA, items: [COVER] }],
    });
    const canvas = createCanvasPage({ page, devPage });
    const item = canvas.getBlock("cover");
    const buttonBar = canvas.getBlock("area").locator("> [data-canvas-bar]");
    // Without the fade, an opacity is the final one as soon as it is read.
    await page.emulateMedia({ reducedMotion: "reduce" });

    await item.hover();
    await expect(buttonBar).toHaveCSS("opacity", "0");

    await canvas.selectByEdge("cover");
    await item.hover();
    await expect(buttonBar).toHaveCSS("opacity", "1");
    // A page nobody is in shows no buttons.
    await page.locator("[data-page-title]").click();
    await page.mouse.move(0, 0);
    await expect(buttonBar).toHaveCSS("opacity", "0");
    await canvas.selectByEdge("cover");
    await item.hover();
    await expect(buttonBar).toHaveCSS("opacity", "1");

    await buttonBar.getByRole("button", { name: "Text" }).click();
    await page.keyboard.type("Wards");

    await expect
      .poll(canvas.getItems)
      .toMatchObject([
        { id: "cover" },
        { blocks: [{ content: [{ text: "Wards" }] }] },
      ]);
  });

  // What lies in the corner where the area has its buttons.
  [
    {
      name: "caption",
      height: 44,
      blocks: [makeLine({ id: "words", text: "Source" })],
    },
    { name: "number", height: 90, blocks: makeSampleGadgets(["n"]) },
  ].forEach(({ name, height, blocks }) => {
    test(`a selected ${name} in the lower corner can be made wider`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const small = { id: name, x: 24, y: 380 - height, width: 340, height };
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        blocks: [{ ...AREA, items: [COVER, { ...small, blocks }] }],
      });
      const canvas = createCanvasPage({ page, devPage });
      await canvas.selectByEdge(name);
      const corner = canvas
        .getBlock(name)
        .locator('[class*="canvasItemCorner"]');
      const from = await getPointIn(corner, { x: 0.5, y: 0.5 });
      await dragMouse(page, { from, to: { x: from.x + 60, y: from.y } });

      await expect
        .poll(async () => {
          return (await canvas.getItem(name))?.width;
        })
        .toBeGreaterThan(340);
      expect(await canvas.getItems()).toHaveLength(2);
    });
  });

  test("items overlap, change size and order, and undo", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [AREA],
    });
    const canvas = createCanvasPage({ page, devPage });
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
      const ids = (await canvas.getItems()).map(prop("id"));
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
    const canvas = createCanvasPage({ page, devPage });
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
});

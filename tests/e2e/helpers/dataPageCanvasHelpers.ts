import { propEq } from "@avandar/utils";
import { expect } from "../fixtures/e2e.fixture";
import { getPointIn, makeSampleGadgets } from "./dataPageLayoutHelpers";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DevDataPage } from "./openDevDataPage";
import type { Locator, Page } from "@playwright/test";

type CanvasItem = DataPageDocument.CanvasItem;

/** Two items that lie apart, the first a text and the second a gadget. */
export const AREA = {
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

/** Narrows the window until an area stacks its items. */
export async function narrowCanvasPage(options: {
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

/** Builds a paragraph for a canvas test fixture. */
export function makeLine(options: {
  id: string;
  text: string;
}): DataPageDocument.TextBlock {
  const { id, text } = options;
  return { type: "paragraph", id, content: [{ type: "text", text }] };
}

type CanvasPage = {
  getBlock: (id: string) => Locator;
  getItems: () => Promise<readonly CanvasItem[]>;
  getItem: (id: string) => Promise<CanvasItem | undefined>;
  selectByEdge: (id: string) => Promise<void>;
  choose: (names: readonly string[]) => Promise<void>;
};

/** Exposes canvas locators, stored items, and controls for browser tests. */
export function createCanvasPage(options: {
  page: Page;
  devPage: DevDataPage;
}): CanvasPage {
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
      return (await getItems()).find(propEq("id", id));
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

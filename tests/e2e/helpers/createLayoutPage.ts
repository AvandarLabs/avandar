import { expect } from "../fixtures/e2e.fixture";
import {
  describeLayout,
  dragBlock,
  getColumnWidths,
  getPointIn,
  makeSampleGadgets,
} from "./dataPageLayoutHelpers";
import type { LayoutOutline } from "./dataPageLayoutHelpers";
import type { DevDataPage } from "./openDevDataPage";
import type { Locator, Page } from "@playwright/test";

/** Four sample gadgets used across layout E2E specs. */
export const FOUR_GADGETS = makeSampleGadgets(["a", "b", "c", "d"]);

/** Page-object helper for layout E2E specs. */
export type LayoutPage = {
  getBlock: (id: string) => Locator;
  menu: Locator;
  expectLayout: (outline: LayoutOutline) => Promise<void>;
  getWidths: () => Promise<number[][]>;
  dropAt: (
    id: string,
    target: { on: string; x: number; y: number },
  ) => Promise<void>;
  select: (id: string) => Promise<void>;
  choose: (name: string) => Promise<void>;
};

/** The page under test, with what these tests do on it. */
export function createLayoutPage(options: {
  page: Page;
  devPage: DevDataPage;
}): LayoutPage {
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

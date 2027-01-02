import type { Page } from "@playwright/test";

/** Position and size of a visible block. */
export type BlockBox = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Measures visible blocks relative to the first for layout comparisons. */
export async function readBlockBoxes(page: Page): Promise<BlockBox[]> {
  return await page
    .locator("[data-tile-id]:visible")
    .evaluateAll((elements) => {
      const origin = elements[0]!.getBoundingClientRect();
      return elements.map((element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return {
          id: element.getAttribute("data-tile-id")!,
          x: left - origin.left,
          y: top - origin.top,
          width,
          height,
        };
      });
    });
}

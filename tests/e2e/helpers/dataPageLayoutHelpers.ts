import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Locator, Page } from "@playwright/test";

/** What is where on a page: a block's id, or the blocks in a row or a box. */
export type LayoutOutline = Array<
  string | { row: LayoutOutline[] } | { box: LayoutOutline }
>;

type Block = DataPageDocument.Block;
type Point = { x: number; y: number };

/** Sample gadgets with these ids, one below the other. */
export function makeSampleGadgets(
  ids: readonly string[],
): DataPageDocument.GadgetBlock[] {
  return ids.map((id) => {
    return { type: "gadget", id, kind: "sample", settings: { label: id } };
  });
}

/** Describes stored blocks by their ids. A blank line is an empty string. */
export function describeLayout(blocks: readonly Block[]): LayoutOutline {
  return blocks.map((block) => {
    switch (block.type) {
      case "row":
        return {
          row: block.columns.map((column) => {
            return describeLayout(column.blocks);
          }),
        };
      case "container":
        return { box: describeLayout(block.blocks) };
      case "paragraph":
        return block.content
          .map((part) => {
            return "text" in part ? part.text : "\n";
          })
          .join("");
      default:
        return "id" in block ? String(block.id) : block.type;
    }
  });
}

/** The widths of every row's columns, in units of 1200 for a whole row. */
export function getColumnWidths(blocks: readonly Block[]): number[][] {
  return blocks.flatMap((block) => {
    return block.type === "row"
      ? [
          block.columns.map(({ width }) => {
            return width;
          }),
        ]
      : [];
  });
}

/** A point inside an element, as shares of its width and height. */
export async function getPointIn(
  element: Locator,
  { x, y }: Point,
): Promise<Point> {
  const box = await element.boundingBox();
  if (!box) {
    throw new Error("This element is not on screen");
  }
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

/** How far an element is from a box on screen, or 0 when they overlap. */
export async function getDistance(
  element: Locator,
  box: Readonly<Point & { width: number; height: number }>,
): Promise<number> {
  const start = await getPointIn(element, { x: 0, y: 0 });
  const end = await getPointIn(element, { x: 1, y: 1 });
  return Math.hypot(
    Math.max(start.x - box.x - box.width, box.x - end.x, 0),
    Math.max(start.y - box.y - box.height, box.y - end.y, 0),
  );
}

/** Presses the mouse at one point and lets go at another. */
export async function dragMouse(
  page: Page,
  options: Readonly<{
    from: Point;
    to: Point;

    /** Runs while the button is still down. */
    whileDragging?: () => Promise<void>;
  }>,
): Promise<void> {
  const { from, to, whileDragging } = options;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // A drag starts after a few pixels, and the page follows each move.
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await whileDragging?.();
  await page.mouse.up();
}

/** Drags a block by its grip, which shows up under the pointer. */
export async function dragBlock(
  page: Page,
  options: Readonly<{
    block: Locator;
    gripName?: string;

    /** Asked once the block is in view, because that may scroll the page. */
    getTarget: () => Promise<Point>;
  }>,
): Promise<void> {
  const { block, gripName = "Move and options", getTarget } = options;
  await block.hover();
  const grip = page.getByRole("button", { name: gripName }).last();
  const from = await getPointIn(grip, { x: 0.5, y: 0.5 });
  await dragMouse(page, { from, to: await getTarget() });
}

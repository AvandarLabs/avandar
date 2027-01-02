import { prop } from "@avandar/utils";

/** Items whose tops are this close read as one line when stacked. */
const STACK_BAND_PX = 32;

/**
 * Returns canvas item indices in reading order for a narrow layout or a list
 * of blocks. Items read from top to bottom, starting at the logical start
 * edge within each line. The stored items retain their paint order.
 */
export function getCanvasItemStackOrder(
  boxes: ReadonlyArray<Readonly<{ x: number; y: number }>>,
): number[] {
  const byTop = boxes
    .map((box, index) => {
      return { box, index };
    })
    .toSorted((first, second) => {
      return first.box.y - second.box.y;
    });
  const lines: Array<typeof byTop> = [];
  byTop.forEach((item) => {
    const line = lines.at(-1);
    if (line && item.box.y - line[0]!.box.y <= STACK_BAND_PX) {
      line.push(item);
      return;
    }
    lines.push([item]);
  });
  return lines.flatMap((line) => {
    return line
      .toSorted((first, second) => {
        return first.box.x - second.box.x;
      })
      .map(prop("index"));
  });
}

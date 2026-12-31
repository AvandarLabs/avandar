import { isAloneInColumn } from "@/views/DataPageView/layout/BlockMoves/isAloneInColumn";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type { Transaction } from "@tiptap/pm/state";

/**
 * Takes a block away, along with the column or canvas item that has nothing
 * else in it. An emptied page or box keeps a blank line. `PageRows.normalize`
 * then takes apart a row left with one column.
 */
export function cutBlock(tr: Transaction, position: number): void {
  const $position = tr.doc.resolve(position);
  const { parent } = $position;
  const end = position + tr.doc.nodeAt(position)!.nodeSize;
  if (isAloneInColumn($position)) {
    const row = $position.node(-1);
    const [start, stop] =
      row.childCount === 1
        ? [$position.before(-1), $position.after(-1)]
        : [$position.before(), $position.after()];
    tr.delete(start, stop);
  } else if (CanvasItems.isItem(parent) && parent.childCount === 1) {
    tr.delete($position.before(), $position.after());
  } else if (CanvasItems.isItem($position.nodeAfter!)) {
    tr.delete(position, end);
  } else if (parent.childCount === 1) {
    tr.replaceWith(position, end, parent.type.schema.nodes.paragraph!.create());
  } else {
    tr.delete(position, end);
  }
}

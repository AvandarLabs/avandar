import type { ResolvedPos } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/** Whether the block at a position is all there is in its column. */
export function isAloneInColumn($position: ResolvedPos): boolean {
  const { parent } = $position;
  return parent.type.name === "column" && parent.childCount === 1;
}

/**
 * Takes a block away, along with the column that has nothing else in it. An
 * emptied page or box keeps a blank line. `PageRows.normalize` then takes apart
 * a row left with one column.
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
  } else if (parent.childCount === 1) {
    tr.replaceWith(position, end, parent.type.schema.nodes.paragraph!.create());
  } else {
    tr.delete(position, end);
  }
}

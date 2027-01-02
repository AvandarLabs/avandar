import type { ResolvedPos } from "@tiptap/pm/model";

/** Whether the block at a position is all there is in its column. */
export function isAloneInColumn($position: ResolvedPos): boolean {
  const { parent } = $position;
  return parent.type.name === "column" && parent.childCount === 1;
}

import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { getLayoutBlockId } from "@/views/DataPageView/layout/fixtures/LayoutPages";
import type { Chooser } from "$/models/DataPage/DataPageDocument/fixtures/createChooser";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/** Every block with an id, in or out of a row or box, by where it starts. */
export function findLayoutBlocks(
  doc: ProseMirrorNode,
): Array<[position: number, id: string]> {
  const blocks: Array<[position: number, id: string]> = [];
  doc.descendants((node, position) => {
    if (node.type.isInGroup("pageBlock")) {
      blocks.push([position, getLayoutBlockId(node)]);
    }
    return ["row", "column", "container", "cellContainer"].includes(
      node.type.name,
    );
  });
  return blocks;
}

function _chooseTarget(options: {
  doc: ProseMirrorNode;
  choose: Chooser;
}): BlockDropTarget {
  const { doc, choose } = options;
  const [position] = choose.oneOf(findLayoutBlocks(doc));
  const node = doc.nodeAt(position)!;
  if (node.type.name === "row" && choose.chance(0.7)) {
    const columnIndex = choose.int(0, node.childCount);
    return { type: "besideColumn", rowPosition: position, columnIndex };
  }
  return choose.chance(0.5)
    ? {
        type: "besideBlock",
        position,
        side: choose.chance(0.5) ? "before" : "after",
      }
    : { type: "insert", position };
}

/** Moves some block of a page to some other place, in any way people can. */
export function makeRandomMove(tr: Transaction, choose: Chooser): void {
  const [position] = choose.oneOf(findLayoutBlocks(tr.doc));
  const offset = choose.chance(0.5) ? -1 : 1;
  const side = choose.chance(0.5) ? "before" : "after";
  choose.oneOf([
    () => {
      const target = _chooseTarget({ doc: tr.doc, choose });
      BlockMoves.moveBlock(tr, { from: position, target });
    },
    () => {
      BlockMoves.moveBlockVertically(tr, { position, offset });
    },
    () => {
      BlockMoves.moveBlockSideways(tr, { position, side });
    },
    () => {
      BlockMoves.placeBesidePrevious(tr, position);
    },
  ])();
}

import { Fragment } from "@tiptap/pm/model";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

const BOX_NAMES = ["container", "cellContainer"];

/** Whether a node is a box around other blocks, such as a callout. */
export function isBox(node: ProseMirrorNode): boolean {
  return BOX_NAMES.includes(node.type.name);
}

/** Whether a node is a column or is in one, where rows are not allowed. */
function _isCell(node: ProseMirrorNode): boolean {
  return ["column", "cellContainer"].includes(node.type.name);
}

/**
 * Whether what is in a column or on a canvas area may move onto the page. A
 * stored row in a column is locked only because of where it is. On the page it
 * would be read as a row, and a page that reads back differently is not saved.
 */
export function canLeaveCell(node: ProseMirrorNode): boolean {
  const lockedBlocks: DataPageDocument.Block[] =
    node.type.name === "lockedBlock" ? [node.attrs.block] : [];
  node.descendants((inner) => {
    if (inner.type.name === "lockedBlock") {
      lockedBlocks.push(inner.attrs.block);
    }
  });
  return lockedBlocks.every((block) => {
    const page = { ...DataPageDocument.makeEmpty(), blocks: [block] };
    return DataPageDocument.getStorageProblems(page).length === 0;
  });
}

/**
 * A block in the form that `parent` can hold, or undefined when it cannot hold
 * it: a row or a canvas area only fits on the page or in a box on it. A box
 * changes its kind when it goes into a column, if what is in it fits there.
 */
export function fitBlock(
  options: Readonly<{
    node: ProseMirrorNode;
    parent: ProseMirrorNode;

    /** What the block is in now. */
    origin: ProseMirrorNode;
  }>,
): ProseMirrorNode | undefined {
  const { node, parent, origin } = options;
  // Nobody knows whether a locked block may be in a column, unless it is.
  const isUnsure =
    node.type.name === "lockedBlock" && _isCell(parent) && !_isCell(origin);
  const isStuck = _isCell(origin) && !_isCell(parent) && !canLeaveCell(node);
  if (isUnsure || isStuck) {
    return undefined;
  }
  if (parent.type.contentMatch.matchType(node.type)) {
    return node;
  }
  const cellBox = node.type.schema.nodes.cellContainer!;
  if (!isBox(node) || !parent.type.contentMatch.matchType(cellBox)) {
    return undefined;
  }
  const emptyBox = cellBox.createAndFill()!;
  const inner = node.children.flatMap((child) => {
    return fitBlock({ node: child, parent: emptyBox, origin: node }) ?? [];
  });
  return inner.length === node.childCount
    ? cellBox.create(node.attrs, Fragment.from(inner))
    : undefined;
}

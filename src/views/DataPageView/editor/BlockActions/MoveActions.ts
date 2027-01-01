import { msg, t } from "@lingui/core/macro";
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUp,
  IconColumnInsertRight,
} from "@tabler/icons-react";
import { createBlockAction } from "@/views/DataPageView/editor/BlockActions/createBlockAction";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

/** Says where a block is, after it has moved. */
function _describePlace({ state, position }: BlockActionContext): string {
  const $position = state.doc.resolve(position);
  const { parent } = $position;
  const place = $position.index() + 1;
  const count = parent.childCount;
  if (parent.type.name === "column") {
    const { row, index } = BlockMoves.getColumnPlace(state.doc, position)!;
    const column = index + 1;
    const columnCount = row.childCount;
    return t`Column ${column} of ${columnCount}, block ${place} of ${count}`;
  }
  if (!BlockFit.isBox(parent)) {
    return t`Block ${place} of ${count}`;
  }
  return ["info", "warning"].includes(parent.attrs.surface)
    ? t`In the callout, block ${place} of ${count}`
    : t`In the box, block ${place} of ${count}`;
}

const SHARED = {
  group: "move",
  announce: _describePlace,
} as const;

function _isInRow({ state, position }: BlockActionContext): boolean {
  return BlockMoves.getColumnPlace(state.doc, position) !== undefined;
}

/** Whether the app reads from right to left, so left is the next column. */
function _isRtl(): boolean {
  return document.documentElement.dir === "rtl";
}

/** Moving a block without a mouse. */
export const MoveActions: readonly BlockAction[] = [
  createBlockAction({
    ...SHARED,
    id: "moveUp",
    label: msg`Move up`,
    icon: IconArrowUp,
    isRepeatable: true,
    shortcut: "↑",
    apply: (tr, { position }) => {
      return BlockMoves.moveBlockVertically(tr, { position, offset: -1 });
    },
  }),
  createBlockAction({
    ...SHARED,
    id: "moveDown",
    label: msg`Move down`,
    icon: IconArrowDown,
    isRepeatable: true,
    shortcut: "↓",
    apply: (tr, { position }) => {
      return BlockMoves.moveBlockVertically(tr, { position, offset: 1 });
    },
  }),
  createBlockAction({
    ...SHARED,
    id: "moveLeft",
    label: msg`Move left`,
    icon: IconArrowLeft,
    isRepeatable: true,
    isShown: _isInRow,
    apply: (tr, { position }) => {
      const side = _isRtl() ? "after" : "before";
      return BlockMoves.moveBlockSideways(tr, { position, side });
    },
  }),
  createBlockAction({
    ...SHARED,
    id: "moveRight",
    label: msg`Move right`,
    icon: IconArrowRight,
    isRepeatable: true,
    isShown: _isInRow,
    apply: (tr, { position }) => {
      const side = _isRtl() ? "before" : "after";
      return BlockMoves.moveBlockSideways(tr, { position, side });
    },
  }),
  createBlockAction({
    ...SHARED,
    id: "placeBeside",
    label: msg`Put beside the block above`,
    icon: IconColumnInsertRight,
    isShown: ({ state, position, node }) => {
      const { parent } = state.doc.resolve(position);
      const { row } = state.schema.nodes;
      return (
        node.type !== row && parent.type.contentMatch.matchType(row!) !== null
      );
    },
    apply: (tr, { position }) => {
      return BlockMoves.placeBesidePrevious(tr, position);
    },
  }),
];

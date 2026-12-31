import { msg } from "@lingui/core/macro";
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUp,
  IconColumnInsertRight,
} from "@tabler/icons-react";
import { createBlockAction } from "@/views/DataPageView/editor/BlockActions/createBlockAction";
import { blockPlacementAnnouncement } from "@/views/DataPageView/editor/copy/blockPlacementAnnouncement";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

const SHARED = {
  group: "move",
  announce: blockPlacementAnnouncement,
} as const;

function _isInRow({ state, position }: BlockActionContext): boolean {
  return BlockMoves.getColumnPlace(state.doc, position) !== undefined;
}

/** Up and down only mean something in a stack of blocks. */
function _isInStack({ node }: BlockActionContext): boolean {
  return !CanvasItems.isItem(node);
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
    isShown: _isInStack,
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
    isShown: _isInStack,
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
        !["row", "canvasArea"].includes(node.type.name) &&
        parent.type.contentMatch.matchType(row!) !== null
      );
    },
    apply: (tr, { position }) => {
      return BlockMoves.placeBesidePrevious(tr, position);
    },
  }),
];

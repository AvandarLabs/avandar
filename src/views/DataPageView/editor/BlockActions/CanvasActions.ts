import { msg, t } from "@lingui/core/macro";
import {
  IconArrowBarUp,
  IconLayersSelected,
  IconLayersSelectedBottom,
  IconTableImport,
} from "@tabler/icons-react";
import { createBlockAction } from "@/views/DataPageView/editor/BlockActions/createBlockAction";
import { describePlace } from "@/views/DataPageView/editor/BlockActions/describePlace";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { Transaction } from "@tiptap/pm/state";

function _isItem({ node }: BlockActionContext): boolean {
  return CanvasItems.isItem(node);
}

/** Where the canvas area right above or below a block starts. */
function _getNeighborArea(context: BlockActionContext): number | undefined {
  const { state, position, node } = context;
  const above = state.doc.resolve(position).nodeBefore;
  const end = position + node.nodeSize;
  if (above?.type.name === "canvasArea") {
    return position - above.nodeSize;
  }
  return state.doc.resolve(end).nodeAfter?.type.name === "canvasArea"
    ? end
    : undefined;
}

/** Puts a block on the area next to it, where it covers nothing. */
function _putOnCanvas(tr: Transaction, context: BlockActionContext): boolean {
  const { position: from, node } = context;
  const areaPosition = _getNeighborArea(context)!;
  const area = tr.doc.nodeAt(areaPosition)!;
  const box = CanvasItems.findFreeBox({
    area,
    size: CanvasItems.getNewSize(node),
  });
  return BlockMoves.moveBlock(tr, {
    from,
    target: { type: "canvas", position: areaPosition, box },
  });
}

function _describeStack({ state, position }: BlockActionContext): string {
  const { area, index } = CanvasItems.getPlace(state.doc, position)!;
  const place = index + 1;
  const count = area.childCount;
  return t`Layer ${place} of ${count}`;
}

/** What can be done with what lies on a canvas area, besides moving it. */
export const CanvasActions: readonly BlockAction[] = [
  createBlockAction({
    id: "putOnCanvas",
    group: "move",
    label: msg`Put on the canvas area`,
    icon: IconTableImport,
    announce: describePlace,
    isShown: (context) => {
      return (
        context.node.type.isInGroup("pageBlock") &&
        _getNeighborArea(context) !== undefined
      );
    },
    apply: _putOnCanvas,
  }),
  createBlockAction({
    id: "takeOffCanvas",
    group: "move",
    label: msg`Take off the canvas area`,
    icon: IconArrowBarUp,
    announce: describePlace,
    isShown: _isItem,
    apply: (tr, { position }) => {
      return CanvasItems.takeOut(tr, position);
    },
  }),
  createBlockAction({
    id: "bringForward",
    group: "arrange",
    label: msg`Bring forward`,
    icon: IconLayersSelected,
    isRepeatable: true,
    needsPlaces: true,
    announce: _describeStack,
    isShown: _isItem,
    apply: (tr, { position }) => {
      return CanvasItems.restack(tr, { position, side: "front" });
    },
  }),
  createBlockAction({
    id: "sendBack",
    group: "arrange",
    label: msg`Send back`,
    icon: IconLayersSelectedBottom,
    isRepeatable: true,
    needsPlaces: true,
    announce: _describeStack,
    isShown: _isItem,
    apply: (tr, { position }) => {
      return CanvasItems.restack(tr, { position, side: "back" });
    },
  }),
];

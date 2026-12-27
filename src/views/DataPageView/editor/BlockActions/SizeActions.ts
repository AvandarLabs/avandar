import { msg, t } from "@lingui/core/macro";
import {
  IconArrowAutofitHeight,
  IconArrowBarToDown,
  IconArrowBarToUp,
  IconArrowsHorizontal,
  IconArrowsMinimize,
  IconColumns,
  IconViewportShort,
} from "@tabler/icons-react";
import {
  applyLayoutChanges,
  createBlockAction,
} from "@/views/DataPageView/editor/BlockActions/createBlockAction";
import { describeWidth } from "@/views/DataPageView/editor/BlockActions/describeBlock";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { SizeStep } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";

function _isInRow({ state, position }: BlockActionContext): boolean {
  return BlockMoves.getColumnPlace(state.doc, position) !== undefined;
}

function _hasHeight({ node }: BlockActionContext): boolean {
  return BlockSizes.getHeight(node) !== undefined;
}

function _hasSpaceAbove({ state, position }: BlockActionContext): boolean {
  return BlockSizes.getSpaceAbove(state.doc, position) !== undefined;
}

function _describeHeight({ node }: BlockActionContext): string {
  const height = BlockSizes.getHeight(node) ?? 0;
  return t`Height ${height} pixels`;
}

function _describeSpace({ state, position }: BlockActionContext): string {
  const space = BlockSizes.getSpaceAbove(state.doc, position) ?? 0;
  return t`Space above ${space} pixels`;
}

type StepOptions = Pick<BlockAction, "id" | "label" | "icon"> &
  Required<Pick<BlockAction, "announce">> & {
    step: SizeStep;
    isShown: (context: BlockActionContext) => boolean;
  };

function _createStep({ step, ...action }: StepOptions): BlockAction {
  return createBlockAction({
    ...action,
    group: "size",
    isRepeatable: true,
    isOneUndo: true,
    apply: (tr, { position }) => {
      return applyLayoutChanges(
        tr,
        BlockSizes.getStepChanges(tr.doc, { position, step }),
      );
    },
  });
}

const WIDTH = { isShown: _isInRow, announce: describeWidth };
const HEIGHT = { isShown: _hasHeight, announce: _describeHeight };
const SPACE = { isShown: _hasSpaceAbove, announce: _describeSpace };

/** The row a block is in, or the row itself. */
function _getRowPosition(context: BlockActionContext): number | undefined {
  const { state, position, node } = context;
  return node.type.name === "row"
    ? position
    : BlockMoves.getColumnPlace(state.doc, position)?.rowPosition;
}

/** Changing sizes without a mouse. */
export const SizeActions: readonly BlockAction[] = [
  _createStep({
    ...WIDTH,
    id: "widerColumn",
    label: msg`Wider`,
    icon: IconArrowsHorizontal,
    step: "wider",
  }),
  _createStep({
    ...WIDTH,
    id: "narrowerColumn",
    label: msg`Narrower`,
    icon: IconArrowsMinimize,
    step: "narrower",
  }),
  _createStep({
    ...HEIGHT,
    id: "taller",
    label: msg`Taller`,
    icon: IconArrowAutofitHeight,
    step: "taller",
  }),
  _createStep({
    ...HEIGHT,
    id: "shorter",
    label: msg`Shorter`,
    icon: IconViewportShort,
    step: "shorter",
  }),
  _createStep({
    ...SPACE,
    id: "moreSpace",
    label: msg`More space above`,
    icon: IconArrowBarToDown,
    step: "moreSpace",
  }),
  _createStep({
    ...SPACE,
    id: "lessSpace",
    label: msg`Less space above`,
    icon: IconArrowBarToUp,
    step: "lessSpace",
  }),
  createBlockAction({
    id: "equalColumns",
    group: "arrange",
    label: msg`Make columns equal`,
    icon: IconColumns,
    announce: () => {
      return t`Columns are equal`;
    },
    isShown: (context) => {
      return _getRowPosition(context) !== undefined;
    },
    apply: (tr, context) => {
      return applyLayoutChanges(
        tr,
        BlockSizes.getEqualWidthChanges(tr.doc, _getRowPosition(context)!),
      );
    },
  }),
];

import { i18n } from "@lingui/core";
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
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createBlockAction } from "@/views/DataPageView/editor/BlockActions/createBlockAction";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type {
  BlockAction,
  BlockActionContext,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";
import type { SizeStep } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";
import type { Transaction } from "@tiptap/pm/state";

/** Saves new sizes to a transaction. False when there are none. */
function _applyLayoutChanges({
  tr,
  changes,
}: Readonly<{
  tr: Transaction;
  changes: readonly LayoutChange[];
}>): boolean {
  changes.forEach((change) => {
    setBlockAttributes(tr, change);
  });
  return changes.length > 0;
}

type StepOptions = Pick<BlockAction, "id" | "label" | "icon"> &
  Required<Pick<BlockAction, "announce">> &
  Pick<Parameters<typeof createBlockAction>[0], "needsPlaces"> & {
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
      return _applyLayoutChanges({
        tr,
        changes: BlockSizes.getStepChanges(tr.doc, { position, step }),
      });
    },
  });
}

const WIDTH = {
  needsPlaces: true,
  isShown: ({ state, position, node }: BlockActionContext): boolean => {
    return (
      BlockMoves.getColumnPlace(state.doc, position) !== undefined ||
      CanvasItems.isItem(node)
    );
  },
  announce: ({ state, position }: BlockActionContext): string => {
    const canvasPlace = CanvasItems.getPlace({ doc: state.doc, position });
    if (canvasPlace) {
      const itemShare = i18n.number(
        canvasPlace.item.attrs.width / DataPageDocument.WIDTH_UNITS,
        { style: "percent" },
      );
      return t`Width ${itemShare}`;
    }
    const place = BlockMoves.getColumnPlace(state.doc, position);
    const width = place
      ? PageRows.getColumnWidths(place.row)[place.index]!
      : DataPageDocument.WIDTH_UNITS;
    const share = i18n.number(width / DataPageDocument.WIDTH_UNITS, {
      style: "percent",
    });
    return t`Column width ${share}`;
  },
} as const;

const HEIGHT = {
  needsPlaces: true,
  isShown: ({ node }: BlockActionContext): boolean => {
    return BlockSizes.getHeight(node) !== undefined;
  },
  announce: ({ node }: BlockActionContext): string => {
    const height = BlockSizes.getHeight(node) ?? 0;
    return t`Height ${height} pixels`;
  },
} as const;

const SPACE = {
  isShown: ({ state, position }: BlockActionContext): boolean => {
    return BlockSizes.getSpaceAbove(state.doc, position) !== undefined;
  },
  announce: ({ state, position }: BlockActionContext): string => {
    const space = BlockSizes.getSpaceAbove(state.doc, position) ?? 0;
    return t`Space above ${space} pixels`;
  },
};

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
      return _applyLayoutChanges({
        tr,
        changes: BlockSizes.getEqualWidthChanges(
          tr.doc,
          _getRowPosition(context)!,
        ),
      });
    },
  }),
];

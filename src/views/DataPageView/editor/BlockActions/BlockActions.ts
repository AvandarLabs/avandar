import { msg, t } from "@lingui/core/macro";
import { IconCopy, IconTrash } from "@tabler/icons-react";
import { BoxActions } from "@/views/DataPageView/editor/BlockActions/BoxActions";
import { CanvasActions } from "@/views/DataPageView/editor/BlockActions/CanvasActions";
import { createBlockAction } from "@/views/DataPageView/editor/BlockActions/createBlockAction";
import { MoveActions } from "@/views/DataPageView/editor/BlockActions/MoveActions";
import { SizeActions } from "@/views/DataPageView/editor/BlockActions/SizeActions";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import type {
  BlockAction,
  BlockActionGroup,
} from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

const COMMON_ACTIONS: readonly BlockAction[] = [
  createBlockAction({
    id: "duplicate",
    group: "block",
    label: msg`Duplicate`,
    icon: IconCopy,
    announce: () => {
      return t`Copy added below`;
    },
    apply: (tr, { position }) => {
      return BlockMoves.duplicateBlock(tr, position) !== undefined;
    },
  }),
  createBlockAction({
    id: "delete",
    group: "block",
    label: msg`Delete`,
    icon: IconTrash,
    announce: () => {
      return t`Deleted`;
    },
    apply: (tr, { position }) => {
      BlockMoves.removeBlock(tr, position);
      return true;
    },
  }),
];

const GROUPS = [
  "move",
  "size",
  "arrange",
  "look",
  "block",
] as const satisfies readonly BlockActionGroup[];

/**
 * Everything the block menu can do, group by group. To offer something new,
 * add its actions to the list. The menu, the shortcuts, and what screen
 * readers hear all come from here.
 */
export const BlockActions = {
  /** The parts of the block menu, in display order. */
  groups: GROUPS,

  /** Every action, in the order the menu shows them. */
  all: [
    ...MoveActions,
    ...CanvasActions,
    ...SizeActions,
    ...BoxActions,
    ...COMMON_ACTIONS,
  ].toSorted((first, second) => {
    return GROUPS.indexOf(first.group) - GROUPS.indexOf(second.group);
  }),
};

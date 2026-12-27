import { msg } from "@lingui/core/macro";
import {
  IconAlertTriangle,
  IconInfoCircle,
  IconSquare,
  IconSquareRounded,
  IconSquareRoundedFilled,
} from "@tabler/icons-react";
import { isBox } from "@/views/DataPageView/layout/BlockMoves/fitBlock";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { BlockAction } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

type Surface = DataPageDocument.ContainerBlock["surface"];

type LookOptions = Pick<BlockAction, "label" | "icon"> & {
  surface: Surface;

  /** Kept on a box that arrived with it, but not offered to others. */
  isOnlyKept?: true;
};

function _createLook(options: LookOptions): BlockAction {
  const { surface, label, icon, isOnlyKept } = options;
  return {
    id: `look-${surface}`,
    group: "look",
    label,
    icon,
    isChoice: true,
    getState: ({ node }) => {
      return isBox(node) && (!isOnlyKept || node.attrs.surface === surface)
        ? "enabled"
        : undefined;
    },
    isOn: ({ node }) => {
      return node.attrs.surface === surface;
    },
    apply: (tr, { position, node }) => {
      setBlockAttributes(tr, { position, attributes: { surface } });
      return node.attrs.surface !== surface;
    },
  };
}

/** How a box looks. One of them is always on. */
export const BoxActions: readonly BlockAction[] = [
  _createLook({ surface: "info", label: msg`Info`, icon: IconInfoCircle }),
  _createLook({
    surface: "warning",
    label: msg`Warning`,
    icon: IconAlertTriangle,
  }),
  _createLook({ surface: "card", label: msg`Card`, icon: IconSquareRounded }),
  _createLook({ surface: "none", label: msg`Plain`, icon: IconSquare }),

  _createLook({
    surface: "subtle",
    label: msg`Light background`,
    icon: IconSquareRoundedFilled,
    isOnlyKept: true,
  }),
  _createLook({
    surface: "neutral",
    label: msg`Gray background`,
    icon: IconSquareRoundedFilled,
    isOnlyKept: true,
  }),
];

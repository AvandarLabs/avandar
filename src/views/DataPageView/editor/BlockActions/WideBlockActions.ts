import { msg } from "@lingui/core/macro";
import { IconArrowsHorizontal } from "@tabler/icons-react";
import { getDataPageAttribute } from "@/views/DataPageView/editor/dataPageAttributes";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { BlockAction } from "@/views/DataPageView/editor/BlockActions/BlockAction.types";

/** Offers wide blocks on narrow pages in the block menu. */
export const WideBlockActions: readonly BlockAction[] = [
  {
    id: "wider",
    group: "size",
    label: msg`Wider than the text`,
    icon: IconArrowsHorizontal,
    getState: ({ state, position, node }) => {
      // Tables are a chart drawing.
      const supportsWide =
        "wide" in node.attrs &&
        (node.type.name !== "gadget" ||
          node.attrs.kind === "chart" ||
          node.attrs.kind === "map");
      return supportsWide &&
        getDataPageAttribute(state, "style").width === "narrow" &&
        state.doc.resolve(position).depth === 0
        ? "enabled"
        : undefined;
    },
    isOn: ({ node }) => {
      return node.attrs.wide === true;
    },
    apply: (tr, { position, node }) => {
      setBlockAttributes(tr, {
        position,
        attributes: { wide: node.attrs.wide === true ? null : true },
      });
      return true;
    },
  },
];

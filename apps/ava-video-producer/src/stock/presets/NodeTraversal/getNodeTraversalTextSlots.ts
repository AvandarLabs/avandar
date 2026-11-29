import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  getEyebrowTextSlot,
  getCaptionTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { getCircleNodeTextSlots } from "../../primitives/getCircleNodeTextSlots";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import { getTraversalRouteSummaryLayout } from "./getTraversalRouteSummaryLayout";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { NodeTraversalInput } from "./NodeTraversal.schema";

function _getHeaderSlot(
  theme: ResolvedVideoTheme,
  summary?: ReturnType<typeof getTraversalRouteSummaryLayout>,
): SingleLineTextSlot {
  const copy = LEGACY_DISPLAY_COPY["node-traversal"];
  const shape =
    summary?.kind === "card" ? theme.components.Card : theme.components.Pill;
  return {
    ...getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.directedTraversal,
      }),
      identity: {
        item: "node-traversal",
        slotId: "header.directedTraversal",
        fieldPath: ["displayCopy", "directedTraversal"],
        tokenPath: "text.graphic.eyebrow",
      },
      availableBounds: summary
        ? {
            x: 0,
            y: 0,
            width: summary.x - (shape.strokeAlpha > 0 ? 0.5 : 0),
            height: 600,
          }
        : undefined,
    }),
    unsupportedGeometry:
      summary && theme.semantic.sketch.box.roughness ? "rough-pill" : undefined,
  };
}

/**
 * Declares every painted header, node label and optional detail at role size.
 * Widths retain authored clearances. Positions use the shared node baselines.
 */
export function getNodeTraversalTextSlots({
  input,
  theme,
}: StockTextSlotContext<NodeTraversalInput>): readonly TextSlot[] {
  const copy = LEGACY_DISPLAY_COPY["node-traversal"];
  const summary = input.showRouteLabel
    ? getTraversalRouteSummaryLayout({
        input,
        theme,
        canvas: { width: 960, height: 600 },
      })
    : undefined;
  return [
    _getHeaderSlot(theme, summary),
    ...(summary ? [summary.slot] : []),
    ...input.nodes.flatMap((node, index) => {
      return getCircleNodeTextSlots({
        item: "node-traversal",
        node,
        index,
        nodeRadius: theme.components.Node.radiusLg,
        theme,
      });
    }),
    getCaptionTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.aSelectedPathThroughAConnectedSystem,
      }),
      identity: {
        item: "node-traversal",
        slotId: "caption.aSelectedPathThroughAConnectedSystem",
        fieldPath: ["displayCopy", "aSelectedPathThroughAConnectedSystem"],
        tokenPath: "text.graphic.caption",
      },
    }),
  ];
}

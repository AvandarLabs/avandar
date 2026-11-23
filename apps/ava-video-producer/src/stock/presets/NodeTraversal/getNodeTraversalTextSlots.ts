import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import {
  getEyebrowTextSlot,
  getCaptionTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import { getTraversalRouteSummaryLayout } from "./getTraversalRouteSummaryLayout";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { NodeTraversalInput } from "./NodeTraversal.schema";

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
      return _getNodeSlots({ node, index, theme });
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

function _getNodeSlots({
  node,
  index,
  theme,
}: Readonly<{
  node: NodeTraversalInput["nodes"][number];
  index: number;
  theme: ResolvedVideoTheme;
}>): SingleLineTextSlot[] {
  const tokens = theme.components.Node;
  const position = getCircleNodeLabelPositions({
    ...node,
    node: tokens,
    nodeRadius: tokens.radiusLg,
  });
  return (["label", "detail"] as const).flatMap((roleName) => {
    const text = node[roleName];
    if (text === undefined) {
      return [];
    }

    return [
      {
        item: "node-traversal",
        slotId: `nodes.${index}.${roleName}`,
        fieldPath: ["nodes", index, roleName],
        tokenPath: `text.graphic.${roleName}`,
        text,
        ...getEffectiveStockTextStyle({
          role: theme.semantic.text.graphic[roleName],
          codeRole: theme.semantic.text.graphic.code,
          fontSizes: theme.mantine.fontSizes,
        }),
        policy: "single-line",
        x: position.x,
        y: roleName === "label" ? position.labelY : position.detailY,
        anchor: "middle",
        width: roleName === "label" ? 150 : 170,
        classicReference: {
          fontId: "arial",
          fontSize: roleName === "label" ? 18 : 12,
        },
      },
    ];
  });
}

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

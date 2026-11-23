import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getNetworkGraphHeaderLayout } from "./getNetworkGraphHeaderLayout";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { NetworkGraphInput } from "./NetworkGraph.schema";

/**
 * Declares every painted header, node label and optional detail at role size.
 * Widths retain authored clearances. Positions use the shared node baselines.
 */
export function getNetworkGraphTextSlots({
  input,
  theme,
}: StockTextSlotContext<NetworkGraphInput>): readonly SingleLineTextSlot[] {
  const header = getNetworkGraphHeaderLayout({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return [
    header.headingSlot,
    header.countSlot,
    ...input.nodes.flatMap((node, index) => {
      return _getNodeSlots({ node, index, theme });
    }),
  ];
}

function _getNodeSlots({
  node,
  index,
  theme,
}: Readonly<{
  node: NetworkGraphInput["nodes"][number];
  index: number;
  theme: ResolvedVideoTheme;
}>): SingleLineTextSlot[] {
  const tokens = theme.components.Node;
  const position = getCircleNodeLabelPositions({
    ...node,
    node: tokens,
    nodeRadius: index === 0 ? tokens.radiusXl : tokens.radiusSm,
  });
  return (["label", "detail"] as const).flatMap((roleName) => {
    const text = node[roleName];
    if (text === undefined) {
      return [];
    }

    return [
      {
        item: "network-graph",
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

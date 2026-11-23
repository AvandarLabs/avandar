import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { NetworkGraphInput } from "./NetworkGraph.schema";

/**
 * Declares each visible node label and optional detail at its actual role size.
 * Widths retain authored clearances. Positions use the shared node baselines.
 */
export function getNetworkGraphTextSlots({
  input,
  theme,
}: StockTextSlotContext<NetworkGraphInput>): readonly SingleLineTextSlot[] {
  return input.nodes.flatMap((node, index) => {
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
      const effective = getEffectiveStockTextStyle({
        role: theme.semantic.text.graphic[roleName],
        codeRole: theme.semantic.text.graphic.code,
        fontSizes: theme.mantine.fontSizes,
      });
      return [
        {
          item: "network-graph",
          slotId: `nodes.${index}.${roleName}`,
          fieldPath: ["nodes", index, roleName],
          tokenPath: `text.graphic.${roleName}`,
          text,
          ...effective,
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
  });
}

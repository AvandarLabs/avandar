import { getCircleNodeTextSlots } from "../../primitives/getCircleNodeTextSlots";
import { getNetworkGraphHeaderLayout } from "./getNetworkGraphHeaderLayout";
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
  const tokens = theme.components.Node;
  return [
    header.headingSlot,
    header.countSlot,
    ...input.nodes.flatMap((node, index) => {
      return getCircleNodeTextSlots({
        item: "network-graph",
        node,
        index,
        nodeRadius: index === 0 ? tokens.radiusXl : tokens.radiusSm,
        theme,
      });
    }),
  ];
}

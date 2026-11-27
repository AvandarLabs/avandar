import { Text } from "../../../graphics-common/Text";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { DestinationMarker } from "../DestinationMarker";
import { TravelFrontierCheckedLabel } from "../TravelFrontierCheckedLabel";
import { CostLabel } from "./CostLabel";
import type { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import type { Input } from "../TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = {
  node: ReturnType<typeof getTravelCostsFromInput>[number];
  index: number;
  input: Input;
  frame: number;
  accent: string;
  highlightColor: string;
};

/** Paints one destination map marker and its synchronized ledger row. */
export function DestinationLedgerRow({
  node,
  index,
  input,
  frame,
  accent,
  highlightColor,
}: Readonly<Props>): ReactNode {
  const indexSlot = useStockRawTextSlot(`nodes.${index}.index`);
  return (
    <g data-shortest-cost={node.cost} data-predecessor={node.predecessor ?? ""}>
      <DestinationMarker
        node={node}
        index={index}
        input={input}
        frame={frame}
        accent={accent}
      />
      <Text
        slotContext={indexSlot}
        x={540}
        y={156 + index * 54}
        role="value"
        fill={node.cost <= input.budgetMinutes ? accent : highlightColor}
      >
        {index + 1}·
      </Text>
      <TravelFrontierCheckedLabel
        slotId={`nodes.${index}.label`}
        text={node.label}
      />
      {input.showCosts ? <CostLabel node={node} index={index} /> : undefined}
    </g>
  );
}

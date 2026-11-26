import { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import { DestinationLedgerRow } from "./DestinationLedgerRow";
import { useNetworkDestinationsPresentation } from "./useNetworkDestinationsPresentation";
import type { Input } from "../TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Stable destination identities tie map markers to their cost ledger. */
export function NetworkDestinations(props: Readonly<Props>): ReactNode {
  const presentation = useNetworkDestinationsPresentation(props);

  return (
    <g>
      {getTravelCostsFromInput(props.input).map((node, index) => {
        return (
          <DestinationLedgerRow
            key={node.id}
            node={node}
            index={index}
            input={props.input}
            frame={props.frame}
            accent={props.accent}
            highlightColor={presentation.tokens.color.highlight}
          />
        );
      })}
    </g>
  );
}

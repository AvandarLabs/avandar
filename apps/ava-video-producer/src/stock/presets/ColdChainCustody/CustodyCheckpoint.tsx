import { CustodyExceptionOutlines } from "./CustodyExceptionOutlines";
import { CustodyFacts } from "./CustodyFacts";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = {
  checkpoint: Input["crates"][number]["checkpoints"][number];
  /** The middle of the group. */
  x: number;
  y: number;
  /** How far the facts have come in. */
  opacity: number;
  /** How strong the outlines around open facts are, if there are any now. */
  emphasis: number | undefined;
  accent: string;
  showMonitoring: boolean;
};

/** The facts recorded for one container at one stop it has reached. */
export function CustodyCheckpoint({
  checkpoint,
  x,
  y,
  opacity,
  emphasis,
  accent,
  showMonitoring,
}: Readonly<Props>): ReactNode {
  return (
    <g
      data-stop={checkpoint.stopId}
      data-state={checkpoint.state}
      data-acknowledged={checkpoint.acknowledged}
      data-seal={checkpoint.seal}
      opacity={opacity}
      transform={`translate(${x} ${y})`}
    >
      {emphasis === undefined ? undefined : (
        // Under the facts, so nothing can cover them.
        <CustodyExceptionOutlines
          {...{ checkpoint, showMonitoring }}
          opacity={emphasis}
        />
      )}
      <CustodyFacts {...{ checkpoint, accent, showMonitoring }} />
    </g>
  );
}

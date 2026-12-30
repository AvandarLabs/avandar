import { CustodyFactMark } from "./CustodyFactMark";
import { FACT_OFFSETS } from "./getCustodyLayoutFromInput";
import type { Input } from "./ColdChainCustody.schema";
import type { ReactNode } from "react";

type Props = {
  checkpoint: Input["crates"][number]["checkpoints"][number];
  accent: string;
  showMonitoring: boolean;
};

/** What one stop recorded: monitoring, acknowledgement and seal, each apart. */
export function CustodyFacts({
  checkpoint,
  accent,
  showMonitoring,
}: Readonly<Props>): ReactNode {
  const { monitoring, acknowledgement, seal } = FACT_OFFSETS;
  return (
    <g>
      {showMonitoring ? (
        <g data-monitoring={checkpoint.state}>
          <CustodyFactMark
            kind="monitoring"
            value={checkpoint.state}
            x={monitoring}
            y={0}
            accent={accent}
          />
        </g>
      ) : undefined}
      <g data-ack={checkpoint.acknowledged}>
        <CustodyFactMark
          kind="acknowledgement"
          value={checkpoint.acknowledged}
          x={acknowledgement}
          y={0}
          accent={accent}
        />
      </g>
      <g data-seal-mark={checkpoint.seal}>
        <CustodyFactMark
          kind="seal"
          value={checkpoint.seal}
          x={seal}
          y={0}
          accent={accent}
        />
      </g>
    </g>
  );
}

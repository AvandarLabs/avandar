import { FundingEnvelope } from "./FundingEnvelope/FundingEnvelope";
import type { getAllocationTokensFromInputAndFrame } from "./getAllocationTokensFromInputAndFrame";
import type { Input } from "./PooledDonorAllocation.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  tokens: ReturnType<typeof getAllocationTokensFromInputAndFrame>;
  frame: number;
  accent: string;
};

/** Each envelope total reflects its actual arrived donor-attributed credits. */
export function FundingRequests({
  input,
  tokens,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.requests.map((request, index) => {
        const assigned = tokens.filter((token) => {
          return token.requestId === request.id;
        });
        return (
          <FundingEnvelope
            key={request.id}
            input={input}
            index={index}
            allocatedCredits={
              assigned.filter((token) => {
                return token.arrived;
              }).length
            }
            totalAssigned={assigned.length}
            frame={frame}
            accent={accent}
          />
        );
      })}
    </g>
  );
}

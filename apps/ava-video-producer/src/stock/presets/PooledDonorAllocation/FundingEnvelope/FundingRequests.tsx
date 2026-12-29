import { propEq } from "@avandar/utils";
import { FundingEnvelope } from "./FundingEnvelope";
import { FundingRequestLabels } from "./FundingRequestLabels";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { EnvelopePlace } from "../fundingPlan/getEnvelopesFromInput";
import type { FundingScene } from "../fundingScene/getFundingSceneFromPlan";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  envelopes: readonly EnvelopePlace[];
  scene: FundingScene;
  look: FundingLook;
};

/** Every request with its envelope, its tag and the credits it has got. */
export function FundingRequests({
  input,
  envelopes,
  scene: { credits, closed },
  look,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.requests.map(({ id }, index) => {
        const assigned = credits.filter(({ identity }) => {
          return identity.requestId === id;
        });
        return (
          <FundingEnvelope
            key={id}
            requestId={id}
            index={index}
            place={envelopes[index]}
            numArrived={assigned.filter(propEq("owner", "request")).length}
            numAssigned={assigned.length}
            hasTotals={input.showAllocationTotals}
            closed={closed.get(id) ?? 0}
            look={look}
          />
        );
      })}
      <FundingRequestLabels
        requests={input.requests}
        envelopes={envelopes}
        look={look}
      />
    </g>
  );
}

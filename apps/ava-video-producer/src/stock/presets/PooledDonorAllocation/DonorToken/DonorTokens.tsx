import { DonorToken } from "./DonorToken";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { CreditPose } from "../fundingScene/getFundingSceneFromPlan";
import type { Input } from "../PooledDonorAllocation.schema";
import type { ReactNode } from "react";

type Props = {
  requests: Input["requests"];
  credits: readonly CreditPose[];
  look: FundingLook;
};

/** Every credit, wherever it is right now. */
export function DonorTokens({
  requests,
  credits,
  look,
}: Readonly<Props>): ReactNode {
  return credits.map((credit) => {
    const { donor, donorIndex, unitIndex } = credit.identity;
    const requestIndex = requests.findIndex(({ id }) => {
      return id === donor.earmarkedRequestId;
    });
    return (
      <DonorToken
        key={`${donorIndex}:${unitIndex}`}
        credit={credit}
        requestNumber={requestIndex + 1}
        look={look}
      />
    );
  });
}

import { FLEXIBLE_SIGN } from "../RequestTag/requestTag.constants";
import { RequestTagNumber } from "../RequestTag/RequestTagNumber";
import { useRequestTag } from "../RequestTag/useRequestTag";
import { DonorMark } from "./DonorMark";
import { DonorTokenOutline } from "./DonorTokenOutline";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { CreditPose } from "../fundingScene/getFundingSceneFromPlan";
import type { ReactNode } from "react";

type Props = {
  credit: CreditPose;
  /** The number of the request it is earmarked for, or 0 without one. */
  requestNumber: number;
  look: FundingLook;
};

/** One credit with the mark of its donor and what it may be used for. */
export function DonorToken({
  credit,
  requestNumber,
  look,
}: Readonly<Props>): ReactNode {
  const { path } = useRequestTag();
  const { identity, owner, x, y } = credit;
  const { donor, donorIndex, unitIndex, requestId } = identity;
  const earmark = donor.earmarkedRequestId;
  const hasArrived = owner === "request" && requestId !== null;
  return (
    <g
      data-token={`${donorIndex}:${unitIndex}`}
      data-donor={donor.id}
      data-owner={owner}
      data-request={hasArrived ? requestId : undefined}
      data-earmark={earmark ?? undefined}
      data-flexible={earmark === null}
      data-x={x}
      data-y={y}
      transform={`translate(${x} ${y})`}
    >
      <DonorTokenOutline look={look} />
      <DonorMark credit={credit} look={look} />
      {earmark === null ? (
        <path d={FLEXIBLE_SIGN} fill={look.flexible} />
      ) : (
        <>
          <g data-earmark-tag={earmark}>
            <path d={path} fill={look.tag} />
          </g>
          <RequestTagNumber
            requestNumber={requestNumber}
            offset={{ x, y }}
            color={look.tagNumber}
            fit={{
              slotId: `tokens.${donorIndex}.${unitIndex}.ordinal`,
              fieldPath: ["contributions", donorIndex, "earmarkedRequestId"],
            }}
          />
        </>
      )}
    </g>
  );
}

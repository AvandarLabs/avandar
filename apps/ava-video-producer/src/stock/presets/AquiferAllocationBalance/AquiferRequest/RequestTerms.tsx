import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { AQUIFER_CUES } from "../aquiferCues.constants";
import { useQuietInk } from "../useQuietInk";
import { RequestTerm } from "./RequestTerm";
import type { Input } from "../AquiferAllocationBalance.schema";
import type { AquiferType } from "../useAquiferType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  refused: number;
  type: AquiferType;
};

/** What is asked for, and both parts of it once the planner has decided. */
export function RequestTerms({
  frame,
  input: { copy, flows, showUnallocatedRequest },
  refused,
  type,
}: Readonly<Props>): ReactNode {
  const quietInk = useQuietInk();
  const { decided, named } = AQUIFER_CUES;
  const term = { type, unit: copy.unit };
  return (
    <>
      <RequestTerm
        {...term}
        owner="requested"
        label={copy.requested}
        amount={flows.requestedWithdrawalM3}
        fieldPath={["flows", "requestedWithdrawalM3"]}
      />
      <CueFadeIn {...{ frame }} cue={decided} last={named} step="reveal">
        <RequestTerm
          {...term}
          owner="approved"
          number={2}
          label={copy.approved}
          amount={flows.approvedWithdrawalM3}
          fieldPath={["flows", "approvedWithdrawalM3"]}
        />
        {showUnallocatedRequest ? (
          <RequestTerm
            {...term}
            owner="unallocated"
            number={4}
            label={copy.unallocated}
            amount={refused}
            fieldPath={["flows"]}
            color={quietInk}
          />
        ) : undefined}
      </CueFadeIn>
    </>
  );
}

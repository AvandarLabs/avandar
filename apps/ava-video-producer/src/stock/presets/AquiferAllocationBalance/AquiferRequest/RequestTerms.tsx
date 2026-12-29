import { useQuietInk } from "../../../primitives/useQuietInk";
import { AQUIFER_CUES } from "../aquiferCues.constants";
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
      {frame < AQUIFER_CUES.decided ? undefined : (
        <>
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
        </>
      )}
    </>
  );
}

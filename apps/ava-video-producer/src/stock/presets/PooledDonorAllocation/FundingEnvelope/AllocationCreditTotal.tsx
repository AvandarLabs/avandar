import { AllocationCheckedRawText } from "../AllocationCheckedRawText";
import type { useFundingEnvelopePresentation } from "./useFundingEnvelopePresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useFundingEnvelopePresentation>,
  "index" | "accent" | "allocatedCredits" | "request"
>;
/** Render the checked allocation credit total. */
export function AllocationCreditTotal({
  index,
  allocatedCredits,
  accent,
  request,
}: Readonly<Props>): ReactNode {
  return (
    <AllocationCheckedRawText
      slotId={`requests.${index}.allocatedCredits`}
      text={String(allocatedCredits)}
      fill={accent}
      allocationTotalId={request.id}
    />
  );
}

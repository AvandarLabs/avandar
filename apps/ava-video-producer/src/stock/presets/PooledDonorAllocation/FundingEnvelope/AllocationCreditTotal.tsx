import { AllocationCheckedRawText } from "../AllocationCheckedRawText";
import type { useFundingEnvelopePresentation } from "./useFundingEnvelopePresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useFundingEnvelopePresentation>,
  "index" | "accent" | "allocatedCredits" | "request"
>;
/** Render the checked allocation credit total. */
export function AllocationCreditTotal(props: Readonly<Props>): ReactNode {
  return (
    <AllocationCheckedRawText
      slotId={`requests.${props.index}.allocatedCredits`}
      text={String(props.allocatedCredits)}
      fill={props.accent}
      allocationTotalId={props.request.id}
    />
  );
}

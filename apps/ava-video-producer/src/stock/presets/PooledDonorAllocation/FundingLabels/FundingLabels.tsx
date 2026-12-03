import { AllocationCheckedLabel } from "../AllocationCheckedLabel";
import { getFundingLabelsLayout } from "./getFundingLabelsLayout";
import type { Input } from "../PooledDonorAllocation.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Pool restrictions, attribution and units stay outside token travel. */
export function FundingLabels(props: Readonly<Props>): ReactNode {
  const presentation = getFundingLabelsLayout(props);
  return (
    <g>
      {presentation.slots.map((slot) => {
        return (
          <AllocationCheckedLabel key={slot.slotId} slotId={slot.slotId} />
        );
      })}
      {props.input.contributions.map((donor, index) => {
        return (
          <AllocationCheckedLabel
            key={donor.id}
            slotId={`contributions.${index}.donorLabel`}
          />
        );
      })}
    </g>
  );
}

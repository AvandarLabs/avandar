import { SketchedShape } from "../../../primitives/SketchedShape";
import { AllocationCheckedLabel } from "../AllocationCheckedLabel";
import { AllocationCheckedRawText } from "../AllocationCheckedRawText";
import { AllocationCreditTotal } from "./AllocationCreditTotal";
import { useFundingEnvelopePresentation } from "./useFundingEnvelopePresentation";
import type { Input } from "../PooledDonorAllocation.schema.ts";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
  allocatedCredits: number;
};
/** Funding-request envelope stays below every contributed identity mark. */
export function FundingEnvelope(props: Readonly<Props>): ReactNode {
  const presentation = useFundingEnvelopePresentation(props);

  return (
    <g>
      <g data-envelope={presentation.request.id} data-edge={presentation.top}>
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${presentation.x} ${presentation.top + 12 * (1 - presentation.motion.ramp(props.frame, 118, presentation.motion.scale(14), presentation.motion.exit.easing))} H${presentation.x + presentation.width - 18} V${presentation.top + 42} H${presentation.x} Z M${presentation.x} ${presentation.top} L${presentation.x + presentation.width / 2 - 9} ${presentation.top + 28} L${presentation.x + presentation.width - 18} ${presentation.top}`,
          }}
          profile={presentation.tokens.sketch.shape}
          fill={presentation.tokens.color.surface}
          stroke={props.accent}
        />
      </g>
      <AllocationCheckedRawText
        slotId={`requests.${props.index}.ordinal`}
        fill={presentation.tokens.color.highlight}
      />
      <AllocationCheckedLabel slotId={`requests.${props.index}.label`} />
      {props.input.showAllocationTotals ? (
        <AllocationCreditTotal
          index={props.index}
          accent={presentation.accent}
          allocatedCredits={presentation.allocatedCredits}
          request={presentation.request}
        />
      ) : undefined}
    </g>
  );
}

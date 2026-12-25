import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { AquiferAmount } from "../AquiferAmount";
import { AQUIFER_CUES } from "../aquiferCues.constants";
import { LowLabel } from "../LowLabel";
import type { Input } from "../AquiferAllocationBalance.schema";
import type { AquiferType } from "../useAquiferType";
import type { AquiferPort } from "./aquiferPorts.constants";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  port: AquiferPort;
  type: AquiferType;
};

/** The name of a flow. Its amount shows when the line has arrived. */
export function FlowTerm({
  frame,
  input: { copy, flows },
  port: { owner, valueField, labelField, sign, label, amountY },
  type,
}: Readonly<Props>): ReactNode {
  const amount = flows[valueField];
  const cue = AQUIFER_CUES[owner === "recharge" ? "contact" : "delivered"];
  return (
    <g data-budget-term={owner}>
      <LowLabel
        {...label}
        text={copy[labelField]}
        type={type.label}
        fit={{ slotId: `${owner}.label`, fieldPath: ["copy", labelField] }}
      />
      <CueFadeIn {...{ frame, cue }} last={cue + 12} step="reveal">
        <AquiferAmount
          {...{ owner, type: type.amount, unit: copy.unit }}
          fieldPath={["flows", valueField]}
          amount={`${amount > 0 ? sign : ""}${amount}`}
          x={label.x}
          y={amountY}
          width={label.width}
        />
      </CueFadeIn>
    </g>
  );
}

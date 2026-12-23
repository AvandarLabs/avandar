import { FitText } from "../../../primitives/FitText/FitText";
import type { CarbonStorageAccounting } from "../CarbonStorageAccounting";
import type { ReactNode } from "react";

type Props = {
  input: Parameters<typeof CarbonStorageAccounting>[0]["input"];
};

/** Renders the action label label with authored geometry. */
export function CarbonDecisionActionLabel({
  input,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={input.decision.actionLabel}
      fit={{
        slotId: "decision.actionLabel",
        fieldPath: ["decision", "actionLabel"],
      }}
      x={50}
      y={188}
      width={450}
      fontSize={12}
      maxLines={2}
      breakLongWords
      normalizeWhitespace
    />
  );
}

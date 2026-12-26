import { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

/** Paints corridor decision labels at its authored placement. */
export function CorridorDecisionLabels({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  return (
    <>
      <FitText
        text={input.decision.actorLabel}
        fit={{
          slotId: "decision.actorLabel",
          fieldPath: ["decision", "actorLabel"],
        }}
        x={32}
        y={90}
        width={360}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <FitText
        text={input.decision.actionLabel}
        fit={{
          slotId: "decision.actionLabel",
          fieldPath: ["decision", "actionLabel"],
        }}
        x={550}
        y={90}
        width={378}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}

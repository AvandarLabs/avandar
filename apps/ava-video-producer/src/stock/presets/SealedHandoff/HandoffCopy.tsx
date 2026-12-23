import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeLabel } from "./EnvelopeLabel";
import type { Input } from "./SealedHandoff.schema";
import type { HandoffPhases } from "./useHandoffPhases";
import type { ReactNode } from "react";

type Props = { state: HandoffPhases["state"]; input: Input };
const CLOSED_COPY_STATES = ["contents", "covered", "received"] as const;

function _getCopyWitnesses(input: Input) {
  const states =
    input.revealRule === "recipient"
      ? ([...CLOSED_COPY_STATES, "opened"] as const)
      : CLOSED_COPY_STATES;
  return states.map((state) => {
    return {
      text: input.copy[state],
      slotId: `copy.${state}`,
      fieldPath: ["copy", state],
    };
  });
}

/**
 * The title names what the envelope has come to: open, closed, received or
 * opened.
 */
export function HandoffCopy({ state, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  return (
    <g>
      <EnvelopeLabel
        text={input.copy[state]}
        slotId={`copy.${state}`}
        fieldPath={["copy", state]}
        {...{ x: 480, y: 72, width: 700, fittedSize: 14, anchor: "middle" }}
        witnesses={_getCopyWitnesses(input)}
      />
      <FitText
        text={input.copy.example}
        fit={{ slotId: "copy.example", fieldPath: ["copy", "example"] }}
        x={480}
        y={580}
        width={700}
        fontSize={14}
        maxLines={2}
        anchor="middle"
        normalizeWhitespace
        breakLongWords
        color={tokens.color.textMuted}
      />
    </g>
  );
}

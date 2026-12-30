import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeLabel } from "./EnvelopeLabel";
import { useHandoffTitle } from "./useHandoffTitle";
import type { Input } from "./SealedHandoff.schema";
import type { HandoffPhases } from "./useHandoffPhases";
import type { ReactNode } from "react";

type Props = { phases: HandoffPhases; input: Input };

/** The title stands above the raised flap of the open envelope. */
const TITLE = {
  x: 480,
  y: 72,
  bottom: 108,
  width: 700,
  fittedSize: 14,
} as const;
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
export function HandoffCopy({ phases, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const title = useHandoffTitle({ phases, input });
  if (!input.showLabels) {
    return undefined;
  }
  return (
    <g>
      <EnvelopeLabel
        text={input.copy[title]}
        slotId={`copy.${title}`}
        fieldPath={["copy", title]}
        {...TITLE}
        anchor="middle"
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

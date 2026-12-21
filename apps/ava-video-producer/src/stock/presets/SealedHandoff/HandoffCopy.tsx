import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeLabel } from "./EnvelopeLabel";
import type { Input } from "./SealedHandoff.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input };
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
 * State copy follows closure, arrival and the separately authored recipient
 * reveal.
 */
export function HandoffCopy({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (!input.showLabels) {
    return undefined;
  }
  const state =
    frame < 66
      ? "contents"
      : frame < 108
        ? "covered"
        : input.revealRule === "recipient" && frame >= 120
          ? "opened"
          : "received";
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

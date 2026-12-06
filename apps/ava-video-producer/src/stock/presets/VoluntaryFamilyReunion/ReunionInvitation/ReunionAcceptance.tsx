import { FitText } from "../../../primitives/FitText/FitText";
import { SketchedShape } from "../../../primitives/SketchedShape";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { useReunionInvitationPresentation } from "./useReunionInvitationPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useReunionInvitationPresentation>,
  "input" | "x" | "tokens" | "accent" | "scales"
> & { fit: TextFitHint };
/** Render the reunion acceptance. */
export function ReunionAcceptance({
  input,
  x,
  tokens,
  accent,
  scales,
  fit,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <FitText
        fit={fit}
        text={input.invitationLabels.acceptance}
        x={x + 14}
        y={270}
        width={168}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <g data-acceptance-mark>
        <SketchedShape
          shape={{ kind: "path", d: `M${x + 180} 282 l6 6 l12 -17` }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={accent}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      </g>
    </g>
  );
}

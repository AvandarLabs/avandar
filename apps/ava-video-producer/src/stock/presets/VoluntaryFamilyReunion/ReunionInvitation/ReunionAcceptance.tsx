import { SketchedShape } from "../../../primitives/SketchedShape";
import { ReunionCheckedLabel } from "../ReunionCheckedLabel";
import type { useReunionInvitationPresentation } from "./useReunionInvitationPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useReunionInvitationPresentation>,
  "input" | "groupIndex" | "x" | "tokens" | "accent" | "scales"
>;
/** Render the reunion acceptance. */
export function ReunionAcceptance({
  groupIndex,
  input,
  x,
  tokens,
  accent,
  scales,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <ReunionCheckedLabel
        slotId={`invitations.${groupIndex}.acceptance`}
        text={input.invitationLabels.acceptance}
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

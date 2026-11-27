import { SketchedShape } from "../../../primitives/SketchedShape";
import { ReunionCheckedLabel } from "../ReunionCheckedLabel";
import type { useReunionInvitationPresentation } from "./useReunionInvitationPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useReunionInvitationPresentation>,
  "input" | "groupIndex" | "x" | "tokens" | "accent" | "scales"
>;
/** Render the reunion acceptance. */
export function ReunionAcceptance(props: Readonly<Props>): ReactNode {
  return (
    <g>
      <ReunionCheckedLabel
        slotId={`invitations.${props.groupIndex}.acceptance`}
        text={props.input.invitationLabels.acceptance}
      />
      <g data-acceptance-mark>
        <SketchedShape
          shape={{ kind: "path", d: `M${props.x + 180} 282 l6 6 l12 -17` }}
          profile={props.tokens.sketch.shape}
          fill="none"
          stroke={props.accent}
          strokeWidth={props.scales.stroke(props.tokens.stroke.emphasis)}
        />
      </g>
    </g>
  );
}

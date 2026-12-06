import { FitText } from "../../../primitives/FitText/FitText";
import { StockRect } from "../../../primitives/StockRect";
import { ReunionAcceptance } from "./ReunionAcceptance";
import { useReunionInvitationPresentation } from "./useReunionInvitationPresentation";
import type { Input } from "../VoluntaryFamilyReunion.schema.ts";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  frame: number;
  accent: string;
};

function _getInvitationCard(left: number, radius: number, roughness: number) {
  return {
    left,
    top: 194,
    width: 220,
    height: 116,
    radius,
    stroke: 0.5,
    unsupportedGeometry: roughness ? ("rough-box" as const) : undefined,
  };
}

function _getInvitationHeadingFit(
  groupIndex: number,
  card: ReturnType<typeof _getInvitationCard>,
) {
  return {
    slotId: `invitations.${groupIndex}.heading`,
    fieldPath: ["invitationLabels", "heading"],
    container: card,
    unsupportedGeometry: card.unsupportedGeometry,
  };
}

function _getInvitationAcceptanceFit(
  groupIndex: number,
  card: ReturnType<typeof _getInvitationCard>,
) {
  return {
    slotId: `invitations.${groupIndex}.acceptance`,
    fieldPath: ["invitationLabels", "acceptance"],
    container: card,
    unsupportedGeometry: card.unsupportedGeometry,
  };
}
/** Separate accepted invitations stay with the two authored groups. */
export function ReunionInvitation(props: Readonly<Props>): ReactNode {
  const presentation = useReunionInvitationPresentation(props);
  const card = _getInvitationCard(
    presentation.x,
    presentation.scales.corner(6),
    presentation.tokens.sketch.box.roughness,
  );

  return (
    <g
      data-invitation={props.input.groups[props.groupIndex].id}
      data-accepted={presentation.accepted}
    >
      <StockRect
        x={card.left}
        y={card.top}
        width={card.width}
        height={card.height}
        rx={card.radius}
        fill={presentation.tokens.color.surface}
        stroke={
          presentation.accepted ? props.accent : presentation.tokens.color.line
        }
      />
      <FitText
        fit={_getInvitationHeadingFit(props.groupIndex, card)}
        text={props.input.invitationLabels.heading}
        x={presentation.x + 14}
        y={216}
        width={192}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      {presentation.accepted ? (
        <ReunionAcceptance
          {...presentation}
          fit={_getInvitationAcceptanceFit(props.groupIndex, card)}
        />
      ) : undefined}
    </g>
  );
}

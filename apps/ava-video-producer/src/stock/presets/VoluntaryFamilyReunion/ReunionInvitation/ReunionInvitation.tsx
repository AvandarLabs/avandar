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

function _getInvitationCard(
  presentation: ReturnType<typeof useReunionInvitationPresentation>,
) {
  return {
    left: presentation.x,
    top: 194,
    width: 220,
    height: 116,
    radius: presentation.scales.corner(6),
    stroke: 0.5,
    unsupportedGeometry: presentation.tokens.sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
}

function _getInvitationFits({
  groupIndex,
  card,
}: Readonly<{
  groupIndex: number;
  card: ReturnType<typeof _getInvitationCard>;
}>) {
  return {
    heading: {
      slotId: `invitations.${groupIndex}.heading`,
      fieldPath: ["invitationLabels", "heading"],
      container: card,
      unsupportedGeometry: card.unsupportedGeometry,
    },
    acceptance: {
      slotId: `invitations.${groupIndex}.acceptance`,
      fieldPath: ["invitationLabels", "acceptance"],
      container: card,
      unsupportedGeometry: card.unsupportedGeometry,
    },
  };
}

/** Separate accepted invitations stay with the two authored groups. */
export function ReunionInvitation(props: Readonly<Props>): ReactNode {
  const presentation = useReunionInvitationPresentation(props);
  const { x, accepted, tokens } = presentation;
  const card = _getInvitationCard(presentation);
  const fits = _getInvitationFits({ groupIndex: props.groupIndex, card });

  return (
    <g
      data-invitation={props.input.groups[props.groupIndex].id}
      data-accepted={accepted}
    >
      <StockRect
        x={card.left}
        y={card.top}
        width={card.width}
        height={card.height}
        rx={card.radius}
        fill={tokens.color.surface}
        stroke={accepted ? props.accent : tokens.color.line}
      />
      <FitText
        fit={fits.heading}
        text={props.input.invitationLabels.heading}
        x={x + 14}
        y={216}
        width={192}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      {accepted ? (
        <ReunionAcceptance {...presentation} fit={fits.acceptance} />
      ) : undefined}
    </g>
  );
}

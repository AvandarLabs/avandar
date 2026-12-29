import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCheckPlaceFromLead } from "../getCheckPlaceFromLead";
import { getMeetingFromInput } from "../getMeetingFromInput";
import { REUNION_CUES } from "../reunionCues.constants";
import { REUNION_PLACES } from "../reunionPlaces.constants";
import { ReunionCheck } from "./ReunionCheck";
import { ReunionInvitationText } from "./ReunionInvitationText";
import type { Input } from "../VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  frame: number;
  accent: string;
};

const { card, groups } = REUNION_PLACES;

/**
 * A group's own invitation. It shows the proposal until the group's lead
 * touches the box under it. That box gets a check then, and the answer takes
 * the place of the proposal.
 */
export function ReunionInvitation({
  input,
  groupIndex,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isAccepted = frame >= REUNION_CUES.agreed[groupIndex];
  const { box, check } = getCheckPlaceFromLead(
    getMeetingFromInput(input).places[groupIndex][0].start,
  );
  const paint = {
    fill: color.surface,
    stroke: isAccepted ? accent : color.line,
  };
  return (
    <g data-invitation={input.groups[groupIndex].id} data-accepted={isAccepted}>
      <SteadyRect {...{ ...box, ...paint }} data-check-box />
      <SteadyRect
        {...paint}
        data-invitation-card
        x={groups[groupIndex].cardLeft}
        y={card.top}
        width={card.width}
        height={card.height}
        rx={scales.corner(6)}
      />
      <ReunionInvitationText {...{ input, groupIndex, isAccepted }} />
      {isAccepted ? <ReunionCheck {...check} color={accent} /> : undefined}
    </g>
  );
}

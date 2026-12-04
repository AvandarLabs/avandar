import { propEq } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinationAssignmentConnector } from "./CoordinationAssignmentConnector/CoordinationAssignmentConnector";
import { CoordinationTeamCopyAssignmentKey } from "./CoordinationTeamCopyAssignmentKey/CoordinationTeamCopyAssignmentKey";
import { CoordinationTeamCopyTeamLegendKey } from "./CoordinationTeamCopyTeamLegendKey/CoordinationTeamCopyTeamLegendKey";
import { CoordinationTeamLegendMarker } from "./CoordinationTeamLegendMarker/CoordinationTeamLegendMarker";
import { CoordinationTeamName } from "./CoordinationTeamName/CoordinationTeamName";
import { CoordinationTeamServiceLabel } from "./CoordinationTeamServiceLabel/CoordinationTeamServiceLabel";
import { getCoordinationPlaceColorFromIndex } from "./getCoordinationPlaceColorFromIndex";
import type { Input } from "./CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number; accent: string };

type AssignmentSlotOptions = {
  team: Input["teams"][number];
  index: number;
  frame: number;
};

/** A team that changes place shows its first assignment until the switch. */
function _buildAssignmentSlotId({
  team,
  index,
  frame,
}: Readonly<AssignmentSlotOptions>): string {
  return team.initialPlaceId !== team.agreedPlaceId && frame < 108
    ? `teams.${index}.initialAssignmentKey`
    : `teams.${index}.assignmentKey`;
}

/**
 * A token number and destination letter make each named team's assignment
 * explicit.
 */
export function CoordinationTeamCopy({
  input,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const team = input.teams[index],
    reference = frame >= 108 ? team.agreedPlaceId : team.initialPlaceId;
  const placeIndex = input.places.findIndex(propEq("id", reference)),
    color = getCoordinationPlaceColorFromIndex({
      index: placeIndex,
      accent,
      color: tokens.color,
    });
  const y = 130 + 100 * index;
  return (
    <g data-team-legend={team.id} data-assignment-place={reference}>
      <CoordinationTeamLegendMarker
        y={y}
        input={input}
        scales={scales}
        tokens={tokens}
        color={color}
      />
      <CoordinationTeamCopyTeamLegendKey
        input={input}
        tokens={tokens}
        index={index}
      />
      <CoordinationAssignmentConnector tokens={tokens} color={color} y={y} />
      <CoordinationTeamCopyAssignmentKey
        slotId={_buildAssignmentSlotId({ team, index, frame })}
        teamIndex={index}
        placeIndex={placeIndex}
        color={color}
      />
      <CoordinationTeamName team={team} index={index} />
      <CoordinationTeamServiceLabel team={team} index={index} />
    </g>
  );
}

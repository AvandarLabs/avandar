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
/**
 * A token number and destination letter make each named team's assignment
 * explicit.
 */
export function CoordinationTeamCopy(props: Readonly<Props>): ReactNode {
  const { input, index, frame, accent } = props;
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
  const assignmentSlotId =
    team.initialPlaceId !== team.agreedPlaceId && frame < 108
      ? `teams.${index}.initialAssignmentKey`
      : `teams.${index}.assignmentKey`;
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
        slotId={assignmentSlotId}
        teamIndex={index}
        placeIndex={placeIndex}
        color={color}
      />
      <CoordinationTeamName team={team} index={index} />
      <CoordinationTeamServiceLabel team={team} index={index} />
    </g>
  );
}

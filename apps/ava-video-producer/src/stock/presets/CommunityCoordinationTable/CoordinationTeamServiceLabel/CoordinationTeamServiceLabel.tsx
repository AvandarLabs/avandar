import { CoordinationLabel } from "../CoordinationLabel";
import { getCoordinationLabelFit } from "../getCoordinationTextFit";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = {
  team: Input["teams"][number];
  index: number;
};

/** Renders the team's service line under its name. */
export function CoordinationTeamServiceLabel({
  team,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <CoordinationLabel
      text={team.serviceLabel}
      x={660}
      y={177 + 100 * index}
      width={260}
      fontSize={12}
      maxLines={3}
      fit={getCoordinationLabelFit(`teams.${index}.serviceLabel`, [
        "teams",
        index,
        "serviceLabel",
      ])}
    />
  );
}

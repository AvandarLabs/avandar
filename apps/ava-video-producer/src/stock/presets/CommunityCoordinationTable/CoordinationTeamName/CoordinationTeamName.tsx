import { CoordinationLabel } from "../CoordinationLabel";
import { getCoordinationLabelFit } from "../getCoordinationTextFit";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = {
  team: Input["teams"][number];
  index: number;
};

/** Renders the team's name in the right rail. */
export function CoordinationTeamName({
  team,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <CoordinationLabel
      text={team.label}
      x={660}
      y={130 + 100 * index}
      width={260}
      fontSize={12}
      maxLines={3}
      fit={getCoordinationLabelFit(`teams.${index}.label`, [
        "teams",
        index,
        "label",
      ])}
    />
  );
}

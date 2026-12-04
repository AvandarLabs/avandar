import { StockLabel } from "../../../primitives/StockLabel";
import { COORDINATION_DETAIL_SIZE } from "../CommunityCoordinationTable.constants";
import { getCoordinationLabelFit } from "../coordinationTextFitHelpers";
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
    <StockLabel
      text={team.label}
      x={660}
      y={130 + 100 * index}
      width={260}
      fontSize={COORDINATION_DETAIL_SIZE}
      maxLines={3}
      fit={getCoordinationLabelFit({
        slotId: `teams.${index}.label`,
        fieldPath: ["teams", index, "label"],
      })}
    />
  );
}

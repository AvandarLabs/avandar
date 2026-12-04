import { StockLabel } from "../../../primitives/StockLabel";
import { COORDINATION_DETAIL_SIZE } from "../CommunityCoordinationTable.constants";
import { getCoordinationLabelFit } from "../coordinationTextFitHelpers";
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
    <StockLabel
      text={team.serviceLabel}
      x={660}
      y={177 + 100 * index}
      width={260}
      fontSize={COORDINATION_DETAIL_SIZE}
      maxLines={3}
      fit={getCoordinationLabelFit({
        slotId: `teams.${index}.serviceLabel`,
        fieldPath: ["teams", index, "serviceLabel"],
      })}
    />
  );
}

import { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = {
  index: number;
  team: Input["teams"][number];
  y: number;
};

/** Renders the service label label with authored geometry. */
export function CoordinationTeamServiceLabel({
  team,
  y,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={team.serviceLabel}
      fit={{
        slotId: `teams.${index}.serviceLabel`,
        fieldPath: ["teams", index, "serviceLabel"],
      }}
      x={660}
      y={y + 47}
      width={260}
      fontSize={12}
      maxLines={3}
      breakLongWords
      normalizeWhitespace
    />
  );
}

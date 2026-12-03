import { CoordinationCheckedKey } from "../CoordinationCheckedKey";
import type { getCoordinationPlaceColorFromIndex } from "../getCoordinationPlaceColorFromIndex";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  color: ReturnType<typeof getCoordinationPlaceColorFromIndex>;
};

/** Renders the assignment key with authored geometry. */
export function CoordinationTeamCopyAssignmentKey({
  slotId,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <CoordinationCheckedKey
      slotId={slotId}
      dataAttribute="assignment-key"
      fill={color}
    />
  );
}

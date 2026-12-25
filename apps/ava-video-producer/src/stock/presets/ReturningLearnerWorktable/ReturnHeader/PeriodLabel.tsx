import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReturnScene } from "../useReturnScene";
import type { ReactNode } from "react";

type Props = {
  stage: ReturnScene["stage"];
  text: string;
  type: RoomyType;
};

const PERIOD = { x: 32, y: 42, width: 896, maxLines: 1, bottom: 52 };

/** The period the learner is in. Each one shows when the learner arrives. */
export function PeriodLabel({ stage, text, type }: Readonly<Props>): ReactNode {
  return (
    <RoomyLabel
      {...{ ...PERIOD, text, type }}
      fit={{
        slotId: `periodLabels.${stage}`,
        fieldPath: ["periodLabels", stage],
      }}
    />
  );
}

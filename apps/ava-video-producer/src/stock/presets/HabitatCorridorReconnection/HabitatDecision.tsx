import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { PlannerControl } from "./PlannerControl";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

type Props = {
  decision: Input["decision"];
  /** How far the hand has come to the control. */
  reach: number;
  type: RoomyType;
};

const LINE = { y: 92, maxLines: 5, bottom: 128 };
const LABELS = {
  actorLabel: { ...LINE, x: 120, width: 340 },
  actionLabel: { ...LINE, x: 480, width: 448 },
};

/** Who decides on the strip and what they decide, with a hand to set it. */
export function HabitatDecision({
  decision,
  reach,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <PlannerControl {...{ reach }} />
      {(["actorLabel", "actionLabel"] as const).map((field) => {
        return (
          <RoomyLabel
            key={field}
            {...LABELS[field]}
            {...{ type }}
            text={decision[field]}
            fit={{
              slotId: `decision.${field}`,
              fieldPath: ["decision", field],
            }}
          />
        );
      })}
    </>
  );
}

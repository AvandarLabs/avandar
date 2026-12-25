import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useCopyFill } from "../../../primitives/RoomyLabel/useCardInk";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { PLAN_CARDS, PLAN_NOTES } from "../planLayout.constants";
import { PlannerCardLabel } from "./PlannerCardLabel";
import { usePlannerCard } from "./usePlannerCard";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "boundaryLabels" | "request"> & {
  pose: { x: number; y: number };
  /** The size of the words about what goes over the border. */
  noteType: RoomyType;
  accent: string;
};

const PLAN = { x: 12, y: 22, bottom: 84, width: 256, maxLines: 4 };
/** From the left edge of the plan to its description. */
const INSET = 10;

/** The plan and the words about it, which never part. */
export function PlannerPlan({
  boundaryLabels: { inbound },
  request: { planLabel },
  pose,
  noteType,
  accent,
}: Readonly<Props>): ReactNode {
  const fill = useCopyFill();
  const card = usePlannerCard({ pose, ...PLAN_CARDS.plan });
  const room = { ...PLAN, text: planLabel };
  const type = useRoomyType({ step: "md", rooms: [room] });
  return (
    <>
      <g data-inbound="true" transform={`translate(${pose.x} ${pose.y})`}>
        <SteadyRect
          {...{ x: 0, y: 0, fill }}
          {...card.outline}
          stroke={accent}
        />
        <PlannerCardLabel
          {...{ room, pose, type, card: "copy" }}
          fit={{
            slotId: "inbound.request.planLabel",
            fieldPath: ["request", "planLabel"],
            container: card.container,
          }}
        />
      </g>
      <g data-inbound-label="true">
        <RoomyLabel
          {...PLAN_NOTES.description}
          text={inbound}
          x={pose.x + INSET}
          type={noteType}
          card="surface"
          fit={{
            slotId: "boundaryLabels.inbound",
            fieldPath: ["boundaryLabels", "inbound"],
          }}
        />
      </g>
    </>
  );
}

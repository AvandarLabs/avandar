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

/** From the left edge of the card to all of its words. */
const INSET = 12;
const PLAN = { x: INSET, y: 22, bottom: 84, width: 256, maxLines: 4 };

/**
 * The plan and the words about it on one card, which hides the border and the
 * edges of both sides from them on its way.
 */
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
  const { container } = card;
  return (
    <g data-inbound="true" transform={`translate(${pose.x} ${pose.y})`}>
      <SteadyRect {...{ x: 0, y: 0, fill }} {...card.outline} stroke={accent} />
      <PlannerCardLabel
        {...{ room, pose, type, card: "copy" }}
        fit={{
          slotId: "inbound.request.planLabel",
          fieldPath: ["request", "planLabel"],
          container,
        }}
      />
      <g data-inbound-label="true">
        <PlannerCardLabel
          {...{ pose, card: "copy" }}
          room={{ ...PLAN_NOTES.description, x: INSET, text: inbound }}
          type={noteType}
          fit={{
            slotId: "boundaryLabels.inbound",
            fieldPath: ["boundaryLabels", "inbound"],
            container,
          }}
        />
      </g>
    </g>
  );
}

import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STEP_CARD, type StepRoom } from "./getStepRooms";
import { StepMark } from "./StepMark";
import { StepOutline } from "./StepOutline";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { StepState } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = {
  index: number;
  room: StepRoom;
  type: RoomyType;
  state: StepState;
  accent: string;
};

/** One step of the exercise, outlined strongly while it is its turn. */
export function PracticeStep({
  index,
  room: { cardX, ...label },
  type,
  state,
  accent,
}: Readonly<Props>): ReactNode {
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(5);
  const { top, width, height, mark } = STEP_CARD;
  return (
    <g data-step={index} data-step-state={state}>
      <StepOutline
        {...{ cardX, radius, accent }}
        isActive={state === "active"}
      />
      <StepMark x={cardX + mark} y={top + mark} {...{ state, accent }} />
      <RoomyLabel
        {...label}
        type={type}
        card="surface"
        fit={{
          slotId: `stops.${index}.actionLabel`,
          fieldPath: ["stops", index, "actionLabel"],
          container: { left: cardX, top, width, height, radius, stroke: 0.5 },
        }}
      />
    </g>
  );
}

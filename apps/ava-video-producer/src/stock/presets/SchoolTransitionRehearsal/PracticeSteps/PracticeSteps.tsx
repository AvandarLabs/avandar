import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { getStepRooms } from "./getStepRooms";
import { PracticeStep } from "./PracticeStep";
import type { Input } from "../SchoolTransitionRehearsal.schema";
import type { RehearsalScene } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = Pick<Input, "stops"> &
  Pick<RehearsalScene, "steps"> & { accent: string };

/** The two steps of the exercise, each on a card under its own place. */
export function PracticeSteps({
  stops,
  steps,
  accent,
}: Readonly<Props>): ReactNode {
  const rooms = getStepRooms(stops);
  const type = useRoomyType({ step: "xs", rooms });
  return (
    <g data-practice-strip="">
      {rooms.map((room, index) => {
        return (
          <PracticeStep
            key={stops[index].id}
            state={steps[index]}
            {...{ index, room, type, accent }}
          />
        );
      })}
    </g>
  );
}

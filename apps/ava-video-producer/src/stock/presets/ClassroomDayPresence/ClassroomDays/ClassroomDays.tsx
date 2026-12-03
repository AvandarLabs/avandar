import { ClassroomDayPresenceCheckedLabel } from "../ClassroomDayPresenceCheckedLabel";
import { ClassroomDay } from "./ClassroomDay";
import type { Input } from "../ClassroomDayPresence.schema";
import type { ReactNode } from "react";
/** Inputs for ClassroomDays. */
type Props = { input: Input; activeIndex: number };
/** Numbered authored days provide the visible key for every desk impression. */
export function ClassroomDays({
  input,
  activeIndex,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.days.map((day, index) => {
        return (
          <ClassroomDay
            key={day.id}
            index={index}
            isActive={index === activeIndex}
          />
        );
      })}
      <ClassroomDayPresenceCheckedLabel slotId="caption" />
    </g>
  );
}

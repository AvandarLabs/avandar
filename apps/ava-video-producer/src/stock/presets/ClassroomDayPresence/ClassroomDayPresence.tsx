import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassroomDays } from "./ClassroomDays/ClassroomDays";
import { ClassroomDesk } from "./ClassroomDesk/ClassroomDesk";
import { ClassroomTotals } from "./ClassroomTotals";
import { getClassroomDayPresenceTextSlots } from "./getClassroomDayPresenceTextSlots/getClassroomDayPresenceTextSlots";
import { makeClassroomStateFromInputAndFrame } from "./makeClassroomStateFromInputAndFrame";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ClassroomDayPresence.schema";
import type { ReactNode } from "react";

/** Inputs for ClassroomDayPresence. */
type Props = GraphicProps & { input: Input };

/** Persistent desks keep present, absent and unknown daily records distinct. */
export function ClassroomDayPresence({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getClassroomDayPresenceTextSlots({ input, theme });
  const { activeIndex, transition, desks, day } =
    makeClassroomStateFromInputAndFrame({ motion, frame, input });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ClassroomDays input={input} activeIndex={activeIndex} />
        {desks.map((desk, learnerIndex) => {
          return (
            <ClassroomDesk
              key={desk.id}
              desk={desk}
              learnerIndex={learnerIndex}
              transition={transition}
              accent={accent}
              input={input}
              activeIndex={activeIndex}
            />
          );
        })}
        <ClassroomTotals input={input} day={day} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}

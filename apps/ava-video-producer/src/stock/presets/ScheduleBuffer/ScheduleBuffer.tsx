import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getScheduleBufferTextSlots } from "./getScheduleBufferTextSlots/getScheduleBufferTextSlots";
import { getScheduleGeometryFromInputAndFrame } from "./getScheduleGeometryFromInputAndFrame";
import { ScheduleBackdrop } from "./ScheduleBackdrop";
import { ScheduledTask } from "./ScheduledTask";
import { ScheduleInterruption } from "./ScheduleInterruption";
import { ScheduleReserve } from "./ScheduleReserve";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ScheduleBuffer.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/** An interruption shifts later tasks into reserve without moving delivery. */
export function ScheduleBuffer({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getScheduleBufferTextSlots({ input, theme });
  const state = getScheduleGeometryFromInputAndFrame({ motion, frame, input });
  const numSlots = input.tasks.length + 2;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.reveal(frame, 12)}>
        <ScheduleBackdrop />
        {state.tasks.map((task, index) => {
          return (
            <ScheduledTask
              key={task.id}
              task={task}
              index={index}
              input={input}
              frame={frame}
              accent={accent}
              numSlots={numSlots}
            />
          );
        })}
        <ScheduleReserve state={state} input={input} numSlots={numSlots} />
        <ScheduleInterruption
          state={state}
          input={input}
          numSlots={numSlots}
          frame={frame}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}

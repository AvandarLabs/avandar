import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./ScheduleBuffer.schema";
/** Data for getScheduleGeometryFromInputAndFrame. */
type GetScheduleGeometryResult = {
  tasks: Array<{
    x: number;
    width: number;
    id: string;
    label: string;
    duration: number;
  }>;
  delayWidth: number;
  delayX: number;
  delayY: number;
  reserveX: number;
  reserveWidth: number;
  remaining: number;
};

/** Returns the reserve left at the interruption's current travel progress. */
export function getRemainingScheduleReserve({
  input: { reserveUnits, interruption },
  progress,
}: Readonly<{ input: Readonly<Input>; progress: number }>): number {
  return reserveUnits - interruption.duration * progress;
}
/** Exact duration geometry preserves task widths and the fixed endpoint. */
export function getScheduleGeometryFromInputAndFrame({
  frame,
  input,
  motion,
}: Readonly<ScheduleGeometryOptions>): GetScheduleGeometryResult {
  const taskUnits = input.tasks.reduce((total, task) => {
    return total + task.duration;
  }, 0);
  const scale = 880 / (taskUnits + input.reserveUnits);
  const interruptionIndex = input.tasks.findIndex(
    propEq("id", input.interruption.afterTaskId),
  );
  const progress = motion.ramp(
    frame,
    74,
    motion.scale(44),
    motion.travel.easing,
  );
  const delayWidth = input.interruption.duration * scale;
  const remaining = getRemainingScheduleReserve({ input, progress });
  let units = 0;
  const tasks = input.tasks.map((task, index) => {
    const x =
      40 +
      units * scale +
      (index > interruptionIndex ? delayWidth * progress : 0);
    units += task.duration;
    return { ...task, x, width: task.duration * scale };
  });
  return {
    tasks,
    delayWidth,
    delayX: tasks[interruptionIndex].x + tasks[interruptionIndex].width,
    delayY: Motion.mix({
      t: progress,
      from: 230,
      to: 310,
    }),
    reserveX: 40 + taskUnits * scale + delayWidth * progress,
    reserveWidth: remaining * scale,
    remaining,
  };
}

/** Authored schedule and motion inputs for its frame geometry. */
type ScheduleGeometryOptions = {
  frame: number;
  input: Input;
  motion: VideoMotion;
};

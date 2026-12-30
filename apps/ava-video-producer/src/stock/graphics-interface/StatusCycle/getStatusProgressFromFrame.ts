import { PROGRESS_INSET, STATUS_PROGRESS_MAX } from "./StatusCycle.constants";
import type { StatusCycleInput } from "../../presets/StatusCycle/StatusCycle.schema";
import type { Drawing, StatusFrameState } from "./StatusCycle.types";

/**
 * Gives StatusCycle one frame state for cue-aligned labels, icons, markers,
 * and progress paint.
 */
export function getStatusProgressFromFrame({
  input,
  frame,
  motion,
}: Readonly<{
  input: StatusCycleInput;
  frame: number;
  motion: Drawing["motion"];
}>): StatusFrameState {
  const states = input.states;
  const activeIndex = states.reduce((latest, { at }, index) => {
    return frame >= at ? index : latest;
  }, -1);
  const isTerminal = activeIndex === states.length - 1;
  const isBusy = states.length === 3 && activeIndex === 1;
  const isSuccess = isTerminal && input.terminalOutcome === "success";
  const flags = { activeIndex, isBusy, isTerminal, isSuccess };
  if (isSuccess) {
    return { ...flags, percent: STATUS_PROGRESS_MAX };
  }
  if (states.length === 2) {
    return { ...flags, percent: 0 };
  }
  const middleCue = states[1].at;
  const terminalCue = states[2].at;
  const span = terminalCue - middleCue;
  const start = middleCue + Math.min(PROGRESS_INSET, Math.floor(span / 4));
  const end = terminalCue - 1;
  const fraction = motion.ramp(frame, start, end - start, motion.travel.easing);
  const limit = STATUS_PROGRESS_MAX - 1;
  const percent = Math.max(0, Math.min(limit, Math.round(limit * fraction)));
  return { ...flags, percent };
}

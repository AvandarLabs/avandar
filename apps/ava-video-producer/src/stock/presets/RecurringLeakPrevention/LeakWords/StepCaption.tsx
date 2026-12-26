import { LEAK_CUES } from "../leakScheduleHelpers";
import { getLabelFit } from "./getLabelFit";
import { StepWords } from "./StepWords";
import type { Input } from "../RecurringLeakPrevention.schema";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

type Props = Pick<LeakScene, "exits"> &
  Pick<Input, "labels"> & {
    label: "containment" | "test";
    frame: number;
  };

/** A caption of the step that is on, which authors can turn off. */
export function StepCaption({
  label,
  labels,
  exits,
  frame,
}: Readonly<Props>): ReactNode {
  return (
    <StepWords
      isCaption
      text={labels[label]}
      fit={getLabelFit(label)}
      place="tray"
      step="xs"
      when={LEAK_CUES[label]}
      exit={exits[label]}
      frame={frame}
    />
  );
}

import { isTestNamed, LEAK_CUES } from "../leakScheduleHelpers";
import { getLabelFit } from "./getLabelFit";
import { StepCaption } from "./StepCaption";
import { StepWords } from "./StepWords";
import type { Input } from "../RecurringLeakPrevention.schema";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

type Props = Pick<LeakScene, "exits"> & { input: Input; frame: number };

/** The label that says what was seen, by what the test showed. */
const RESULTS = {
  stopped: "stopped",
  "still-leaking": "continued",
  "not-tested": "untested",
} as const satisfies Record<Input["retest"], keyof Input["labels"]>;

/**
 * One headline at a time: what is done about the drops, what is repaired, that
 * it is tested, and what was seen. Only the repair and the result stay when
 * captions are off.
 */
export function LeakHeadlines({
  input,
  exits,
  frame,
}: Readonly<Props>): ReactNode {
  const { labels, repair, retest, showPhaseCaptions } = input;
  const result = RESULTS[retest];
  return (
    <>
      {showPhaseCaptions ? (
        <StepCaption label="containment" {...{ labels, exits, frame }} />
      ) : undefined}
      <StepWords
        text={repair.label}
        fit={{ slotId: "repair.label", fieldPath: ["repair", "label"] }}
        place="joint"
        step="md"
        when={LEAK_CUES.repair}
        exit={exits.repair}
        frame={frame}
      />
      {isTestNamed(input) ? (
        <StepCaption label="test" {...{ labels, exits, frame }} />
      ) : undefined}
      <StepWords
        text={labels[result]}
        fit={getLabelFit(result)}
        place="tray"
        step="md"
        when={LEAK_CUES.result}
        frame={frame}
      />
    </>
  );
}

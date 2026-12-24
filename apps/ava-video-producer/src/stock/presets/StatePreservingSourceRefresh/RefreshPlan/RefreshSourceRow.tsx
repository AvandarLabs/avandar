import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PickerFadeIn } from "../../GroupedValuePicker/PickerFadeIn";
import { REFRESH_CUES } from "../refreshCues.constants";
import { getRefreshStepCue } from "./getRefreshStepCue";
import { RefreshSourceEdge } from "./RefreshSourceEdge";
import { RefreshSourceWords } from "./RefreshSourceWords";
import type { RefreshStep } from "../getRefreshPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  step: RefreshStep;
  frame: number;
  numSteps: number;
};

/** The longest a row takes to appear, and from one row to the next. */
const APPEAR = { frames: 15, stagger: 8 };

/**
 * What the source says about a case, in a rail of its own, level with that
 * case. The place of a case that the source leaves out stays empty.
 */
export function RefreshSourceRow({
  step,
  frame,
  numSteps,
}: Readonly<Props>): ReactNode {
  const { scaleStagger } = GraphicThemeHooks.useGraphicMotion();
  const { index, record, source, sourceIndex } = step;
  const { rail: cue, railEnd: end } = REFRESH_CUES;
  const stagger = scaleStagger(APPEAR.stagger);
  const needed = APPEAR.frames;
  const place = { [source ? "data-source-row" : "data-source-gap"]: record.id };
  return (
    <PickerFadeIn
      {...place}
      frame={frame}
      cue={getRefreshStepCue({ cue, end, index, numSteps, needed, stagger })}
      last={end}
      step="reveal"
    >
      <RefreshSourceEdge {...{ step, frame }} />
      {source ? (
        <RefreshSourceWords {...{ index, source, sourceIndex }} />
      ) : null}
    </PickerFadeIn>
  );
}

import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PUSHDOWN_CUES } from "../pushdownCues.constants";
import { PushdownLabel } from "../PushdownLabel";
import { PUSHDOWN_BADGE, PUSHDOWN_SOURCE } from "../pushdownPlaces.constants";
import { PredicateBadge } from "./PredicateBadge";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { PushdownLayout } from "../usePushdownLayout";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  layout: PushdownLayout;
};

/** The condition moves from the query to the values, and is captioned there. */
export function PushdownPredicate({
  input,
  frame,
  accent,
  layout: { badge },
}: Readonly<Props>): ReactNode {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const { travel: cue, dock, dockEnd } = PUSHDOWN_CUES;
  const { startLeft, dockLeft } = PUSHDOWN_BADGE;
  const progress = getCueProgress({
    ...{ frame, cue, last: dock, easing: travel.easing },
    frames: dock - cue,
  });
  const left = startLeft + (dockLeft - startLeft) * progress;
  const { height: _height, ...band } = badge;
  return (
    <>
      <PredicateBadge {...{ input, accent, left, badge }} />
      <CueFadeIn frame={frame} cue={dock} last={dockEnd} step="reveal">
        <PushdownLabel
          {...{ ...band, ...PUSHDOWN_SOURCE.key }}
          text={input.labels.condition}
          step="md"
          fit={{
            slotId: "labels.condition",
            fieldPath: ["labels", "condition"],
          }}
        />
      </CueFadeIn>
    </>
  );
}

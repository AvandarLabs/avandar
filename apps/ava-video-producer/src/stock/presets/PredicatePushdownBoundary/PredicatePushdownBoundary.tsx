import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PushdownBorder } from "./PushdownBorder";
import { PUSHDOWN_CUES } from "./pushdownCues.constants";
import { PushdownHeadings } from "./PushdownHeadings";
import { PushdownLabel } from "./PushdownLabel";
import { PushdownLedger } from "./PushdownLedger/PushdownLedger";
import { getPushdownOutcome } from "./pushdownOutcomeHelpers";
import { PUSHDOWN_SOURCE } from "./pushdownPlaces.constants";
import { PushdownPredicate } from "./PushdownPredicate/PushdownPredicate";
import { PushdownRows } from "./PushdownRows/PushdownRows";
import { usePushdownRowType } from "./PushdownRows/usePushdownRowType";
import { PushdownTray } from "./PushdownTray";
import { usePushdownLayout } from "./usePushdownLayout";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * A condition moves from the query to the source and is applied there, so that
 * only copies of the rows that fit cross the border.
 */
export function PredicatePushdownBoundary({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { openEnd, scene, sceneEnd } = PUSHDOWN_CUES;
  const opacity = getSteadyProgress({
    frame,
    from: 0,
    to: Math.min(reveal.duration, openEnd),
    easing: reveal.easing,
  });
  const layout = usePushdownLayout(input);
  const type = usePushdownRowType({ input, layout });
  const outcome = getPushdownOutcome({ input, frame });
  const { fontSize } = type;
  return (
    <g opacity={opacity}>
      <PushdownHeadings input={input} />
      <CueFadeIn frame={frame} cue={scene} last={sceneEnd} step="reveal">
        <PushdownBorder bottom={layout.bottom} />
        <PushdownTray
          {...{ frame, layout }}
          numMatches={outcome.matches.length}
          numRows={input.rows.length}
        />
        <PushdownRows {...{ input, frame, accent, layout, outcome, type }} />
        <PushdownLabel
          {...{ ...layout.head, ...PUSHDOWN_SOURCE.value }}
          text={input.metric.label}
          step="xs"
          fit={{ slotId: "metric.label", fieldPath: ["metric", "label"] }}
        />
        <PushdownLedger {...{ input, frame, layout, outcome, fontSize }} />
        <PushdownPredicate {...{ input, frame, accent, layout }} />
      </CueFadeIn>
    </g>
  );
}

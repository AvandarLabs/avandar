import { Motion } from "../../../../motion";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ICON_Y, LABEL_Y, WIDEST_RING } from "./PipelineStage.constants";
import type { StageState } from "../getPipelineStateFromFrame";
import type { ReactNode } from "react";

type Props = {
  x: number;
  frame: number;
  accent: string;
  state: StageState;
  /** Type size of the label under the icon. */
  titleSize: number;
};

/** Bare card between the icon's rim and the ring. */
const RING_GAP = 3;
/** How much of the type size a capital letter rises over its baseline. */
const CAPITAL_HEIGHT = 0.75;
/** Frames the ring has at most to open or to clear, before the next contact. */
const LONGEST_RESPONSE = 5;

/** The ring's width, its radius on the icon's rim, and once it is open. */
function useRingSize(titleSize: number): {
  width: number;
  closed: number;
  open: number;
} {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DataPipeline",
    props: {},
  });
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const width = Math.min(WIDEST_RING, shapes.stroke(stroke.default));
  const rim = style.iconRadius + shapes.stroke(style.iconStrokeWidth) / 2;
  // Large type leaves less room over the label, so the ring moves inward.
  const room = LABEL_Y - ICON_Y - titleSize * CAPITAL_HEIGHT;
  const open = Math.max(
    style.iconRadius,
    Math.min(rim + RING_GAP + width / 2, room - RING_GAP - width / 2),
  );
  return { width, closed: style.iconRadius, open };
}

/**
 * The ring around the icon of the stage that is working. It stands from the
 * frame the stage starts on, and clears in place once the stage has committed.
 */
export function StageActiveRing({
  x,
  frame,
  accent,
  state,
  titleSize,
}: Readonly<Props>): ReactNode {
  const { width, closed, open } = useRingSize(titleSize);
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const length = Math.min(LONGEST_RESPONSE, motion.chip);
  const cleared = getSteadyProgress({
    frame,
    from: state.commitsAt,
    to: state.commitsAt + length,
    easing: motion.exit.easing,
  });
  if (state.phase === "pending" || cleared === 1) {
    return null;
  }
  const opened = getSteadyProgress({
    frame,
    from: state.activeFrom,
    to: state.activeFrom + length,
    easing: motion.entrance.easing,
  });
  return (
    <g opacity={1 - cleared} data-pipeline-active-ring={state.phase}>
      <SteadyShape
        shape={{
          kind: "circle",
          cx: x,
          cy: ICON_Y,
          r: Motion.mix({ t: opened, from: closed, to: open }),
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={width}
      />
    </g>
  );
}

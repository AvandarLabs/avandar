import { Motion } from "../../../motion";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FOCUS_CUE, getRowCue, ROWS_CUE } from "./capabilitySchedule";
import type { ReactNode } from "react";

type Props = { frame: number; numRows: number; accent: string };

/** Left and right end of the tick, well clear of the table. */
const TICK = { left: 24, right: 40 } as const;
/** Middle of the first row, and the height of every row. */
const FIRST_ROW_Y = 209;
const ROW_HEIGHT = 66;
/** The heaviest tick that still points at one row. */
const HEAVIEST_TICK = 6;
/** The most frames it takes from one row to the next, and to clear. */
const LONGEST_STEP = 8;
const LONGEST_CLEARANCE = 4;

/**
 * The tick beside the table. It lands on each row on the frame that row appears
 * and is gone before the focus frame, so it never crosses a word.
 */
export function CapabilityTick({
  frame,
  numRows,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  if (frame < ROWS_CUE || frame >= FOCUS_CUE) {
    return null;
  }
  const steps = Array.from({ length: numRows - 1 }, (_, index) => {
    const landsAt = getRowCue({ index: index + 1, numRows });
    return getSteadyProgress({
      frame,
      from: landsAt - Math.min(LONGEST_STEP, motion.panel),
      to: landsAt,
      easing: getLandingEasingFromCurve(motion.travel.easing),
    });
  });
  const cleared = getSteadyProgress({
    frame,
    from: FOCUS_CUE - Math.min(LONGEST_CLEARANCE, motion.press.duration),
    to: FOCUS_CUE,
    easing: motion.exit.easing,
  });
  const y =
    FIRST_ROW_Y +
    steps.reduce((height, step) => {
      return height + Motion.mix({ t: step, from: 0, to: ROW_HEIGHT });
    }, 0);
  return (
    <g opacity={1 - cleared} data-capability-tick="true">
      <SteadyShape
        shape={{ kind: "path", d: `M${TICK.left} ${y} H${TICK.right}` }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={Math.min(HEAVIEST_TICK, scales.stroke(stroke.default))}
      />
    </g>
  );
}

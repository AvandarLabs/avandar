import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REFRESH_CUES } from "../refreshCues.constants";
import {
  REFRESH_CASE,
  REFRESH_RAIL,
  REFRESH_ROW,
} from "../refreshLayout.constants";
import type { RefreshKind, RefreshStep } from "../getRefreshPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  step: RefreshStep;
  frame: number;
  numSteps: number;
};

/** The middle of the gap between the rail and the cases. */
const X = (REFRESH_RAIL.left + REFRESH_RAIL.width + REFRESH_CASE.left) / 2;
/** Level with the name that the mark is about. */
const Y = 34;
/** The heaviest line that keeps a mark in its gap and its shape clear. */
const HEAVIEST = 3;
/** The longest a mark takes to appear, and from one mark to the next. */
const APPEAR = { frames: 12, stagger: 9 };

/** An arrow into the case, an equals sign, or a circle struck through. */
const SHAPES: Record<RefreshKind, string> = {
  changed: "M-6 0 H6 M2 -5 L6 0 L2 5",
  same: "M-5 -3 H5 M-5 3 H5",
  missing:
    "M5 0 C5 2.8 2.8 5 0 5 C-2.8 5 -5 2.8 -5 0 C-5 -2.8 -2.8 -5 0 -5 C2.8 -5 5 -2.8 5 0 M-6 6 L6 -6",
};

/**
 * Says what the source will do to a case, beside the name and not on it: the
 * new name goes in, nothing changes, or the source has no such case.
 */
export function RefreshPlanMark({
  step: { index, kind },
  frame,
  numSteps,
}: Readonly<Props>): ReactNode {
  const { color, sketch, stroke, alpha } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { scaleStagger } = GraphicThemeHooks.useGraphicMotion();
  const { plan: cue, planEnd: end } = REFRESH_CUES;
  const stagger = scaleStagger(APPEAR.stagger);
  const needed = APPEAR.frames;
  const y = REFRESH_ROW.top + index * REFRESH_ROW.pitch + Y;
  return (
    <CueFadeIn
      data-planned={kind}
      transform={`translate(${X} ${y})`}
      frame={frame}
      cue={getStepCue({ cue, end, index, numSteps, needed, stagger })}
      last={end}
      step="reveal"
    >
      <SteadyShape
        shape={{ kind: "path", d: SHAPES[kind] }}
        profile={sketch.shape}
        stroke={color.accentAlt}
        strokeOpacity={kind === "same" ? alpha.guide : undefined}
        strokeWidth={Math.min(scales.stroke(stroke.default), HEAVIEST)}
      />
    </CueFadeIn>
  );
}

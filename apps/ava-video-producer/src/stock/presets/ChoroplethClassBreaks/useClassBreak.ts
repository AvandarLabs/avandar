import { useMemo } from "react";
import { interpolateFiniteRange } from "../../numeric/interpolateFiniteRange/interpolateFiniteRange";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBreakProgress, getCurveMiddle } from "./breakProgressHelpers";
import { CLASS_BREAK_CUES } from "./classBreakCues.constants";
import { getThresholdText } from "./getThresholdText";
import type { Input } from "./ChoroplethClassBreaks.schema";

/** Everything a frame says about the border. */
export type ClassBreak = {
  /** From 0 at the first scheme to 1 at the second one. */
  progress: number;
  threshold: number;
  /** The border as it is written. */
  text: string;
  /** The scheme that holds, or none while the border is on its way. */
  currentScheme: 0 | 1 | undefined;
};

/** Digits that are left after the rounding errors of a sum. */
const EXACT_DIGITS = 12;

/** The border between two ends, without the rounding errors of the sum. */
function _getThreshold({
  from,
  to,
  progress,
}: Readonly<Record<"from" | "to" | "progress", number>>): number {
  const exact = interpolateFiniteRange({ from, to, progress });
  if (progress === 0 || progress === 1) {
    return exact;
  }
  const rounded = Number(exact.toPrecision(EXACT_DIGITS));
  return Math.min(Math.max(from, to), Math.max(Math.min(from, to), rounded));
}

function _getCurrentScheme(frame: number): ClassBreak["currentScheme"] {
  const { leave, latch } = CLASS_BREAK_CUES;
  if (frame < leave) {
    return 0;
  }
  return frame < latch ? undefined : 1;
}

/**
 * The one reading of the border that the mark, its number, the classes and
 * the current scheme of a frame are drawn from.
 */
export function useClassBreak({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ClassBreak {
  const { easing } = GraphicThemeHooks.useGraphicMotion().travel;
  const middle = useMemo(() => {
    return getCurveMiddle(easing);
  }, [easing]);
  const progress = getBreakProgress({ frame, easing, middle });
  const threshold = _getThreshold({
    from: input.schemes[0].breaks[1],
    to: input.schemes[1].breaks[1],
    progress,
  });
  return {
    ...{ progress, threshold },
    text: getThresholdText({ threshold, input }),
    currentScheme: _getCurrentScheme(frame),
  };
}

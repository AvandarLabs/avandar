import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import { HEADLINE_BOX, PAIR_BOXES } from "./windowTilt";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { RaceColumn } from "../scenes.types";

/**
 * How the race counter sizes itself against the scene height.
 * `TiltedWindowLayout.fitCounter` reads it on every call, so a change here
 * moves the drawn counter and the stage text fit report's pair verdict
 * together.
 */
export const RACE_COUNTER_FIT = {
  /** Target counter size, as a fraction of the scene height. */
  heightFraction: 0.1,
  /** The smallest counter size, in pixels. */
  minFontSize: 24,
  /** The smallest counter size, as a fraction of the target size. */
  minSizeFraction: 0.5,
};

type HeadlineFitOptions = {
  lines: readonly string[];
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
};

type CounterFitOptions = {
  counter: Readonly<
    Pick<RaceColumn["counter"], "from" | "to" | "precision" | "unit">
  >;
  side: number;
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
};

function _fitHeadline({
  lines,
  width,
  height,
  text,
}: Readonly<HeadlineFitOptions>): FittedTextLines {
  return TextLayout.fitTextLines({
    lines: [...lines],
    width: width * HEADLINE_BOX.width,
    height: height * 0.3,
    requested: Math.round(height * 0.066),
    minimum: 32,
    role: text.stage.windowHeadline,
  });
}

function _fitCounter({
  counter,
  side,
  width,
  height,
  text,
}: Readonly<CounterFitOptions>): {
  fontSize: number;
  isCurated: boolean;
  fits: boolean;
} {
  const role = text.stage.windowHeadline;
  const targetSize = height * RACE_COUNTER_FIT.heightFraction;
  const isCurated = Boolean(
    TextLayout.measureTextRun({ text: "0", fontSize: targetSize, role }),
  );
  if (!isCurated) {
    return { fontSize: targetSize, isCurated: false, fits: true };
  }
  const minFontSize = Math.max(
    RACE_COUNTER_FIT.minFontSize,
    Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction),
  );
  const fitted = TextLayout.fitCounterRange({
    from: counter.from ?? 0,
    to: counter.to,
    precision: counter.precision ?? 1,
    unit: counter.unit,
    width: PAIR_BOXES[side].width * width,
    maxFontSize: targetSize,
    minFontSize,
    role,
  });
  return fitted
    ? { fontSize: fitted.fontSize, isCurated: true, fits: true }
    : { fontSize: minFontSize, isCurated: true, fits: false };
}

/**
 * Tilted window text fits. `WindowHeadlines` and `RaceCounter` draw with
 * them, and `evaluateBarOrWindowShot` runs them as the headline and pair
 * checks, so a headline or a counter cannot be drawn one way and checked
 * another.
 */
export const TiltedWindowLayout = {
  /** Fits one headline into the column beside the window. */
  fitHeadline: _fitHeadline,
  /**
   * Sizes a race counter over its whole range in its window, from its target
   * size down to its smallest, and says whether any size fits. `isCurated` is
   * false under Classic, where the counter is never fitted. `fits` is false
   * when no size from the target down to the smallest one holds the whole
   * range in the counter's window.
   */
  fitCounter: _fitCounter,
};

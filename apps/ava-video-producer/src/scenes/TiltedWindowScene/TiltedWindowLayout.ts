import { TextLayout, type FittedTextLines } from "../layout/TextLayout";
import { RaceStatsShared } from "./RaceStats/RaceStatsShared/RaceStatsShared";
import { WindowTextWidth } from "./WindowTextWidth";
import { HEADLINE_BOX, PAIR_BOXES } from "./windowTilt";
import type {
  ResolvedTypeStyle,
  ResolvedVideoSemantic,
} from "../../videoTheme/videoTheme.types";
import type { RaceColumn, TiltedWindowSceneProps } from "../scenes.types";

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

/** How a headline sizes itself against the scene height. */
const HEADLINE = {
  heightFraction: 0.066,
  /** The smallest size, in pixels. */
  minFontSize: 32,
  /** The height of its lines, as a share of the scene height. */
  boxFraction: 0.3,
  /** The same for lines that keep clear of a pushed-in window by wrapping. */
  tallBoxFraction: 0.42,
};

/** How a pair's labels are sized, against the canvas. */
const LABEL = {
  heightFraction: 0.05,
  badgeHeightFraction: 0.026,
  /** The badge's distance from the right edge, as a share of the width. */
  rightMargin: 0.04,
  /** Clear space beside a label, as a share of the width. */
  gap: 0.0125,
  minFontSize: 18,
};

type HeadlineFitOptions = {
  lines: readonly string[];
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
  /** How wide the lines may be beside a pushed-in window. */
  room?: number;
};

type HeadlineAttempt = Readonly<
  Pick<HeadlineFitOptions, "lines" | "height"> & {
    role: Readonly<ResolvedTypeStyle>;
    room: number;
    fontSize: number;
  }
>;

type LabelFitOptions = {
  label: string;
  /** The badge that shares the label's row, if there is one. */
  badge: string | undefined;
  side: number;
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

/** One headline at exactly one size, or undefined when it does not fit. */
function _tryHeadlineAtSize({
  lines,
  height,
  role,
  room,
  fontSize,
}: HeadlineAttempt): FittedTextLines | undefined {
  try {
    const fitted = TextLayout.fitTextLines({
      lines: [...lines],
      width: room,
      height,
      requested: fontSize,
      minimum: fontSize,
      role,
    });
    const isInside = fitted.lines.every((line) => {
      return WindowTextWidth.getPaintedWidth({ line, fontSize, role }) <= room;
    });
    return isInside ? fitted : undefined;
  } catch {
    return undefined;
  }
}

function _fitHeadline({
  lines,
  width,
  height,
  text,
  room = width * HEADLINE_BOX.width,
}: Readonly<HeadlineFitOptions>): FittedTextLines {
  const role = text.stage.windowHeadline;
  const requested = Math.round(height * HEADLINE.heightFraction);
  const fitted = TextLayout.fitTextLines({
    lines: [...lines],
    width: width * HEADLINE_BOX.width,
    height: height * HEADLINE.boxFraction,
    requested,
    minimum: HEADLINE.minFontSize,
    role,
  });
  // A headline the column holds at full size keeps it. One that has to give
  // way anyway clears a pushed-in window too, or else at least the column.
  if (fitted.fontSize === requested && !((role.letterSpacing ?? 0) > 0)) {
    return fitted;
  }
  const column = width * HEADLINE_BOX.width;
  const attempts = [Math.min(room, column), column].flatMap((widest) => {
    return Array.from(
      { length: fitted.fontSize - HEADLINE.minFontSize + 1 },
      (_, step) => {
        return { room: widest, fontSize: fitted.fontSize - step };
      },
    );
  });
  return (
    attempts.reduce<FittedTextLines | undefined>((found, attempt) => {
      return (
        found ??
        _tryHeadlineAtSize({
          ...attempt,
          lines,
          height: height * HEADLINE.tallBoxFraction,
          role,
        })
      );
    }, undefined) ?? fitted
  );
}

/** Whether a pair shows its counters and stats, which also fits them. */
function _hasPairMetrics({
  showPairMetrics = true,
}: Readonly<Pick<TiltedWindowSceneProps, "showPairMetrics">>): boolean {
  return showPairMetrics;
}

function _fitLabel({
  label,
  badge,
  side,
  width,
  height,
  text,
}: Readonly<LabelFitOptions>): number {
  const role = text.stage.windowHeadline;
  const gap = width * LABEL.gap;
  const badgeWidth = badge
    ? WindowTextWidth.getLabelWidth({
        line: badge,
        fontSize: height * LABEL.badgeHeightFraction,
        role,
      }) + gap
    : 0;
  const right =
    side === 0
      ? RaceStatsShared.getStatLeft({ side: 1, width }) - gap
      : width * (1 - LABEL.rightMargin) - badgeWidth;
  const fontSize = height * LABEL.heightFraction;
  const room = right - RaceStatsShared.getStatLeft({ side, width });
  const natural = WindowTextWidth.getLabelWidth({
    line: label,
    fontSize,
    role,
  });
  return natural <= room
    ? fontSize
    : Math.max(LABEL.minFontSize, Math.floor((fontSize * room) / natural));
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
 * Tilted window text fits. `WindowHeadlines`, `RaceCounter` and `RaceLabel`
 * draw with them, and `evaluateBarOrWindowShot` runs them as the headline and
 * pair checks, so a text cannot be drawn one way and checked another.
 */
export const TiltedWindowLayout = {
  /**
   * Fits one headline into the column beside the window. A headline that needs
   * less than its full size, or has letter spacing added, also keeps to `room`
   * when it can: what a pushed-in window leaves of the column.
   */
  fitHeadline: _fitHeadline,
  /**
   * Sizes a race counter over its whole range in its window, from its target
   * size down to its smallest, and says whether any size fits. `isCurated` is
   * false under Classic, where the counter is never fitted. `fits` is false
   * when no size from the target down to the smallest one holds the whole
   * range in the counter's window.
   */
  fitCounter: _fitCounter,
  /**
   * Whether a pair shows its counters and stats. The scene draws them by it
   * and the stage text fit report checks them by it.
   */
  hasPairMetrics: _hasPairMetrics,
  /**
   * The size of a pair's label: its full size, or smaller when it would run
   * into the other column, the badge or the edge of the frame.
   */
  fitLabel: _fitLabel,
};

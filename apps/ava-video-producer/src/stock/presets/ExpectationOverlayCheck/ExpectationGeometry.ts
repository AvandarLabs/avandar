import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { ExpectedSheetShared } from "./ExpectedSheet/ExpectedSheetShared";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./ExpectationOverlayCheck.schema";
/**
 * Authored coordinates for getExpectationTextSlots, getExpectationLiteralSlots,
 * ExpectationStation, StationSheets, HingedSheet, ExpectedSheet,
 * getExpectationSheetMinimumY and buildExpectationSheetLinks. Copy, outlines
 * and local poses share these positions.
 */
export const ExpectationGeometry = {
  stationY(index: number): number {
    return 130 + index * 145;
  },
  sheet: {
    x: 510,
    width: 390,
    height: 39,
    corner: ExpectedSheetShared.SHEET_CORNER,
  },
  observed: {
    x: 510,
    offsetY: 22,
    width: 390,
    height: 35,
    textX: 525,
    textY: 44,
  },
  labelX: 45,
  labelWidth: 220,
  valueLabelX: 300,
  valueLabelWidth: 190,
  linkX: 490,
  judgmentCue: 109,
};
/**
 * Exact state for ExpectationStation, getExpectationSheetMinimumY,
 * getExpectationTextSlots and getExpectationLiteralSlots. Comparisons retain
 * the supplied strings and treat missing observations separately.
 */
export function getExpectationState(
  item: Input["tests"][number],
): "unobserved" | "match" | "mismatch" {
  return item.observed === null
    ? "unobserved"
    : item.expected === item.observed
      ? "match"
      : "mismatch";
}
/** Authored sheet pose for ExpectedSheet after intrinsic text layout. */
export function getExpectationSheetPose({
  y,
  input,
  state,
  registration,
  separation,
}: Readonly<{
  y: number;
  input: Input;
  state: string;
  registration: number;
  separation: number;
}>): Readonly<{ top: number; scale: number }> {
  const top =
    (input.sheetMotion === "hinge"
      ? y + 20
      : y - 45 + (20 + 45) * registration) -
    (state === "match" ? 0 : 39) * separation;
  const scale =
    input.sheetMotion === "hinge"
      ? Math.cos(((1 - registration) * 80 * Math.PI) / 180)
      : 1;
  return { top, scale };
}
/**
 * Lowest sheet paint edge used by getExpectationTextSlots to reserve header
 * and connector clearance without sampling animation frames.
 */
export function getExpectationSheetMinimumY(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): number {
  const y = ExpectationGeometry.stationY(index);
  const state = getExpectationState(input.tests[index]);
  const progress = getChartMotionProgressBounds(theme, "travel");
  const scale = createVideoMotionScalesFromTokens(theme.semantic.motion).scale;
  const separation = state === "match" ? 0 : 39 * Math.max(0, progress.maximum);
  if (input.sheetMotion === "hinge") {
    return (
      y +
      20 -
      separation -
      (progress.minimum < 0 || progress.maximum > 1 ? 39 : 0)
    );
  }
  const registrationMinimum = y - 45 + 65 * progress.minimum;
  return 43 + scale(45) <= 89
    ? Math.min(registrationMinimum, y + 20 - separation)
    : registrationMinimum - separation;
}
/**
 * StateGlyph draws these centerline paths. getExpectationLiteralSlots uses
 * their centerline bounds when reserving the glyph stroke beside values.
 */
export function getExpectationGlyphGeometry(
  state: string,
  y: number,
): Readonly<{ path: string; left: number; top: number; bottom: number }> {
  return state === "mismatch"
    ? {
        path: `M909 ${y - 19} H920 V${y + 57} H909`,
        left: 909,
        top: y - 19,
        bottom: y + 57,
      }
    : state === "match"
      ? {
          path: `M905 ${y + 37} L911 ${y + 43} L925 ${y + 25}`,
          left: 905,
          top: y + 25,
          bottom: y + 43,
        }
      : {
          path: `M915 ${y + 30} V${y + 42} M915 ${y + 48} V${y + 50}`,
          left: 915,
          top: y + 30,
          bottom: y + 50,
        };
}

/**
 * Connector path for ExpectedSheetLinks. getExpectationTextSlots reserves
 * the same authored endpoint coordinates beside the station copy.
 */
export function buildExpectationSheetLinks(y: number, top: number): string {
  const x = ExpectationGeometry.linkX;
  const sheet = ExpectationGeometry.sheet;
  return `M${x} ${y - 20} H${x + 10} V${top + 6} H${sheet.x} M${x} ${y + 65} H${x + 10} V${y + 50} H${sheet.x}`;
}

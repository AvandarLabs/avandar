import {
  getReadinessFramePoses,
  getReadinessThemeMetrics,
} from "../ReadinessLatchTextGeometry";
import { getReadinessCaptionSlots } from "./getReadinessCaptionSlots";
import { getReadinessResultSlot } from "./getReadinessResultSlot";
import { getReadinessRibbonSlots } from "./getReadinessRibbonSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReadinessLatch.schema";

/**
 * Declares every painted text slot for `readiness-latch` across horizontal and
 * vertical orientations, returning `[]` when `showLabels` is `false`.
 *
 * Consumed by `readinessLatchContract` for Node preflight and checked SVG
 * rendering.
 */
export function getReadinessLatchTextSlots(
  options: Readonly<{ input: Input; theme: ResolvedVideoTheme }>,
): TextSlot[] {
  const { input, theme } = options;
  if (!input.showLabels) {
    return [];
  }
  const metrics = getReadinessThemeMetrics(theme);
  const poses = getReadinessFramePoses(input, theme);
  return [
    ...getReadinessRibbonSlots(input, theme, poses, metrics),
    getReadinessResultSlot(input, theme, poses, metrics),
    ...getReadinessCaptionSlots(input, theme, poses, metrics),
  ];
}

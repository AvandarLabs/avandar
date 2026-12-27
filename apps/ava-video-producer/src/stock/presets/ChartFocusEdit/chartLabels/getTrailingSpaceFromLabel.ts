import type { ChartLabelFit } from "./chartLabels.types";

/**
 * The space that is part of every line after its last letter. A browser adds
 * the theme's letter spacing there too, but measured lines end at the letter.
 * Read by `CategoryName` to end the letters themselves at the bar.
 */
export function getTrailingSpaceFromLabel({
  fitted: { profile, slot },
  scale,
}: Readonly<ChartLabelFit>): number {
  return profile === "classic"
    ? (slot.role.letterSpacing ?? 0) * slot.fontSize * scale
    : 0;
}

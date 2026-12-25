import type {
  ResolvedVideoComponents,
  ResolvedVideoSemantic,
} from "../../../videoTheme/videoTheme.types";
import type { StageCopy } from "./getStageCopyFromText";

/** Where a theme puts a beat's title and subtitle. */
export type HeadingPlace = Readonly<{
  inset: ResolvedVideoSemantic["layout"]["stage"]["headingInset"];
  /** Between the title and the subtitle. */
  gap: ResolvedVideoComponents["Subtitle"]["gap"];
}>;

/**
 * How far down the stage a title and its subtitle paint, letters that hang low
 * included. A settled statement stands below it.
 */
export function getHeadingBottom({
  place: { inset, gap },
  title,
  subtitle,
}: Readonly<{
  place: HeadingPlace;
  title: StageCopy;
  subtitle: StageCopy;
}>): number {
  const { rows, lineHeight, baseline, descent } = subtitle;
  const lastRow = (rows.length - 1) * lineHeight;
  const lowest = Math.max(descent, rows[rows.length - 1].below);
  const subtitleTop =
    (inset.top ?? 0) + title.rows.length * title.lineHeight + gap;
  return subtitleTop + lastRow + baseline + lowest;
}

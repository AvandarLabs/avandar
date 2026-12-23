import { getTitleAppearFrame } from "../ContinuityBeatView/getTitleAppearFrame";
import type { ContinuityBeat } from "./continuitySchema";
/** Whether a beat draws its title, or fills the stage with the product. */
export function hasBeatTitle({
  content,
}: Readonly<Pick<ContinuityBeat, "content">>): boolean {
  return content.kind !== "product" && content.kind !== "composite";
}
/** Check that a title is drawn, and read, before it clears. */
export function validateBeatTitle({
  beat,
  departsAt,
  issue,
}: Readonly<{
  beat: ContinuityBeat;
  /** Beat frame on which its outgoing overlap starts. */
  departsAt: number;
  issue: (message: string) => void;
}>): void {
  const { titleAppearAt, titleClearBefore } = beat;
  if (titleClearBefore !== undefined && !hasBeatTitle(beat)) {
    issue("Product and composite beats draw no title to clear");
  }
  if (titleAppearAt !== undefined && !hasBeatTitle(beat)) {
    issue("Product and composite beats draw no title to delay");
  }
  if (titleClearBefore !== undefined && titleClearBefore >= departsAt) {
    issue("A title needs a reading hold before it clears");
  }
  if (
    titleAppearAt !== undefined &&
    getTitleAppearFrame(beat) >= departsAt - (titleClearBefore ?? 0)
  ) {
    issue("A title that appears later still needs a reading hold");
  }
}

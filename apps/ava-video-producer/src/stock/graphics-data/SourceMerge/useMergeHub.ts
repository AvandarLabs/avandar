import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useMergeLines } from "./useMergeLines";

/** The hub's drawn sizes, all measured from its center. */
export type MergeHub = Readonly<{
  /** To the middle of the rim. */
  radius: number;
  /** To the hub's painted edge, rim included. */
  reach: number;
  /** To the middle of the ring the hub confirms with. */
  ringRadius: number;
}>;

/** From the hub's center to the end of its glyph's stem. */
const GLYPH_REACH = 23;
/** Bare hub between the glyph and the rim, at least. */
const GLYPH_GAP = 1;
/** Bare canvas between the rim and the confirmation ring. */
const RING_GAP = 6;
/** From the hub's center to just above its label, 3 units over the capitals. */
const LABEL_REACH = 57;

/**
 * How large the hub is drawn: as the theme says, as long as its rim goes
 * around the glyph and its confirmation ring stays above the label. That also
 * leaves the lines on both sides their run under any graphic margin
 * `useMergeLayout` grants.
 */
export function useMergeHub(): MergeHub {
  const { mergeRadius } = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const { rim, glyph, confirm } = useMergeLines();
  const tightest = GLYPH_REACH + glyph / 2 + GLYPH_GAP + rim / 2;
  const widest = LABEL_REACH - confirm - RING_GAP - rim / 2;
  const radius = Math.min(Math.max(mergeRadius, tightest), widest);
  const reach = radius + rim / 2;
  return { radius, reach, ringRadius: reach + RING_GAP + confirm / 2 };
}

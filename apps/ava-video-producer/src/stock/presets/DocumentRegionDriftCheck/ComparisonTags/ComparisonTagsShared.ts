/** Frames each comparison stroke takes to draw. */
const TAG_DRAW_FRAMES = 22;
/** A comparison stroke's normalized path length, which its dash spans. */
const TAG_LENGTH = 1;
/** Stroke geometry and timing shared by ComparisonTags and ComparisonStroke. */
export const ComparisonTagsShared = {
  x: 456,
  width: 36,
  headerY: 412,
  fingerprintY: 446,
  /** Frames each comparison stroke takes to draw. */
  TAG_DRAW_FRAMES,
  /** A comparison stroke's normalized path length, which its dash spans. */
  TAG_LENGTH,
} as const;

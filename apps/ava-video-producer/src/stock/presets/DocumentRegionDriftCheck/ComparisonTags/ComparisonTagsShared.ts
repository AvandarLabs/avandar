/** Frames each comparison stroke takes to draw. */
const TAG_DRAW_FRAMES = 22;
/** A comparison stroke's normalized path length, which its dash spans. */
const TAG_LENGTH = 1;
/** Stroke geometry and timing shared by ComparisonTags and ComparisonStroke. */
export const ComparisonTagsShared = {
  /** Left edge of the comparison strokes in canvas pixels. */
  x: 456,
  /** Horizontal length of each comparison stroke in canvas pixels. */
  width: 36,
  /** Vertical position of the header comparison stroke. */
  headerY: 412,
  /** Vertical position of the fingerprint comparison stroke. */
  fingerprintY: 446,
  /** Frames each comparison stroke takes to draw. */
  TAG_DRAW_FRAMES,
  /** A comparison stroke's normalized path length, which its dash spans. */
  TAG_LENGTH,
} as const;

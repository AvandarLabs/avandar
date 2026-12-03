/**
 * Shared authored text, bracket, draft, clip, and note geometry for
 * `getFeedbackTextSlots` and Feedback Refinement painters.
 */
export const FeedbackTextGeometry = {
  /** Fixed viewBox dimensions for FeedbackRefinement. */
  canvas: { width: 960, height: 600 },
  /** Default SVG stroke half-width used by unscaled shapes and boxes. */
  halfStroke: 0.5,
  /** Vertical centerline of the dashed horizontal travel guide. */
  guideY: 330,
  /** Author and reviewer bracket top bar and vertical leg bottom y. */
  bracket: {
    topY: 174,
    legBottomY: 188,
  },
  /** Travelling draft box and fully revealed inner clip rectangle. */
  draftBox: {
    minX: 100,
    maxX: 560,
    y: 220,
    width: 300,
    height: 100,
    clipX: 16,
    clipY: 230,
    clipWidth: 268,
    clipHeight: 84,
  },
  /** Feedback note box geometry across attached and settled trail poses. */
  noteBox: {
    minWidth: 320,
    trailWidth: 390,
    height: 78,
    corner: 6,
    trailStartX: 80,
    trailStrideX: 410,
    trailY: 500,
  },
  /** Top artifact heading placement. */
  artifact: { x: 80, y: 76, width: 800, fontSize: 24 as const, maxLines: 2 },
  /** Centered role label placement above one bracket. */
  roleLabel: (index: number) => {
    return {
      x: 250 + 460 * index,
      y: 140,
      width: 300,
      fontSize: 16 as const,
      maxLines: 2,
    };
  },
  /** Centered round label above the travelling draft in draft-local x. */
  roundLabel: {
    x: 150,
    y: 208,
    width: 300,
    fontSize: 14 as const,
    maxLines: 1,
  },
  /** Draft and revised text placement inside the travelling draft box. */
  draftText: {
    x: 16,
    y: 247,
    width: 268,
    fontSize: 18 as const,
    maxLines: 3,
  },
  /** Centered closing caption above the settled review trail. */
  finalLabel: {
    x: 480,
    y: 460,
    width: 780,
    fontSize: 20 as const,
    maxLines: 2,
  },
  /** Feedback text placement inside its travelling and settled note box. */
  noteText: {
    x: 16,
    y: 27,
    width: 288,
    fontSize: 16 as const,
    maxLines: 3,
  },
} as const;

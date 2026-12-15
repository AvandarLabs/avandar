/**
 * Top bracket centerline for `WorkSlabBrackets` and the parent title's
 * fit region in `WorkCutLinesAndParentLabel`.
 */
export const WORK_SLAB_BRACKET_TOP_Y = 206;

/**
 * The original work slab drawn by `OriginalWorkSlab`, which also holds the
 * parent title's width while the title sits on it.
 */
export const WORK_SLAB = {
  /** Left edge of the slab. */
  x: 90,
  /** Top edge of the slab. */
  y: 230,
  /** Width of the slab. */
  width: 500,
  /** Height of the slab. */
  height: 270,
  /** Half the slab's default one-unit stroke, which insets text. */
  halfStroke: 0.5,
  /** Space kept between the parent title's wrap width and each slab side. */
  titleSideInset: 10,
} as const;

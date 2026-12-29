/** Top bracket centerline, which the parent title stays above. */
export const WORK_SLAB_BRACKET_TOP_Y = 206;

/** The whole slab before it is cut, and what is set out from it. */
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

/** The space between two pieces once they stand apart. */
export const GUTTER = 8;

/** The frames on which the parts of the graphic change. */
export const KERNEL_CUES = {
  /** The circles around the points appear. */
  rims: 12,
  /** The circles stand. */
  rimsWhole: 34,
  /** The last frame without any part in the field. */
  parts: 34.75,
  /** Every point has added its whole part. */
  partsWhole: 61,
  /** One cell is marked, with its value. */
  reading: 62,
  /** The mark and the value stand. */
  readingWhole: 70,
  /** The radius sets out. */
  spread: 85,
  /** The radius lands. */
  spreadWhole: 128,
  /** The arrow and the moving values stand. */
  valuesWhole: 93,
} as const;

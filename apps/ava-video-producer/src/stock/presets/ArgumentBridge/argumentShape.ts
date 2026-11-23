/** The dash of a deck and arms that only suggest the conclusion. */
export const SUGGESTED_DASH = "8 7";

/**
 * Fixed conclusion decoration and co-moving rise used by bridge paint and fit.
 */
export const CONCLUSION_GEOMETRY = {
  path: "M400 266 H560 M480 266 V278",
  top: 266,
  bottom: 278,
  rise: 18,
} as const;

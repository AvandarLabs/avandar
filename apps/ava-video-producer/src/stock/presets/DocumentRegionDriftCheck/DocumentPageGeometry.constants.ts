/** Saved page box measured from the centerlines of its outline. */
export const SAVED_PAGE_BOUNDS = {
  x: 52,
  y: 180,
  width: 300,
  height: 200,
} as const;

/** Current page positions at the start and end of its entrance. */
export const CURRENT_PAGE_ORIGINS = {
  entering: { x: 608, y: 196 },
  settled: { x: 508, y: 180 },
} as const;

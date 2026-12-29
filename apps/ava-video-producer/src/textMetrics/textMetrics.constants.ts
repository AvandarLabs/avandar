/** Cache identity changes whenever pure geometry or segmentation changes. */
export const TEXT_METRICS_ALGORITHM_VERSION = "text-layout-v1";
/**
 * Record versions this layout engine can interpret without guessing geometry.
 */
export const FONT_METRIC_SCHEMA_VERSION = 1;
/** Glyph-table geometry contract understood by the pure runtime calculation. */
export const FONT_METRIC_ALGORITHM_VERSION = "glyph-advances-v1";
/** Structured failure reasons emitted by pure text-metric calculations. */
export const TEXT_ISSUE_REASONS = [
  "invalid-input",
  "unsupported-instance",
  "unsupported-feature",
  "unsupported-geometry",
  "unsupported-numeric-domain",
  "unsupported-sequence",
  "missing-glyph",
  "word-overflow",
  "line-overflow",
  "height-overflow",
  "line-overlap",
  "limit-exceeded",
] as const;

/** Finite work limits keep editor input and fitting bounded in every host. */
export const TEXT_METRICS_LIMITS = {
  /** Most UTF-16 code units one measured text may hold. */
  textLength: 32768,
  /** Most grapheme clusters one measured text may hold. */
  graphemes: 8192,
  /** Most lines a fit may request. */
  maxLines: 256,
  /** Most measurements the metrics cache keeps. */
  cacheEntries: 1024,
  /** Longest cache key, in characters, the metrics cache accepts. */
  cacheKeyLength: 262144,
};

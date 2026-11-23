/** Cache identity changes whenever pure geometry or segmentation changes. */
export const TEXT_METRICS_ALGORITHM_VERSION = "text-layout-v1";
/**
 * Record versions this layout engine can interpret without guessing geometry.
 */
export const FONT_METRIC_SCHEMA_VERSION = 1;
/** Glyph-table geometry contract understood by the pure runtime calculation. */
export const FONT_METRIC_ALGORITHM_VERSION = "glyph-advances-v1";
/** Finite work limits keep editor input and fitting bounded in every host. */
export const TEXT_METRICS_LIMITS = {
  textLength: 32768,
  graphemes: 8192,
  maxLines: 256,
  sizes: 256,
  styles: 256,
  cacheEntries: 128,
  cacheKeyLength: 262144,
};

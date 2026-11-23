import type { TextBounds } from "./textMetrics.types";

/**
 * Checks rectangle edges and dimensions before publishing known geometry.
 */
export function isFiniteTextBounds(bounds: Readonly<TextBounds>): boolean {
  return Object.values(bounds).every(Number.isFinite);
}

import type { TextSlot } from "./stockTextLayout.types";

type UnsupportedGeometry = NonNullable<TextSlot["unsupportedGeometry"]>;

const UNSUPPORTED_GEOMETRY_FIELDS: Readonly<
  Record<UnsupportedGeometry, string>
> = {
  "rough-pill": "sketch.box",
  "rough-shape": "sketch.shape",
  "rough-box": "sketch.box",
  "rough-edge": "components.Edge.sketch",
  "legacy-neighbor": "legacy-neighbor",
  "scale-arrive": "motion.entranceStyle",
  "text-effect": "text-effect",
};

/**
 * Gets the default diagnostic field path for an unsupported geometry kind
 * when a text slot does not declare a more specific field override.
 *
 * Use when reporting unsupported-geometry layout issues, for example from
 * single-line or wrapped stock text layout checks.
 */
export function getFieldFromUnsupportedGeometry(
  unsupportedGeometry: UnsupportedGeometry,
): string {
  return UNSUPPORTED_GEOMETRY_FIELDS[unsupportedGeometry];
}

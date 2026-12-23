/** A field row's corner before the corner style scales it. */
const FIELD_CORNER = 2;
/** Row geometry used by FieldOutline and DisclosureFieldText. */
export const DisclosureFieldShared = {
  /** A field row's corner before the corner style scales it. */
  FIELD_CORNER,
  /** A field row's box, relative to the row's origin, in canvas pixels. */
  RECT: { x: 10, y: 0, width: 340, height: 64 },
} as const;

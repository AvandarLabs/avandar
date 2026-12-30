import type { ProseSemanticRole } from "./ProseSemanticRoles";

/** A place in canvas units. */
export type Point = {
  /** From the left. */
  x: number;
  /** From the top. */
  y: number;
};

/** The side to side extent of a field. */
type Column = {
  /** Its left side. */
  x: number;
  /** From its left side to its right one. */
  width: number;
};

/** Where every field is. */
export type LedgerColumns = Record<ProseSemanticRole, Column>;

/**
 * The fields side by side in one row, so that every part drops from the
 * sentence into its own column and none has to pass a field below another.
 * Words too long for them move the borders between them.
 */
export const USUAL_COLUMNS: LedgerColumns = {
  subject: { x: 52, width: 128 },
  qualifier: { x: 197, width: 112 },
  value: { x: 315, width: 192 },
  unit: { x: 513, width: 112 },
  metric: { x: 642, width: 128 },
  period: { x: 780, width: 128 },
};
/** The fields from left to right. */
export const ROW_ORDER: readonly ProseSemanticRole[] = [
  "subject",
  "qualifier",
  "value",
  "unit",
  "metric",
  "period",
];
/** The parts that only together say how much it was. */
export const MEASURE_ROLES: readonly ProseSemanticRole[] = [
  "qualifier",
  "value",
  "unit",
];
/** The top of the row. */
export const ROW_Y = 372;
/** The least and the most height the fields take. */
export const ROW_HEIGHTS: Record<"least" | "most", number> = {
  least: 84,
  most: 118,
};
/** From the frame around the measurement to its three fields. */
export const GROUP_PADDING = 7;
/** From the side of a field to its words. */
export const FIELD_PADDING = 10;
/** The baseline of a field's name, from its top. */
export const NAME_BASELINE = 18;
/** The lowest a field's name may reach, from its top. */
export const NAME_BOTTOM = 24;

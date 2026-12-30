import type { Input } from "./CoordinateQualityTriage.schema";

type Row = Input["rows"][number];
type Field = "latitude" | "longitude";

/** The one place a row ends in: on the map, or in the tray of a reason. */
export type Outcome = "plotted" | "missing" | "nonNumeric" | "range";

/** The largest latitude and longitude either way, themselves included. */
const LIMITS = { latitude: 90, longitude: 180 } as const;
const FIELDS = ["latitude", "longitude"] as const;

/**
 * The reasons a value can be turned down for, the most basic one first. A row
 * goes by the first reason that any of its two values gives.
 */
const REASONS = [
  {
    outcome: "missing",
    isGivenBy: (row: Row, field: Field) => {
      return row[field] === null;
    },
  },
  {
    outcome: "nonNumeric",
    isGivenBy: (row: Row, field: Field) => {
      return typeof row[field] === "string";
    },
  },
  {
    outcome: "range",
    isGivenBy: (row: Row, field: Field) => {
      const value = row[field];
      return typeof value === "number" && Math.abs(value) > LIMITS[field];
    },
  },
] as const;

/**
 * Where a row ends, and the values that decide it: the ones that give the
 * reason, or both of a row that can be mapped. Nothing is converted, so a
 * number written as text is text.
 */
export function getOutcomeFromRow(row: Readonly<Row>): {
  outcome: Outcome;
  decidedBy: Field[];
} {
  const reasons = REASONS.map(({ outcome, isGivenBy }) => {
    const decidedBy = FIELDS.filter((field) => {
      return isGivenBy(row, field);
    });
    return { outcome, decidedBy };
  });
  return (
    reasons.find(({ decidedBy }) => {
      return decidedBy.length > 0;
    }) ?? { outcome: "plotted", decidedBy: [...FIELDS] }
  );
}

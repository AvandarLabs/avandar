import type { Input } from "./CoordinateQualityTriage.schema";

/** Static row destinations shared by drawing and preflight. */
export type CoordinateTriageGeometry = Readonly<{
  reason: "plotted" | "missing" | "nonNumeric" | "range";
  targetX: number;
  targetY: number;
  representativeIndex: number;
}>;
type Reason = CoordinateTriageGeometry["reason"];
/** Inputs for getReason. */
type GetReasonArguments = Input["rows"][number];

/** Inputs for getRepresentativeIndex. */
type GetRepresentativeIndexArguments = {
  input: Input;
  row: Input["rows"][number];
  index: number;
};

function _getReason(row: Readonly<GetReasonArguments>): Reason {
  if (row.latitude === null || row.longitude === null) {
    return "missing";
  }
  return typeof row.latitude !== "number" || typeof row.longitude !== "number"
    ? "nonNumeric"
    : row.latitude < -90 ||
        row.latitude > 90 ||
        row.longitude < -180 ||
        row.longitude > 180
      ? "range"
      : "plotted";
}
function _getRepresentativeIndex({
  input,
  row,
  index,
}: Readonly<GetRepresentativeIndexArguments>): number {
  return _getReason(row) === "plotted"
    ? input.rows.findIndex((candidate) => {
        return (
          candidate.latitude === row.latitude &&
          candidate.longitude === row.longitude
        );
      })
    : index;
}

/** Shares row classification and destinations with drawing and preflight. */
export function getCoordinateTriageGeometryFromInput({
  input,
  row,
  index,
}: Readonly<GetRepresentativeIndexArguments>): CoordinateTriageGeometry {
  const reason = _getReason(row);
  const rank = input.rows
    .slice(0, index)
    .map(_getReason)
    .filter((item) => {
      return item === reason;
    }).length;
  const tray = ["missing", "nonNumeric", "range"].indexOf(reason);
  const targetX =
    reason === "plotted" && typeof row.longitude === "number"
      ? 50 + ((row.longitude + 180) / 360) * 340
      : 55 + tray * 135 + (rank % 4) * 26;
  const targetY =
    reason === "plotted" && typeof row.latitude === "number"
      ? 180 + ((90 - row.latitude) / 180) * 210
      : 440 + Math.floor(rank / 4) * 22;
  return {
    reason,
    targetX,
    targetY,
    representativeIndex: _getRepresentativeIndex({ input, row, index }),
  };
}

/** Supplies the fixed source-key origin to motion and text clearance. */
export function getCoordinateTriageSourcePositionFromIndex(
  index: number,
): Readonly<{ x: number; y: number }> {
  return { x: 450, y: 132 + index * 69 };
}

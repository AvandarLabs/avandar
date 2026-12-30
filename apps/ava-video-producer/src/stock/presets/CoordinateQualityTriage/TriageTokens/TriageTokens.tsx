import { PlottedPoint } from "./PlottedPoint";
import { TravelingKey } from "./TravelingKey";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { rows: readonly TriagedRow[]; frame: number; accent: string };

/** The points of the map with their lines, and every key over them. */
export function TriageTokens({
  rows,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {rows.map((row) => {
        return row.hasLanded ? (
          <PlottedPoint key={row.id} {...{ row, frame, accent }} />
        ) : undefined;
      })}
      {rows.map((row) => {
        return row.hasLeft ? (
          <TravelingKey key={row.id} {...{ row, accent }} />
        ) : undefined;
      })}
    </g>
  );
}

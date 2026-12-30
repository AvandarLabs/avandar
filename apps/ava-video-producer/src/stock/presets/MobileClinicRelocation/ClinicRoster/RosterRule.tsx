import { ClinicShape } from "../ClinicShape";
import { useClinicLine } from "../useClinicLine";
import { ROSTER_EDGES } from "./rosterPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  y: number;
  line: "headerRule" | "divider";
  color: string;
  /** How much of the line is there, from its left end on. */
  drawn?: number;
};

/** A line across the roster. */
export function RosterRule({
  y,
  line,
  color,
  drawn = 1,
}: Readonly<Props>): ReactNode {
  const { left, right } = ROSTER_EDGES;
  return (
    <g transform={`translate(${left} ${y}) scale(${drawn} 1)`}>
      <ClinicShape
        shape={{ kind: "line", x1: 0, y1: 0, x2: right - left, y2: 0 }}
        stroke={color}
        strokeWidth={useClinicLine(line)}
      />
    </g>
  );
}

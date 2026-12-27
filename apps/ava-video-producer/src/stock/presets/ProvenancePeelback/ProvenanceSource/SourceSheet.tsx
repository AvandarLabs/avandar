import { AccentedBox } from "../AccentedBox";
import type { ReactNode } from "react";

type Props = {
  width: number;
  height: number;
  angle: number;
  radius: number;
  accent: string;
  accentOpacity: number;
};

/** The sheet itself, turned open by `angle` about its centre. */
export function SourceSheet({
  height,
  width,
  angle,
  radius,
  accent,
  accentOpacity,
}: Readonly<Props>): ReactNode {
  return (
    <g transform={`rotate(${angle} ${width / 2} ${height / 2})`}>
      <AccentedBox
        box={{ x: 0, y: 0, width, height, rx: radius }}
        accent={accent}
        accentOpacity={accentOpacity}
      />
    </g>
  );
}

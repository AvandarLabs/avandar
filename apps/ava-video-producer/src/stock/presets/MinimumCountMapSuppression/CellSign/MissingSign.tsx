import type { ReactNode } from "react";

type Props = {
  /** The middle of the sign. */
  x: number;
  y: number;
  color: string;
  /** How heavy the dash is. */
  strokeWidth: number;
};

const LENGTH = 26;

/** A dash: there is no data, which is not a count of nothing. */
export function MissingSign({
  x,
  y,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  return (
    <line
      x1={x - LENGTH / 2}
      x2={x + LENGTH / 2}
      y1={y}
      y2={y}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  );
}

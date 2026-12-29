import { QUARANTINE_LAYOUT } from "../InvalidTableQuarantine.constants";
import type { ReactNode } from "react";

/** Room beside a row for its own outline, drawn by hand or not. */
const ROW_OUTLINE = 2;

/** The part of the rows below the shutter's edge. */
export function UncoveredRowsClip({
  id,
  cover,
}: Readonly<{ id: string; cover: number }>): ReactNode {
  const { x, y, width, height } = QUARANTINE_LAYOUT.rows;
  return (
    <clipPath id={id}>
      <rect
        x={x - ROW_OUTLINE}
        y={y + height * cover}
        width={width + 2 * ROW_OUTLINE}
        height={height * (1 - cover)}
      />
    </clipPath>
  );
}

import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL, getColumnX } from "./cohortLayoutHelpers";
import type { ReactNode } from "react";

type Props = {
  /** The first and the last visit it takes in. */
  from: number;
  to: number;
  y: number;
  accent: string;
};

/** Outside the arches, and inside the row. */
const BRACKET = { reach: CELL.reach + 7, top: -16, bottom: 12, lip: 6 };
const MOST_STROKE = 2.5;

/** A pair of square brackets around cells of one row. */
export function CellBracket({
  from,
  to,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { reach, lip } = BRACKET;
  const [left, right] = [getColumnX(from) - reach, getColumnX(to) + reach];
  const [top, bottom] = [y + BRACKET.top, y + BRACKET.bottom];
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${left + lip} ${top} H${left} V${bottom} H${left + lip} M${right - lip} ${top} H${right} V${bottom} H${right - lip}`,
      }}
      profile={sketch.shape}
      fill="none"
      stroke={accent}
      strokeWidth={Math.min(scales.stroke(stroke.default), MOST_STROKE)}
    />
  );
}

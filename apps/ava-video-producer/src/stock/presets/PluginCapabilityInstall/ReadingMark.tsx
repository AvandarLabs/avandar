import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CATEGORY_COLUMN, ROWS } from "./installPlaces";
import type { ReactNode } from "react";

type Props = { id: string; y: number; accent: string };

/** From the edges of the cell to the line around its value. */
const INSET = 4;

/** The line around the one value that the tool is reading. */
export function ReadingMark({ id, y, accent }: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("emphasis");
  return (
    <g data-reading-record={id}>
      <SteadyRect
        x={CATEGORY_COLUMN.x + INSET}
        y={y + INSET}
        width={ROWS.x + ROWS.width - CATEGORY_COLUMN.x - 2 * INSET}
        height={ROWS.height - 2 * INSET}
        rx={scales.corner(corner.cell)}
        fill="none"
        stroke={accent}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}

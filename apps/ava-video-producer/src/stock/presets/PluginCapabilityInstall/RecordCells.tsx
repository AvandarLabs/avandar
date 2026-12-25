import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CATEGORY_COLUMN, ROWS } from "./installPlaces";
import type { ReactNode } from "react";

type Props = { id: string; y: number };

/** The card of a row, with the cell of its category set off on the right. */
export function RecordCells({ id, y }: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { x: left } = CATEGORY_COLUMN;
  return (
    <g>
      <SteadyRect
        {...{ x: ROWS.x, y, width: ROWS.width, height: ROWS.height }}
        rx={scales.corner(corner.label)}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <g data-category-cell={id}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${left} ${y} H${ROWS.x + ROWS.width} v${ROWS.height} H${left} Z`,
          }}
          profile={sketch.shape}
          stroke={color.line}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}

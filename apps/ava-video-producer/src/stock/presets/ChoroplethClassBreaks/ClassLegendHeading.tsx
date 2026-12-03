import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { useClassTextSlots } from "./ClassTextSlotsContext";
import { getClassLegendGeometryFromIndex } from "./getClassGeometry";
import type { ReactNode } from "react";

type Props = { index: number };
/** The full scheme name and common unit stay inside their own legend panel. */
export function ClassLegendHeading({ index }: Readonly<Props>): ReactNode {
  const { color, stroke, corner } = GraphicThemeHooks.useGraphicTokens();
  const panel = getClassLegendGeometryFromIndex(index);
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <StockRect
        x={panel.x}
        y={panel.y}
        width={panel.width}
        height={panel.height}
        rx={shapes.corner(corner.cell)}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.hairline)}
      />
      <GeospatialLabels
        slots={useClassTextSlots()}
        ids={[`schemes.${index}.label`, `schemes.${index}.unit`]}
      />
    </g>
  );
}

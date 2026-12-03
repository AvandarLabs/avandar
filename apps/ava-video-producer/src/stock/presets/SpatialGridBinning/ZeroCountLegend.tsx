import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useGridTextSlots } from "./GridTextSlotsContext";
import type { ReactNode } from "react";

type Props = { label: string };
/** The type scale step of the zero sample's value. */
const ZERO_VALUE_SIZE = "md";
/** The zero caption names a legend sample, including when no cell is empty. */
export function ZeroCountLegend({ label: _label }: Readonly<Props>): ReactNode {
  const slots = useGridTextSlots();
  const slot = getGeospatialRawTextSlot(slots, "legend.zero");
  const { color, stroke, text } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const body = text.graphic.body;
  const zeroValueSize = GraphicThemeHooks.useGraphicFontSize(ZERO_VALUE_SIZE);
  return (
    <g data-zero-legend="observed">
      <GeospatialLabels slots={slots} ids={["labels.zero"]} />
      <StockRect
        data-zero-sample="observed"
        x={450}
        y={118}
        width={32}
        height={34}
        fill="none"
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.hairline)}
      />
      <GeospatialRawText slot={slot}>
        <text
          data-zero-value={0}
          x={slot.x}
          y={slot.y}
          fontFamily={body.fontFamily}
          fontSize={zeroValueSize}
          fontWeight={body.fontWeight}
          textAnchor="middle"
          fill={body.color}
        >
          0
        </text>
      </GeospatialRawText>
    </g>
  );
}

import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useTriageTextSlots } from "./TriageTextSlotsContext";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { makeCoordinateTriageFromInputAndFrame } from "./makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  outcome: ReturnType<
    typeof makeCoordinateTriageFromInputAndFrame
  >["counts"][number];
  index: number;
  labels: Input["labels"];
};
/** A tray owns its reason caption, key space and reconciled count. */
export function TriageOutcome({ outcome, index }: Readonly<Props>): ReactNode {
  const slots = useTriageTextSlots();
  const slot = {
    ...getGeospatialRawTextSlot(slots, `outcomes.${outcome.reason}.count`),
    text: String(outcome.count),
  };
  const { color, stroke, corner, text } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {index ? (
        <StockRect
          data-tray-body={outcome.reason}
          x={40 + (index - 1) * 135}
          y={425}
          width={120}
          height={68}
          rx={shapes.corner(corner.cell)}
          fill="none"
          stroke={color.line}
          strokeWidth={shapes.stroke(stroke.hairline)}
        />
      ) : undefined}
      <GeospatialRawText slot={slot}>
        <text
          data-outcome-count={outcome.count}
          x={slot.x}
          y={slot.y}
          fontSize={text.graphic.body.fontSize}
          fontWeight={text.graphic.body.fontWeight}
          fill={text.graphic.body.color}
          textAnchor="end"
        >
          {outcome.count}
        </text>
      </GeospatialRawText>
      {index ? (
        <GeospatialLabels slots={slots} ids={[`labels.${outcome.reason}`]} />
      ) : undefined}
    </g>
  );
}

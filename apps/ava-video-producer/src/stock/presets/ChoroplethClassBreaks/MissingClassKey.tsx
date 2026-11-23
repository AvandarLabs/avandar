import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { getGeospatialTextSlot } from "../geospatial/geospatialTextSlots";
import { useClassTextSlots } from "./ClassTextSlotsContext";
import type { ReactNode } from "react";

type Props = { slotId: string };
/**
 * The missing key uses the same muted fill and dashed stroke as a null tile.
 */
export function MissingClassKey({ slotId }: Readonly<Props>): ReactNode {
  const slots = useClassTextSlots();
  const slot = getGeospatialTextSlot(slots, slotId);
  const { color, stroke } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <StockRect
        data-missing-class-key="true"
        x={slot.x - 24}
        y={slot.y - 11}
        width={14}
        height={14}
        fill={color.inactive}
        fillOpacity={atomic.opacity["15"]}
        stroke={color.inactive}
        strokeDasharray={atomic.dash.medium.join(" ")}
        strokeWidth={shapes.stroke(stroke.hairline)}
      />
      <GeospatialLabels slots={slots} ids={[slotId]} />
    </g>
  );
}

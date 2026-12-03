import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useKernelTextSlots } from "./KernelTextSlotsContext";
import type { ReactNode } from "react";

type Props = {
  count: number;
};

/** Displays the fixed observation count for KernelDensitySpread. */
export function KernelPointCount({ count }: Readonly<Props>): ReactNode {
  const slot = getGeospatialRawTextSlot(useKernelTextSlots(), "points.count");
  const body = GraphicThemeHooks.useGraphicTokens().text.graphic.body;
  return (
    <GeospatialRawText slot={slot}>
      <text
        x={slot.x}
        y={slot.y}
        fill={body.color}
        fontSize={body.fontSize}
        fontWeight={body.fontWeight}
      >
        {count}
      </text>
    </GeospatialRawText>
  );
}

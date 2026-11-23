import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { useKernelTextSlots } from "../KernelTextSlotsContext";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  text: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["text"];
  data: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"];
};

/** Renders the value label text with authored geometry. */
export function KernelLegendMinimum({ data }: Readonly<Props>): ReactNode {
  const slot = getGeospatialRawTextSlot(useKernelTextSlots(), "legend.minimum");
  return (
    <GeospatialRawText slot={slot}>
      <text
        x={slot.x}
        y={slot.y}
        fill={data.color}
        fontSize={data.fontSize}
        fontWeight={data.fontWeight}
      >
        0
      </text>
    </GeospatialRawText>
  );
}

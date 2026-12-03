import { GeospatialRawText } from "../../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../../geospatial/geospatialTextSlots";
import { useKernelTextSlots } from "../KernelTextSlotsContext";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { KernelDensitySpread } from "../KernelDensitySpread";
import type { ReactNode } from "react";

type Props = {
  text: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["text"];
  data: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"];
  input: Parameters<typeof KernelDensitySpread>[0]["input"];
};

/** Renders the value label with authored geometry. */
export function KernelLegendMaximum({
  data,
  input,
}: Readonly<Props>): ReactNode {
  const slot = getGeospatialRawTextSlot(useKernelTextSlots(), "legend.maximum");
  return (
    <GeospatialRawText slot={slot}>
      <text
        x={slot.x}
        y={slot.y}
        fill={data.color}
        textAnchor="end"
        fontSize={data.fontSize}
        fontWeight={data.fontWeight}
      >
        {input.legendMaximum}
      </text>
    </GeospatialRawText>
  );
}

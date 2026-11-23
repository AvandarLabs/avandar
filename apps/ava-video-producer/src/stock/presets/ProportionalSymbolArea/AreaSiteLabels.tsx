import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useAreaTextSlots } from "./AreaTextSlotsContext";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = {
  site: Input["sites"][number];
  index: number;
  input: Input;
  accent: string;
};
/** A fixed site key binds its circle to the complete source label and value. */
export function AreaSiteLabels({ index, accent }: Readonly<Props>): ReactNode {
  const slots = useAreaTextSlots();
  const number = getGeospatialRawTextSlot(slots, `sites.${index}.number`);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return (
    <g>
      <GeospatialLabels
        slots={slots}
        ids={[`sites.${index}.label`, `sites.${index}.value`]}
      />
      <GeospatialRawText slot={number}>
        <text
          x={number.x}
          y={number.y}
          textAnchor="middle"
          fill={accent}
          fontSize={data.fontSize}
          fontWeight={data.fontWeight}
        >
          {index + 1}
        </text>
      </GeospatialRawText>
    </g>
  );
}

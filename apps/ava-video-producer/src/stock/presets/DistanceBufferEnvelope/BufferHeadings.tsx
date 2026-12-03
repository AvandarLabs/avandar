import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { useBufferTextSlots } from "./BufferTextSlotsContext";
import { getBufferIncludedLocations } from "./getBufferIncludedLocations";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/**
 * Captions distinguish complete sources, qualifying results and distance units.
 */
export function BufferHeadings({ input, accent }: Readonly<Props>): ReactNode {
  const slots = useBufferTextSlots();
  const ratio = getGeospatialRawTextSlot(slots, "locations.ratio");
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const numIncluded = getBufferIncludedLocations(input).length;
  return (
    <g>
      <GeospatialLabels
        slots={slots}
        ids={[
          "copy.context",
          "labels.qualifier",
          "origin.label",
          "copy.source",
          "copy.result",
          "radiusUnits",
          "labels.unit",
          "labels.inside",
          "labels.outside",
        ]}
      />
      <circle cx={40} cy={576} r={5} fill={color.highlight} />
      <GeospatialRawText slot={ratio} fill={accent}>
        <text
          data-buffer-count={`${numIncluded}/${input.locations.length}`}
          x={ratio.x}
          y={ratio.y}
          textAnchor="end"
          fontSize={text.graphic.data.fontSize}
          fontWeight={text.graphic.data.fontWeight}
          fill={accent}
        >
          {numIncluded}/{input.locations.length}
        </text>
      </GeospatialRawText>
    </g>
  );
}

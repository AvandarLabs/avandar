import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import {
  getGeospatialRawTextSlot,
  getGeospatialTextSlot,
} from "../geospatial/geospatialTextSlots";
import { useBufferTextSlots } from "./BufferTextSlotsContext";
import { getBufferDistance } from "./getBufferTextSlots";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  location: Input["locations"][number];
  index: number;
};
/** The complete supplied set keeps independent visible source-order keys. */
export function BufferSourceRow({
  input,
  location,
  index,
}: Readonly<Props>): ReactNode {
  const slots = useBufferTextSlots();
  const label = getGeospatialTextSlot(slots, `locations.${index}.label`);
  const number = getGeospatialRawTextSlot(slots, `locations.${index}.number`);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const distance = getBufferDistance(input, location);
  return (
    <g data-distance={distance}>
      <GeospatialRawText slot={number}>
        <text
          x={number.x}
          y={number.y}
          fontSize={data.fontSize}
          fontWeight={data.fontWeight}
          fill={data.color}
        >
          {index + 1}
        </text>
      </GeospatialRawText>
      <GeospatialLabels slots={slots} ids={[label.slotId]} />
      {input.showDistances ? (
        <GeospatialRawText
          slot={getGeospatialRawTextSlot(slots, `locations.${index}.distance`)}
        >
          <text
            data-distance-label={location.id}
            x={getGeospatialRawTextSlot(slots, `locations.${index}.distance`).x}
            y={label.y}
            fontSize={data.fontSize}
            fontWeight={data.fontWeight}
            textAnchor="end"
            fill={data.color}
          >
            {Number(distance.toPrecision(4))}
          </text>
        </GeospatialRawText>
      ) : undefined}
    </g>
  );
}

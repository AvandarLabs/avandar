import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

/** Renders the measured distance readout for one BufferSourceRow. */
export function BufferDistanceLabel({
  location,
  index,
  distance,
}: Readonly<{
  location: Input["locations"][number];
  index: number;
  distance: number;
}>): ReactNode {
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `locations.${index}.distance`,
        fieldPath: ["locations", index],
      }}
    >
      <text
        data-distance-label={location.id}
        x={670}
        y={282 + index * 48}
        fontSize={data.fontSize}
        fontWeight={data.fontWeight}
        textAnchor="end"
        fill={data.color}
      >
        {Number(distance.toPrecision(4))}
      </text>
    </MeasuredSvgText>
  );
}

import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BufferDistanceLabel } from "./BufferDistanceLabel";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  location: Input["locations"][number];
  index: number;
};
/** The complete supplied set keeps independent visible source-order keys. */
export function BufferSourceRow(props: Readonly<Props>): ReactNode {
  const { input, location, index } = props;
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const distance = Math.hypot(
    location.x - input.origin.x,
    location.y - input.origin.y,
  );
  return (
    <g data-distance={distance}>
      <MeasuredSvgText
        role="data"
        fit={{
          slotId: `locations.${index}.key`,
          fieldPath: ["locations", index],
        }}
      >
        <text
          x={440}
          y={282 + index * 48}
          fontSize={data.fontSize}
          fontWeight={data.fontWeight}
          fill={data.color}
        >
          {index + 1}
        </text>
      </MeasuredSvgText>
      <LabelSlots
        fits={[
          {
            slotId: `locations.${index}.source`,
            fieldPath: ["locations", index, "label"],
          },
        ]}
        labels={[[location.label, 466, 282 + index * 48, 140, 12, 3]]}
      />
      {input.showDistances ? (
        <BufferDistanceLabel {...{ location, index, distance }} />
      ) : undefined}
    </g>
  );
}

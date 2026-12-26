import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BufferDistanceLabel } from "./BufferDistanceLabel";
import { BufferNumeral } from "./BufferNumeral";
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
      <BufferNumeral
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
      </BufferNumeral>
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

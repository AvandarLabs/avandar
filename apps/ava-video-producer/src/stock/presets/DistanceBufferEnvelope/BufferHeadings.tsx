import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

const HEADING_FITS = [
  { slotId: "copy.context", fieldPath: ["copy", "context"] },
  { slotId: "labels.qualifier", fieldPath: ["labels", "qualifier"] },
  { slotId: "origin.label", fieldPath: ["origin", "label"] },
  { slotId: "copy.source", fieldPath: ["copy", "source"] },
  { slotId: "copy.result", fieldPath: ["copy", "result"] },
  { slotId: "radiusUnits", fieldPath: ["radiusUnits"] },
  { slotId: "labels.unit", fieldPath: ["labels", "unit"] },
  { slotId: "labels.inside", fieldPath: ["labels", "inside"] },
  { slotId: "labels.outside", fieldPath: ["labels", "outside"] },
];
const COUNT_FIT = { slotId: "buffer.count", fieldPath: ["locations"] };

type Props = { input: Input; accent: string };
/**
 * Captions distinguish complete sources, qualifying results and distance units.
 */
export function BufferHeadings({ input, accent }: Readonly<Props>): ReactNode {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const numIncluded = input.locations.filter((location) => {
    return (
      Math.hypot(location.x - input.origin.x, location.y - input.origin.y) <=
      input.radiusUnits
    );
  }).length;
  return (
    <g>
      <LabelSlots
        fits={HEADING_FITS}
        labels={[
          [input.copy.context, 40, 30, 880, 16, 2],
          [input.labels.qualifier, 40, 78, 880, 14, 2],
          [input.origin.label, 40, 128, 370, 12, 2],
          [input.copy.source, 448, 128, 230, 12, 4],
          [input.copy.result, 700, 128, 230, 12, 4],
          [`r = ${input.radiusUnits}`, 40, 170, 290, 12, 1],
          [input.labels.unit, 448, 200, 230, 12, 4],
          [input.labels.inside, 700, 200, 230, 12, 4],
          [input.labels.outside, 60, 580, 860, 12, 1],
        ]}
      />
      <circle cx={40} cy={576} r={5} fill={color.highlight} />
      <MeasuredSvgText role="data" fit={COUNT_FIT}>
        <text
          data-buffer-count={`${numIncluded}/${input.locations.length}`}
          x={400}
          y={170}
          textAnchor="end"
          fontSize={text.graphic.data.fontSize}
          fontWeight={text.graphic.data.fontWeight}
          fill={accent}
        >
          {numIncluded}/{input.locations.length}
        </text>
      </MeasuredSvgText>
    </g>
  );
}

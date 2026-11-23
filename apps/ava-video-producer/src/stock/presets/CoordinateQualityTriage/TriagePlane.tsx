import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { GeospatialRawText } from "../geospatial/GeospatialRawText";
import { getGeospatialRawTextSlot } from "../geospatial/geospatialTextSlots";
import { CoordinateGraticule } from "./CoordinateGraticule";
import { makeCoordinateTriageFromInputAndFrame } from "./makeCoordinateTriageFromInputAndFrame";
import { TriageOutcome } from "./TriageOutcome";
import { useTriageTextSlots } from "./TriageTextSlotsContext";
import type { Input } from "./CoordinateQualityTriage.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Numeric graticule, diagnostic trays and reconciled outcome counts. */
export function TriagePlane({ input, frame }: Readonly<Props>): ReactNode {
  const slots = useTriageTextSlots();
  const total = getGeospatialRawTextSlot(slots, "total");
  const body = GraphicThemeHooks.useGraphicTokens().text.graphic.body;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { counts } = makeCoordinateTriageFromInputAndFrame({
    input,
    frame,
    motion,
  });
  return (
    <g>
      <CoordinateGraticule />
      <GeospatialLabels
        slots={slots}
        ids={["labels.plotted", "labels.total"]}
      />
      <GeospatialRawText slot={total}>
        <text
          data-row-total={input.rows.length}
          x={total.x}
          y={total.y}
          fontSize={body.fontSize}
          fontWeight={body.fontWeight}
          fill={body.color}
        >
          <tspan>{input.rows.length}</tspan>
        </text>
      </GeospatialRawText>
      {counts.map((outcome, index) => {
        return (
          <TriageOutcome
            key={outcome.reason}
            outcome={outcome}
            index={index}
            labels={input.labels}
          />
        );
      })}
    </g>
  );
}

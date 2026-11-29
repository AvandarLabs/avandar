import { SketchedShape } from "../../../primitives/SketchedShape";
import { GeospatialLabels } from "../../geospatial/GeospatialLabels";
import { useAreaTextSlots } from "../AreaTextSlotsContext";
import type { useAreaLegendPresentation } from "./useAreaLegendPresentation";
import type { ReactNode } from "react";

const COMPARISON_AT = 111;
const COMPARISON_FRAMES = 28;
type Props = Pick<
  ReturnType<typeof useAreaLegendPresentation>,
  "frame" | "accent" | "sketch" | "motion" | "hairline" | "reference" | "radius"
>;
/** Render the area reference comparison. */
export function AreaReferenceComparison({
  motion,
  frame,
  reference,
  radius,
  sketch,
  accent,
  hairline,
}: Readonly<Props>): ReactNode {
  return (
    <g
      opacity={motion.ramp(
        frame,
        COMPARISON_AT,
        motion.scale(COMPARISON_FRAMES),
      )}
    >
      <SketchedShape
        data-reference-radius="true"
        shape={{
          kind: "path",
          d: `M${reference.x} ${reference.y} h${radius}`,
        }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={hairline}
      />
      <GeospatialLabels slots={useAreaTextSlots()} ids={["legend.ratio"]} />
    </g>
  );
}

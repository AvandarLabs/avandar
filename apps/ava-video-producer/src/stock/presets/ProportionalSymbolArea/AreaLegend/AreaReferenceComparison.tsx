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
export function AreaReferenceComparison(props: Readonly<Props>): ReactNode {
  return (
    <g
      opacity={props.motion.ramp(
        props.frame,
        COMPARISON_AT,
        props.motion.scale(COMPARISON_FRAMES),
      )}
    >
      <SketchedShape
        data-reference-radius="true"
        shape={{
          kind: "path",
          d: `M${props.reference.x} ${props.reference.y} h${props.radius}`,
        }}
        profile={props.sketch.shape}
        stroke={props.accent}
        strokeWidth={props.hairline}
      />
      <GeospatialLabels slots={useAreaTextSlots()} ids={["legend.ratio"]} />
    </g>
  );
}

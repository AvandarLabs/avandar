import { SketchedShape } from "../../../primitives/SketchedShape";
import { GeospatialLabels } from "../../geospatial/GeospatialLabels";
import { useAreaTextSlots } from "../AreaTextSlotsContext";
import { AreaReferenceComparison } from "./AreaReferenceComparison";
import { useAreaLegendPresentation } from "./useAreaLegendPresentation";
import type { Input } from "../ProportionalSymbolArea.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Reference area and optional radius ratios use the same square-root scale. */
export function AreaLegend(props: Readonly<Props>): ReactNode {
  const presentation = useAreaLegendPresentation(props);

  return (
    <g data-area-legend="true" data-area-per-unit={props.input.areaPerUnit}>
      <SketchedShape
        shape={{
          kind: "circle",
          cx: presentation.reference.x,
          cy: presentation.reference.y,
          r: presentation.radius,
        }}
        profile={presentation.sketch.shape}
        fill="none"
        stroke={props.accent}
        strokeWidth={presentation.hairline}
      />
      <GeospatialLabels slots={useAreaTextSlots()} ids={["legend.unit"]} />
      {props.input.showRadiusComparison ? (
        <AreaReferenceComparison {...presentation} />
      ) : undefined}
    </g>
  );
}

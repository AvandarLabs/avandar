import { propEq } from "@avandar/utils";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { useClusterTextSlots } from "./ClusterTextSlotsContext";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
const BAR_LENGTH_PER_MEMBER = 12;
/** Each supplied anchor owns its derived membership subtotal. */
export function ClusterCounts({ input, accent }: Readonly<Props>): ReactNode {
  const slots = useClusterTextSlots();
  const { stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {input.clusters.map((cluster, index) => {
        const numMembers = input.points.filter(
          propEq("clusterId", cluster.id),
        ).length;
        return (
          <g key={cluster.id} data-cluster={cluster.id} data-count={numMembers}>
            <GeospatialLabels
              slots={slots}
              ids={[`clusters.${index}.label`, `clusters.${index}.count`]}
            />
            <SketchedShape
              shape={{
                kind: "path",
                d: `M${48 + index * 162} 590 h${numMembers * BAR_LENGTH_PER_MEMBER}`,
              }}
              profile={sketch.shape}
              stroke={accent}
              strokeWidth={shapes.stroke(stroke.hairline)}
            />
          </g>
        );
      })}
    </g>
  );
}

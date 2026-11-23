import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { ClusterCounts } from "./ClusterCounts";
import { useClusterTextSlots } from "./ClusterTextSlotsContext";
import { PointRoster } from "./PointRoster";
import type { Input } from "./MapClusterUnfold.schema";
import type { ReactNode } from "react";

type Props = { input: Input; grouping: number; accent: string };
/**
 * A keyed roster distinguishes coincident identities and overlapping anchors.
 */
export function ClusterLedger({
  input,
  grouping,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useClusterTextSlots();
  return (
    <g>
      <PointRoster input={input} />
      <ClusterCounts {...{ input, accent }} />
      <g data-total={input.points.length}>
        <GeospatialLabels slots={slots} ids={["labels.total"]} />
      </g>
      <g data-grouping={grouping} />
    </g>
  );
}

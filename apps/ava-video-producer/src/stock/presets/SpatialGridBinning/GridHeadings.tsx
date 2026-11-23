import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { useGridTextSlots } from "./GridTextSlotsContext";
import type { ReactNode } from "react";

type Props = Record<string, never>;
/** Draws the context, source and total captions from checked grid slots. */
export function GridHeadings(_props: Readonly<Props>): ReactNode {
  return (
    <GeospatialLabels
      slots={useGridTextSlots()}
      ids={[
        "copy.context",
        "copy.before",
        "copy.after",
        "labels.unit",
        "labels.total",
      ]}
    />
  );
}

import { GeospatialLabels } from "../geospatial/GeospatialLabels";
import { useDetailTextSlots } from "./DetailTextSlotsContext";
import type { ReactNode } from "react";

type Props = Record<string, never>;
/** Draws the context and comparison captions from checked detail slots. */
export function DetailHeadings(_props: Readonly<Props>): ReactNode {
  return (
    <GeospatialLabels
      slots={useDetailTextSlots()}
      ids={["copy.context", "copy.before", "copy.after"]}
    />
  );
}

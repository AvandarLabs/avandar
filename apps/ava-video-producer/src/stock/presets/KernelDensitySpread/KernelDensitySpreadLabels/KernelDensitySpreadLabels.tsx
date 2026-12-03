import { GeospatialLabels } from "../../geospatial/GeospatialLabels";
import { useKernelTextSlots } from "../KernelTextSlotsContext";
import type { ReactNode } from "react";
/** Draws the fixed labels and current radius with the same pure certificate. */
export function KernelDensitySpreadLabels(): ReactNode {
  return (
    <GeospatialLabels
      slots={useKernelTextSlots()}
      ids={[
        "labels.radius",
        "radii",
        "labels.intensity",
        "labels.unit",
        "labels.points",
        "displayCopy.qualifier",
      ]}
    />
  );
}

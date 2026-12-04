import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { ReactNode } from "react";

/** Draws the caption under the figure, kept inside the bottom band. */
export function MetricFooter(): ReactNode {
  return (
    <Text
      role="secondary"
      x={480}
      y={550}
      anchor="middle"
      fit={{
        slotId: "displayCopy.aMeasuredArrivalFollowedByAReadingHold",
        fieldPath: ["displayCopy", "aMeasuredArrivalFollowedByAReadingHold"],
        bounds: { x: 64, y: 491, width: 832, height: 109 },
      }}
    >
      {getStockDisplayCopyFromDescriptor({
        descriptor:
          LEGACY_DISPLAY_COPY["metric-counter"]
            .aMeasuredArrivalFollowedByAReadingHold,
      })}
    </Text>
  );
}

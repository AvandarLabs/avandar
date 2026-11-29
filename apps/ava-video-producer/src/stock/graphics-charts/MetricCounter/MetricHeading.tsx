import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Pill } from "../../graphics-common/Pill";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { MetricHeadingData } from "./MetricCounter.types";
import type { ReactNode } from "react";

type Props = MetricHeadingData;

/** Renders the metric heading layer for MetricCounter. */
export function MetricHeading(options: Readonly<Props>): ReactNode {
  return (
    <>
      <Eyebrow
        slotContext={getChartSlot(
          options.textSlots,
          "displayCopy.metricCounter",
        )}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["metric-counter"].metricCounter,
        })}
      </Eyebrow>
      <Pill
        slotContext={getChartSlot(
          options.textSlots,
          "displayCopy.fictionalData",
        )}
        x={748}
        y={44}
        width={148}
        text={getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["metric-counter"].fictionalData,
        })}
        color={options.accent}
      />
    </>
  );
}

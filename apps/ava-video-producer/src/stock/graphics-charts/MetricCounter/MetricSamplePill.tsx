import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Pill } from "../../graphics-common/Pill";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { PILL_AT } from "./MetricCounter.constants";
import type { MetricFigureData } from "./MetricCounter.types";
import type { ReactNode } from "react";

type Props = { options: MetricFigureData };

/** Fades in the "sample total" pill beside the figure once it settles. */
export function MetricSamplePill({ options }: Readonly<Props>): ReactNode {
  return (
    <g
      opacity={options.motion.ramp(
        options.frame,
        PILL_AT,
        options.motion.sheet,
      )}
    >
      <Pill
        fit={{
          slotId: "displayCopy.sampleTotal",
          fieldPath: ["displayCopy", "sampleTotal"],
        }}
        x={170}
        y={326}
        width={173}
        text={getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["metric-counter"].sampleTotal,
        })}
        color={options.accent}
      />
    </g>
  );
}

import { BatteryText } from "../batteryCopy/BatteryText";
import { DISPLAY_COPY } from "../batteryCopy/displayCopy.constants";
import type { ReactNode } from "react";

type Props = { qualifier: keyof typeof DISPLAY_COPY; x: number; width: number };

/** Says whether a stored amount is from before or after the cycle. */
export function StoredQualifier({
  qualifier,
  x,
  width,
}: Readonly<Props>): ReactNode {
  return (
    <BatteryText
      box={{
        text: DISPLAY_COPY[qualifier].message,
        x,
        y: 437,
        width,
        fontSize: 14,
        maxLines: 1,
        bottom: 442,
      }}
      fit={{
        slotId: `displayCopy.${qualifier}`,
        fieldPath: ["displayCopy", qualifier],
      }}
    />
  );
}

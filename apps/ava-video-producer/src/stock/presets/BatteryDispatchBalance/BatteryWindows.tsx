import { BatteryWindowLabels } from "./BatteryWindowLabels/BatteryWindowLabels";
import type { ReactNode } from "react";

const WINDOW_SLOT_IDS = [
  "windows.chargeLabel",
  "windows.dispatchLabel",
  "windows.sourceLabel",
  "windows.loadLabel",
  "copy.capacity",
  "battery.capacityKwh",
  "copy.unit",
  "copy.disclaimer",
] as const;

/** Window labels retain chronological ownership in both physical layouts. */
export function BatteryWindows(): ReactNode {
  return (
    <g>
      <BatteryWindowLabels slotIds={WINDOW_SLOT_IDS} />
    </g>
  );
}

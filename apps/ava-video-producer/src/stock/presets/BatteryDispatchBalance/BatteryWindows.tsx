import { BatteryWindowLabels } from "./BatteryWindowLabels/BatteryWindowLabels";
import type { Input } from "./BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
type WindowLabel = Parameters<typeof BatteryWindowLabels>[0]["labels"][number];

function _createLabel(
  slotId: string,
  text: string,
  x: number,
  y: number,
  width: number,
): WindowLabel {
  return { text, x, y, width, fit: { slotId, fieldPath: slotId.split(".") } };
}

function _getLabels({
  windows,
  copy,
  battery,
  orientation,
}: Readonly<Input>): WindowLabel[] {
  const vertical = orientation === "vertical";
  const capacityX = vertical ? 500 : 310;
  const capacityWidth = vertical ? 420 : 340;
  return [
    _createLabel("windows.chargeLabel", windows.chargeLabel, 32, 32, 420),
    _createLabel("windows.dispatchLabel", windows.dispatchLabel, 508, 32, 420),
    _createLabel(
      "windows.sourceLabel",
      windows.sourceLabel,
      32,
      vertical ? 172 : 193,
      vertical ? 260 : 250,
    ),
    _createLabel(
      "windows.loadLabel",
      windows.loadLabel,
      vertical ? 500 : 678,
      vertical ? 328 : 193,
      vertical ? 420 : 250,
    ),
    _createLabel(
      "copy.capacity",
      copy.capacity,
      capacityX,
      vertical ? 185 : 153,
      capacityWidth,
    ),
    _createLabel(
      "battery.capacityKwh",
      String(battery.capacityKwh),
      capacityX,
      vertical ? 230 : 192,
      capacityWidth,
    ),
    _createLabel("copy.unit", copy.unit, 32, 424, 240),
    _createLabel("copy.disclaimer", copy.disclaimer, 32, 588, 896),
  ];
}

/** Window labels retain their positions in both physical layouts. */
export function BatteryWindows({ input }: Readonly<Props>): ReactNode {
  return (
    <g>
      <BatteryWindowLabels labels={_getLabels(input)} />
    </g>
  );
}

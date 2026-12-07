import { BatteryWindowLabels } from "./BatteryWindowLabels/BatteryWindowLabels";
import type { Input } from "./BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
type WindowLabel = Parameters<typeof BatteryWindowLabels>[0]["labels"][number];

type WindowLabelOptions = Omit<WindowLabel, "fit"> & { slotId: string };

function _createLabel({
  slotId,
  ...placement
}: Readonly<WindowLabelOptions>): WindowLabel {
  return { ...placement, fit: { slotId, fieldPath: slotId.split(".") } };
}

function _getCapacityLabels({
  copy,
  battery,
  orientation,
}: Readonly<Input>): WindowLabel[] {
  const vertical = orientation === "vertical";
  const x = vertical ? 500 : 310;
  const width = vertical ? 420 : 340;
  return [
    _createLabel({
      slotId: "copy.capacity",
      text: copy.capacity,
      x,
      y: vertical ? 185 : 153,
      width,
    }),
    _createLabel({
      slotId: "battery.capacityKwh",
      text: String(battery.capacityKwh),
      x,
      y: vertical ? 230 : 192,
      width,
    }),
  ];
}

function _getFooterLabels(copy: Readonly<Input["copy"]>): WindowLabel[] {
  return [
    _createLabel({
      slotId: "copy.unit",
      text: copy.unit,
      x: 32,
      y: 424,
      width: 240,
    }),
    _createLabel({
      slotId: "copy.disclaimer",
      text: copy.disclaimer,
      x: 32,
      y: 588,
      width: 896,
    }),
  ];
}

function _getLabels(input: Readonly<Input>): WindowLabel[] {
  const { windows, copy, orientation } = input;
  const vertical = orientation === "vertical";
  return [
    _createLabel({
      slotId: "windows.chargeLabel",
      text: windows.chargeLabel,
      x: 32,
      y: 32,
      width: 420,
    }),
    _createLabel({
      slotId: "windows.dispatchLabel",
      text: windows.dispatchLabel,
      x: 508,
      y: 32,
      width: 420,
    }),
    _createLabel({
      slotId: "windows.sourceLabel",
      text: windows.sourceLabel,
      x: 32,
      y: vertical ? 172 : 193,
      width: vertical ? 260 : 250,
    }),
    _createLabel({
      slotId: "windows.loadLabel",
      text: windows.loadLabel,
      x: vertical ? 500 : 678,
      y: vertical ? 328 : 193,
      width: vertical ? 420 : 250,
    }),
    ..._getCapacityLabels(input),
    ..._getFooterLabels(copy),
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

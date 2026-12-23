import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import { getBatteryTextLayout } from "../batteryCopy/getBatteryTextLayout";
import type { BatteryLabelBox } from "../batteryScene/getBatterySceneFromOrientation";
import type { ReactNode } from "react";

type Props = { box: BatteryLabelBox; caption: string; capacityKwh: number };

/** From the last line of the caption to the amount. */
const AMOUNT_DROP = 20;

/** The most energy the battery can hold, under its caption. */
export function CapacityLabel({
  box,
  caption,
  capacityKwh,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const captionBox = { ...box, text: caption };
  const { lastBaseline } = getBatteryTextLayout({ box: captionBox, role });
  return (
    <>
      <BatteryText
        box={captionBox}
        fit={{ slotId: "copy.capacity", fieldPath: ["copy", "capacity"] }}
      />
      <BatteryText
        box={{
          ...box,
          text: String(capacityKwh),
          y: lastBaseline + AMOUNT_DROP,
        }}
        fit={{
          slotId: "battery.capacityKwh",
          fieldPath: ["battery", "capacityKwh"],
        }}
      />
    </>
  );
}

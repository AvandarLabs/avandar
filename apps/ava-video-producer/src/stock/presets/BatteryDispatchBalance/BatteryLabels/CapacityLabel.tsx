import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import {
  getBatteryTextLayout,
  type BatteryTextPlace,
} from "../batteryCopy/getBatteryTextLayout";
import { getFontSizeFromPlaces } from "../batteryCopy/getFontSizeFromPlaces";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { BatteryLabelPlace } from "../batteryScene/getBatterySceneFromOrientation";
import type { ReactNode } from "react";

type Props = {
  /** The room for the caption and the amount under it. */
  place: BatteryLabelPlace;
  caption: string;
  capacityKwh: number;
};

/** From the last line of the caption to an amount in small type. */
const AMOUNT_DROP = 20;
/** The same in large type, as a share of its size. */
const LINE_SHARE = 1.3;

/** The most energy the battery can hold, under its caption. */
export function CapacityLabel({
  place,
  caption,
  capacityKwh,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const getPlaces = (fontSize: FitTextSize) => {
    // The caption leaves the last line of the room to the amount.
    const drop = Math.max(AMOUNT_DROP, LINE_SHARE * fontSize);
    const captionPlace = {
      ...place,
      text: caption,
      bottom: place.bottom - drop,
    };
    const { lastBaseline } = getBatteryTextLayout({
      box: { ...captionPlace, fontSize },
      role,
    });
    const text = String(capacityKwh);
    return [
      captionPlace,
      { ...place, text, y: lastBaseline + drop },
    ] satisfies BatteryTextPlace[];
  };
  const fontSize = getFontSizeFromPlaces({ getPlaces, role });
  const [captionPlace, amountPlace] = getPlaces(fontSize);
  return (
    <>
      <BatteryText
        box={{ ...captionPlace, fontSize }}
        fit={{ slotId: "copy.capacity", fieldPath: ["copy", "capacity"] }}
      />
      <BatteryText
        box={{ ...amountPlace, fontSize }}
        fit={{
          slotId: "battery.capacityKwh",
          fieldPath: ["battery", "capacityKwh"],
        }}
      />
    </>
  );
}

import { BatteryText } from "../batteryCopy/BatteryText";
import { LABEL_SIZE } from "../batteryScene/batteryScene.constants";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"] };

const NOTE = { x: 32, fontSize: LABEL_SIZE, maxLines: 3 } as const;

/** The unit of every amount, and the note under the whole graphic. */
export function CanvasNotes({ copy }: Readonly<Props>): ReactNode {
  return (
    <>
      <BatteryText
        box={{ ...NOTE, text: copy.unit, y: 408, width: 240, bottom: 415 }}
        fit={{ slotId: "copy.unit", fieldPath: ["copy", "unit"] }}
      />
      <BatteryText
        box={{
          ...NOTE,
          text: copy.disclaimer,
          y: 588,
          width: 896,
          bottom: 600,
        }}
        fit={{ slotId: "copy.disclaimer", fieldPath: ["copy", "disclaimer"] }}
      />
    </>
  );
}

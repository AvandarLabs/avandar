import { BatteryText } from "../batteryCopy/BatteryText";
import { CanvasNotes } from "./CanvasNotes";
import { CapacityLabel } from "./CapacityLabel";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { BatteryScene } from "../batteryScene/getBatterySceneFromOrientation";
import type { ReactNode } from "react";

type Props = { input: Input; scene: BatteryScene };

/** Names where energy comes from and goes to, the capacity and the unit. */
export function BatteryLabels({ input, scene }: Readonly<Props>): ReactNode {
  const { battery, windows, copy } = input;
  return (
    <g>
      <BatteryText
        box={{ ...scene.source, text: windows.sourceLabel }}
        fit={{
          slotId: "windows.sourceLabel",
          fieldPath: ["windows", "sourceLabel"],
        }}
      />
      <BatteryText
        box={{ ...scene.load, text: windows.loadLabel }}
        fit={{
          slotId: "windows.loadLabel",
          fieldPath: ["windows", "loadLabel"],
        }}
      />
      <CapacityLabel
        box={scene.capacity}
        caption={copy.capacity}
        capacityKwh={battery.capacityKwh}
      />
      <CanvasNotes copy={copy} />
    </g>
  );
}

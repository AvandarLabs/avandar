import { BatteryTextGroup } from "../batteryCopy/BatteryTextGroup";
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
      <BatteryTextGroup
        texts={(["source", "load"] as const).map((end) => {
          return {
            place: { ...scene[end], text: windows[`${end}Label`] },
            fit: {
              slotId: `windows.${end}Label`,
              fieldPath: ["windows", `${end}Label`],
            },
          };
        })}
      />
      <CapacityLabel
        place={scene.capacity}
        caption={copy.capacity}
        capacityKwh={battery.capacityKwh}
      />
      <CanvasNotes copy={copy} />
    </g>
  );
}

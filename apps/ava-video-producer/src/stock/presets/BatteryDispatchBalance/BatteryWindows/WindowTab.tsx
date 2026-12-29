import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import {
  getBatteryTextLayout,
  type BatteryTextBox,
} from "../batteryCopy/getBatteryTextLayout";
import { TabFrame } from "./TabFrame";
import type { WindowState } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { ReactNode } from "react";

type Props = {
  name: "charge" | "dispatch";
  state: WindowState;
  /** The window's name, where it stands on its tab. */
  box: BatteryTextBox;
  /** The color of the energy that moves in this window. */
  color: string;
};

/** Room between the tab's edge and the highest, lowest and widest letters. */
const PADDING = { x: 12, top: 5, bottom: 6 } as const;
/** The least from the last baseline to the tab's lower edge. */
const LEAST_DROP = 11;

/** The name of one time window, on a tab that lights while it is active. */
export function WindowTab({
  name,
  state,
  box,
  color,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { lastBaseline, lowest } = getBatteryTextLayout({ box, role });
  const top = box.top - PADDING.top;
  const bottom = Math.max(lastBaseline + LEAST_DROP, lowest + PADDING.bottom);
  return (
    <g data-window={name} data-window-state={state}>
      <TabFrame
        box={{
          x: box.x - PADDING.x,
          y: top,
          width: box.width + 2 * PADDING.x,
          height: bottom - top,
        }}
        isActive={state === "active"}
        color={color}
      />
      <BatteryText
        box={box}
        fit={{
          slotId: `windows.${name}Label`,
          fieldPath: ["windows", `${name}Label`],
        }}
      />
    </g>
  );
}

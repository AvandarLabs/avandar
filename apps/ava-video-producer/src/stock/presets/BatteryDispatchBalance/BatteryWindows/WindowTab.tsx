import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import { getBatteryTextLayout } from "../batteryCopy/getBatteryTextLayout";
import { LABEL_SIZE } from "../batteryScene/batteryScene.constants";
import { TabFrame } from "./TabFrame";
import type { WindowState } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { ReactNode } from "react";

type Props = {
  name: "charge" | "dispatch";
  state: WindowState;
  label: string;
  /** Where the label starts. */
  x: number;
  /** The color of the energy that moves in this window. */
  color: string;
};

const LABEL_Y = 32;
const LABEL_WIDTH = 420;
/** Room between the tab's edge and its label. */
const PADDING = { x: 12, top: 18, bottom: 11 } as const;

/** The name of one time window, on a tab that lights while it is active. */
export function WindowTab({
  name,
  state,
  label,
  x,
  color,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const box = {
    text: label,
    x,
    y: LABEL_Y,
    width: LABEL_WIDTH,
    fontSize: LABEL_SIZE,
    maxLines: 3,
    bottom: 66,
  } as const;
  const { lastBaseline } = getBatteryTextLayout({ box, role });
  const top = LABEL_Y - PADDING.top;
  return (
    <g data-window={name} data-window-state={state}>
      <TabFrame
        box={{
          x: x - PADDING.x,
          y: top,
          width: LABEL_WIDTH + 2 * PADDING.x,
          height: lastBaseline + PADDING.bottom - top,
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

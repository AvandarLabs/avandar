import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { WindowTab } from "./WindowTab";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { BatteryLedger } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { ReactNode } from "react";

type Props = {
  labels: Input["windows"];
  windows: BatteryLedger["windows"];
  accent: string;
};

/** The two time windows of the cycle, at most one of them active. */
export function BatteryWindows({
  labels,
  windows,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <WindowTab
        name="charge"
        state={windows.charge}
        label={labels.chargeLabel}
        x={32}
        color={accent}
      />
      <WindowTab
        name="dispatch"
        state={windows.dispatch}
        label={labels.dispatchLabel}
        x={508}
        color={color.accentAlt}
      />
    </g>
  );
}

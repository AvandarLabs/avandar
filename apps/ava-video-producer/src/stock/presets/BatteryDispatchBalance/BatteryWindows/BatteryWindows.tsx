import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFontSizeFromPlaces } from "../batteryCopy/getFontSizeFromPlaces";
import { WindowTab } from "./WindowTab";
import type { BatteryTextPlace } from "../batteryCopy/getBatteryTextLayout";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { BatteryLedger } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { ReactNode } from "react";

type Props = {
  labels: Input["windows"];
  windows: BatteryLedger["windows"];
  accent: string;
};

const LINE = { y: 32, width: 420, maxLines: 3, top: 19, bottom: 66 } as const;

/** The two time windows of the cycle, at most one of them active. */
export function BatteryWindows({
  labels,
  windows,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const places = {
    charge: { ...LINE, x: 32, text: labels.chargeLabel },
    dispatch: { ...LINE, x: 508, text: labels.dispatchLabel },
  } satisfies Record<string, BatteryTextPlace>;
  const fontSize = getFontSizeFromPlaces({
    getPlaces: () => {
      return Object.values(places);
    },
    role: text.graphic.data,
  });
  return (
    <g>
      <WindowTab
        name="charge"
        state={windows.charge}
        box={{ ...places.charge, fontSize }}
        color={accent}
      />
      <WindowTab
        name="dispatch"
        state={windows.dispatch}
        box={{ ...places.dispatch, fontSize }}
        color={color.accentAlt}
      />
    </g>
  );
}

import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSceneWidths } from "../batteryScene/useSceneWidths";
import { EnergyRoute } from "./EnergyRoute";
import type {
  BatteryLeg,
  BatteryLegKey,
} from "../batteryLedger/getBatteryLedgerFromFrame";
import type { BatteryScene } from "../batteryScene/getBatterySceneFromOrientation";
import type { ReactNode } from "react";

type Props = {
  graphicId: string;
  legs: readonly BatteryLeg[];
  routes: BatteryScene["routes"];
  accent: string;
  showLossChannels: boolean;
};

const LOSS_KEYS: readonly BatteryLegKey[] = ["chargeLoss", "dischargeLoss"];

/** Every route that carries energy in this cycle. */
export function EnergyRoutes({
  graphicId,
  legs,
  routes,
  accent,
  showLossChannels,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const widths = useSceneWidths();
  return legs.map((leg) => {
    const { key } = leg;
    const isLoss = LOSS_KEYS.includes(key);
    if (isLoss && !showLossChannels) {
      return undefined;
    }
    const mainColor = key === "charge" ? accent : color.accentAlt;
    return (
      <EnergyRoute
        key={key}
        {...{ graphicId, leg }}
        points={routes[key]}
        color={isLoss ? color.highlight : mainColor}
        strokeWidth={isLoss ? widths.loss : widths.pipe}
      />
    );
  });
}

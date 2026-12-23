import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryEquation } from "./BatteryEquation/BatteryEquation";
import { BatteryLabels } from "./BatteryLabels/BatteryLabels";
import { getBatteryLedgerFromFrame } from "./batteryLedger/getBatteryLedgerFromFrame";
import { EnergyRoutes } from "./batteryRoute/EnergyRoutes";
import { useRouteWidths } from "./batteryRoute/useRouteWidths";
import { getBatterySceneFromOrientation } from "./batteryScene/getBatterySceneFromOrientation";
import { BatteryVessel } from "./BatteryVessel/BatteryVessel";
import { BatteryWindows } from "./BatteryWindows/BatteryWindows";
import { DispatchOperator } from "./DispatchOperator/DispatchOperator";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

/** Inputs for BatteryDispatchBalance. */
type Props = GraphicProps & { input: Input };

/**
 * A battery charges in one time window. Once it is charged an operator
 * presses a button, and only then does it supply a load in a later window.
 * The fill always shows the energy in it, and the equation at the end
 * accounts for all of it, losses included.
 */
export function BatteryDispatchBalance({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { pipe: pipeWidth } = useRouteWidths();
  const ledger = getBatteryLedgerFromFrame({ frame, input, motion });
  const { orientation, decision, showLossChannels, copy } = input;
  const scene = getBatterySceneFromOrientation({ orientation, pipeWidth });
  return (
    <g>
      <BatteryWindows
        labels={input.windows}
        windows={ledger.windows}
        accent={accent}
      />
      <DispatchOperator
        reach={ledger.reach}
        isPressed={ledger.isPressed}
        {...{ decision, accent }}
      />
      <EnergyRoutes
        graphicId={id}
        legs={ledger.legs}
        routes={scene.routes}
        {...{ showLossChannels, accent }}
      />
      <BatteryVessel
        position={scene.vessel}
        fillHeight={ledger.fillHeight}
        accent={accent}
      />
      <BatteryLabels {...{ input, scene }} />
      <BatteryEquation
        terms={ledger.terms}
        isSettled={ledger.isSettled}
        copy={copy}
      />
    </g>
  );
}

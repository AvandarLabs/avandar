import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAYMENT_LAYOUT } from "../BenefitShortfallCorrection.constants";
import { usePaymentLine } from "../usePaymentLine";
import type { ReactNode } from "react";

type Props = { numWells: number; y: number };

/** The tray around exactly the wells the statement promised. */
export function PaymentTray({ numWells, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = usePaymentLine("tray");
  const { wellX, wellStep, trayReach } = PAYMENT_LAYOUT;
  return (
    <SteadyRect
      data-receiving-tray=""
      x={wellX - trayReach}
      y={y - trayReach}
      width={(numWells - 1) * wellStep + 2 * trayReach}
      height={2 * trayReach}
      rx={scales.corner(tokens.corner.cell)}
      fill="none"
      stroke={tokens.color.line}
      strokeWidth={line}
    />
  );
}

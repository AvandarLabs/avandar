import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAYMENT_LAYOUT } from "../BenefitShortfallCorrection.constants";
import { usePaymentLine } from "../usePaymentLine";
import type { PaymentUnitState } from "../getPaymentScene";
import type { ReactNode } from "react";

type Props = { units: readonly PaymentUnitState[]; y: number };

/** The brace stands this far over the tray, on feet this long. */
const RISE = 13;
const FOOT = 6;

/** A brace over the wells that still miss a unit. */
export function GapBrace({ units, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = usePaymentLine("brace");
  const missing = units.filter(({ isMissing }) => {
    return isMissing;
  });
  if (missing.length === 0) {
    return undefined;
  }
  const { wellRadius, trayReach } = PAYMENT_LAYOUT;
  const top = y - trayReach - RISE;
  const left = missing[0].x - wellRadius;
  const right = missing[missing.length - 1].x + wellRadius;
  return (
    <g data-gap-brace="">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${top + FOOT} V${top} H${right} V${top + FOOT}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        strokeWidth={line}
      />
    </g>
  );
}

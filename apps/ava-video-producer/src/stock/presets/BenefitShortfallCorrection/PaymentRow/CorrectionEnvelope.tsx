import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAYMENT_LAYOUT } from "../BenefitShortfallCorrection.constants";
import { usePaymentLine } from "../usePaymentLine";
import type { PaymentUnitState } from "../getPaymentScene";
import type { ReactNode } from "react";

type Props = { units: readonly PaymentUnitState[]; y: number };

/** From the middle of a well to the side of the envelope. */
const REACH = 30;
/** How deep the flap comes down. */
const FLAP = 20;

/**
 * The envelope the correction comes in, right under the wells it fills. A
 * payment without a correction has none.
 */
export function CorrectionEnvelope({ units, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = usePaymentLine("envelope");
  if (units.length === 0) {
    return undefined;
  }
  const { envelope } = PAYMENT_LAYOUT;
  const left = units[0].x - REACH;
  const right = units[units.length - 1].x + REACH;
  const [top, bottom] = [y + envelope.top, y + envelope.bottom];
  return (
    <g data-correction-envelope="">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${top} H${right} V${bottom} H${left} Z M${left} ${top} L${(left + right) / 2} ${top + FLAP} L${right} ${top}`,
        }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.accentAlt}
        strokeWidth={line}
      />
    </g>
  );
}

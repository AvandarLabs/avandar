import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAYMENT_LAYOUT } from "../BenefitShortfallCorrection.constants";
import { usePaymentLine } from "../usePaymentLine";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the unit it carries. */
  x: number;
  y: number;
};

/** The arm is longer than the whole way, so it never ends in the open. */
const ARM = 110;
/** Bare canvas between the hand and its unit, also when it is hand-drawn. */
const GAP = 2;
/** The fingertips, the lowest pull and the palm, from the unit's middle. */
const CUP = {
  /** The fingertips, to either side and down. */
  tip: { x: 0.82, y: 0.57 },
  /** Where the curve between them is drawn toward. */
  pull: 1.74,
  /** Where the curve really passes, and the arm begins. */
  palm: 1.155,
};

/**
 * A cupped hand around the lower half of one unit, on an arm out of the
 * envelope below it. A thicker hand stands further from the unit.
 */
export function CorrectionHand({ x, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = usePaymentLine("hand");
  const reach = PAYMENT_LAYOUT.tokenRadius + GAP + line / 2;
  const tipY = y + CUP.tip.y * reach;
  const [left, right] = [x - CUP.tip.x * reach, x + CUP.tip.x * reach];
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${left} ${tipY} Q${x} ${y + CUP.pull * reach} ${right} ${tipY} M${x} ${y + CUP.palm * reach} V${y + ARM}`,
      }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.accentAlt}
      strokeWidth={line}
    />
  );
}

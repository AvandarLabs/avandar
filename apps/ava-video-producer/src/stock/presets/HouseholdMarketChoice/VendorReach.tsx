import { Motion } from "../../../motion";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMarketTravel, type getMarketPayment } from "./getMarketSchedule";
import type { ReactNode } from "react";

type Props = { frame: number; payment: ReturnType<typeof getMarketPayment> };
/** Brings the vendor hand to the same dock frame as the tender. */
export function VendorReach({
  frame,
  payment,
}: Readonly<Pick<Props, "frame" | "payment">>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const reach = getMarketTravel({
    frame,
    from: payment.departure,
    to: payment.dock,
    easing: motion.entrance.easing,
  });
  return (
    <SteadyShape
      data-vendor-hand
      shape={{
        kind: "path",
        d: `M790 414 L${Motion.mix({ t: reach, from: 796, to: 805 })} ${Motion.mix({ t: reach, from: 437, to: 471 })} L${Motion.mix({ t: reach, from: 797, to: 771 })} ${Motion.mix({ t: reach, from: 448, to: 523 })}`,
      }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={tokens.color.accentAlt}
      strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
    />
  );
}

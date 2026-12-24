import { Motion } from "../../../motion";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMarketTravel, type getMarketPayment } from "./getMarketSchedule";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ReactNode } from "react";

type Props = {
  payment: ReturnType<typeof getMarketPayment>;
  frame: number;
  accent: string;
  x: number;
  y: number;
};

/** How long the hand takes to reach the tender and to let go of it. */
const REACH_FRAMES = 4;

/** 0 with the arm at the side, 1 with the hand on the tender. */
function _getReach({
  payment,
  frame,
  motion,
}: Readonly<
  Pick<Props, "payment" | "frame"> & { motion: VideoMotion }
>): number {
  const { shopperReady, departure } = payment;
  return (
    getMarketTravel({
      frame,
      from: shopperReady,
      to: shopperReady + REACH_FRAMES,
      easing: motion.entrance.easing,
    }) -
    getMarketTravel({
      frame,
      from: departure,
      to: departure + REACH_FRAMES,
      easing: motion.depart.easing,
    })
  );
}

/** The shopper's free arm holds the tender until it leaves for the vendor. */
export function PayingArm({
  payment,
  frame,
  accent,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const reach = _getReach({ payment, frame, motion });
  if (reach <= 0) {
    return null;
  }
  const elbowX = Motion.mix({ t: reach, from: x + 4, to: x });
  const elbowY = Motion.mix({ t: reach, from: y + 6, to: 474 });
  const handX = Motion.mix({ t: reach, from: x + 7, to: 264 });
  const handY = Motion.mix({ t: reach, from: y + 3, to: 527 });
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${x} ${y} L${elbowX} ${elbowY} L${handX} ${handY}`,
      }}
      profile={tokens.sketch.shape}
      data-tender-arm
      fill="none"
      stroke={accent}
      strokeWidth={Math.min(4, scales.stroke(tokens.stroke.default))}
      strokeLinecap="round"
    />
  );
}

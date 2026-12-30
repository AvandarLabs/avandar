import { Motion } from "../../../motion";
import { getArmPathFromShoulder } from "../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getMarketTravel,
  type getMarketPayment,
} from "./marketScheduleHelpers";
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
  const armPath = getArmPathFromShoulder({
    shoulder: { x: 790, y: 414 },
    hand: {
      x: Motion.mix({ t: reach, from: 797, to: 771 }),
      y: Motion.mix({ t: reach, from: 448, to: 523 }),
    },
    size: 52,
    side: "left",
  });
  return (
    <SteadyShape
      data-vendor-hand
      shape={{ kind: "path", d: armPath }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={tokens.color.accentAlt}
      strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
    />
  );
}

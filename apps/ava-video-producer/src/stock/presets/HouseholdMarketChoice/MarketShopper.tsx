import { getArmPathFromShoulder } from "../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPayingReach } from "./getPayingReach";
import { getShopperPoseFromInputAndFrame } from "./getShopperPoseFromInputAndFrame";
import { PayingArm } from "./PayingArm";
import type { getMarketPayment, getMarketPicks } from "./marketScheduleHelpers";
import type { ReactNode } from "react";

type Props = {
  picks: ReturnType<typeof getMarketPicks>;
  payment: ReturnType<typeof getMarketPayment>;
  frame: number;
  accent: string;
};
/** The size the shopper is drawn at. */
const SIZE = 32;
/** The picking arm down to where its forearm starts, below the hand. */
function _getUpperArm({
  x,
  y,
  handY,
}: Readonly<ReturnType<typeof getShopperPoseFromInputAndFrame>>): string {
  return getArmPathFromShoulder({
    shoulder: { x, y },
    hand: { x: x - 12, y: handY + 8 },
    size: SIZE,
    side: "left",
  });
}

/** A connected arm and hand make product selection and release physical. */
export function MarketShopper({
  picks,
  payment,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const pose = getShopperPoseFromInputAndFrame({
    motion,
    picks,
    payment,
    frame,
  });
  const { x, y, handX, handY } = pose;
  const payingReach = getPayingReach({ payment, frame, motion });
  const isPaying = payingReach > 0;
  return (
    <g>
      <PersonGlyph
        x={x}
        y={y}
        size={SIZE}
        color={accent}
        omittedArms={isPaying ? "both" : "left"}
      />
      <SteadyShape
        shape={{ kind: "path", d: `${_getUpperArm(pose)} L${handX} ${handY}` }}
        profile={tokens.sketch.shape}
        data-market-arm
        fill="none"
        stroke={accent}
        strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
        strokeLinecap="round"
      />
      {isPaying ? (
        <PayingArm reach={payingReach} size={SIZE} {...{ accent, x, y }} />
      ) : null}
      <circle data-market-hand cx={handX} cy={handY} r={3.5} fill={accent} />
    </g>
  );
}

import { Motion } from "../../../motion";
import { getArmPathFromShoulder } from "../../primitives/PersonGlyph/getArmPathFromShoulder/getArmPathFromShoulder";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** How far the arm is up, from just above 0 at the side to 1. */
  reach: number;
  accent: string;
  x: number;
  y: number;
  /** The size the shopper is drawn at. */
  size: number;
};

/** The shopper's free arm holds the tender until it leaves for the vendor. */
export function PayingArm({
  reach,
  accent,
  x,
  y,
  size,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const elbowX = Motion.mix({ t: reach, from: x + 4, to: x });
  const elbowY = Motion.mix({ t: reach, from: y + 6, to: 474 });
  const handX = Motion.mix({ t: reach, from: x + 7, to: 264 });
  const handY = Motion.mix({ t: reach, from: y + 3, to: 527 });
  // On the side of the basket, because the other arm rests on the left.
  const upperArm = getArmPathFromShoulder({
    shoulder: { x, y },
    hand: { x: elbowX, y: elbowY },
    size,
    side: "right",
  });
  return (
    <SteadyShape
      shape={{ kind: "path", d: `${upperArm} L${handX} ${handY}` }}
      profile={tokens.sketch.shape}
      data-tender-arm
      fill="none"
      stroke={accent}
      strokeWidth={Math.min(4, scales.stroke(tokens.stroke.default))}
      strokeLinecap="round"
    />
  );
}

import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { READER_SIZE } from "../getCarrierPose/getCarrierPose";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  hand: { x: number; y: number };
  learnerId: string;
};

/** The weight of the lines of `PersonGlyph` at the size of a reader. */
const WEIGHT = (2.5 * READER_SIZE) / 48;

/** The arm that reaches for a book or holds it, from the shoulder. */
export function ReadingHand({
  accent,
  hand,
  learnerId,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-reading-hand={learnerId}>
      <SteadyShape
        shape={{ kind: "path", d: `M0 0 L${hand.x} ${hand.y}` }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={scales.stroke(WEIGHT)}
      />
    </g>
  );
}

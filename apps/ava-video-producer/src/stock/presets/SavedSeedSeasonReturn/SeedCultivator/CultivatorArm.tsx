import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SEED_PLACES } from "../seedPlaces.constants";
import type { CultivatorPose } from "../useSeedScene/cultivatorPoseHelpers";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  hand: Required<CultivatorPose>["hand"];
  /** The shoulder. */
  x: number;
};

const { y, scale } = SEED_PLACES.cultivator;
/** The heaviest arm that fits between the walls of the jar and its work. */
const HEAVIEST = 8;

/** The arm that reaches for the seed or the soil, down to the hand. */
export function CultivatorArm({ accent, hand, x }: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const weight = scales.stroke(stroke.emphasis) * scale;
  return (
    <g data-seed-hand={hand.action}>
      <SteadyShape
        shape={{ kind: "line", x1: x, y1: y, x2: hand.x, y2: hand.y }}
        profile={sketch.shape}
        stroke={accent}
        strokeWidth={Math.min(weight, HEAVIEST)}
      />
    </g>
  );
}

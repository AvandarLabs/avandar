import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the unit it carries. */
  x: number;
  y: number;
};

/** The arm is longer than the whole way, so it never ends in the open. */
const ARM = 110;

/** A cupped hand under one unit, on an arm out of the envelope below it. */
export function CorrectionHand({ x, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${x - 17} ${y + 11} Q${x} ${y + 34} ${x + 17} ${y + 11} M${x} ${y + 23} V${y + ARM}`,
      }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.accentAlt}
      strokeWidth={scales.stroke(tokens.stroke.emphasis)}
    />
  );
}

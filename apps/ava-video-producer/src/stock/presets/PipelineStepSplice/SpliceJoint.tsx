import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PipelineStepSplice.schema";
import type { ReactNode } from "react";

type Props = {
  /** Where the joint leaves the card on its left. */
  left: number;
  /** Where it meets the card on its right. */
  right: number;
  joinStyle: Input["joinStyle"];
  color: string;
  /** Whether the end at the right card is part of this piece. */
  hasTab: boolean;
};
/** A continuous ribbon joint's line weight before the theme scales it. */
const RIBBON_STROKE = 12;
/** The height every joint runs at. */
const JOINT_Y = 345;
const TAB = { width: 14, height: 16 };

/**
 * A joint between two cards, or the half of one that a card keeps while the
 * chain is open. Drawn by `PipelineStrip` in the authored style from the first
 * frame on.
 */
export function SpliceJoint({
  left,
  right,
  joinStyle,
  color,
  hasTab,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isRibbon = joinStyle === "continuous-ribbon";
  return (
    <>
      <SteadyShape
        shape={{ kind: "line", x1: left, y1: JOINT_Y, x2: right, y2: JOINT_Y }}
        profile={tokens.sketch.shape}
        stroke={color}
        strokeWidth={scales.stroke(
          isRibbon ? RIBBON_STROKE : tokens.stroke.default,
        )}
      />
      {hasTab && !isRibbon ? (
        <SteadyShape
          shape={{
            kind: "rect",
            x: right - TAB.width,
            y: JOINT_Y - TAB.height / 2,
            ...TAB,
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.elevated}
          stroke={color}
          strokeWidth={scales.stroke(tokens.stroke.hairline)}
        />
      ) : undefined}
    </>
  );
}

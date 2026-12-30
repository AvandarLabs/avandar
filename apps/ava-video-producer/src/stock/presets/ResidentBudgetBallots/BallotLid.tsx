import { Motion } from "../../../motion";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BALLOT_BOX } from "./ballotScene/ballotScene.constants";
import type { ReactNode } from "react";

type Props = {
  /** 0 with the lid down, 1 with it standing up behind the opening. */
  lift: number;
  opacity: number;
};

/**
 * The hinged lid and the slot in it. It stands up behind the opening. Papers
 * paint after it: cast ones slide down its front to the slot, and later they
 * rise in front of it.
 */
export function BallotLid({ lift, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, width, top, closedLid, openLid, slotWidth } = BALLOT_BOX;
  const height = Motion.mix({ t: lift, from: closedLid, to: openLid });
  const slotX = x + (width - slotWidth) / 2;
  const slotY = top - height / 2;
  return (
    <g data-ballot-lid="shared" opacity={opacity}>
      <SteadyRect
        x={x}
        y={top - height}
        width={width}
        height={height}
        rx={Math.min(scales.corner(3), closedLid / 2)}
        fill={tokens.color.surface}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
      />
      <g data-ballot-slot="shared">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${slotX} ${slotY} L${slotX + slotWidth} ${slotY}`,
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.inactive}
          strokeWidth={Math.min(
            scales.stroke(tokens.stroke.heavy),
            closedLid / 2,
          )}
        />
      </g>
    </g>
  );
}

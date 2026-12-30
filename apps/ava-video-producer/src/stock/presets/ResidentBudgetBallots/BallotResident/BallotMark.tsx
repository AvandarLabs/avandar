import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The resident's place in the row. */
  index: number;
  /** Top left corner of the paper the mark is on. */
  x: number;
  y: number;
  opacity: number;
};

/** The resident's tick, the same on every paper and only behind a screen. */
export function BallotMark({
  index,
  x,
  y,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-ballot-mark={index}>
      <SteadyShape
        shape={{ kind: "path", d: `M${x + 6} ${y + 8} l4 4 l6 -7` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.textMuted}
        opacity={opacity}
      />
    </g>
  );
}

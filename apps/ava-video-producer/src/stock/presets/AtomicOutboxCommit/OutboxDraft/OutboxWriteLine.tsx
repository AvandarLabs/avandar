import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OUTBOX_CARD } from "../outboxLayout.constants";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  /** How far the writing is, from 0 to 1. */
  writing: number;
};

/** The heaviest line that keeps clear of the words around it. */
const HEAVIEST = 3;

/** The line under a draft's value, drawn as the value is written. */
export function OutboxWriteLine({ x, y, writing }: Readonly<Props>): ReactNode {
  const { alpha, color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  return (
    <g data-write-line="true">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x} ${y} h${OUTBOX_CARD.wordsWidth * writing}`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeOpacity={alpha.guide}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}

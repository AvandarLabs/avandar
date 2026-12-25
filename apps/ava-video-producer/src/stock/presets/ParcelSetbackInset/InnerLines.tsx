import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getInnerBox } from "./getInnerBox";
import type { Plot } from "./getPlotsFromInput";
import type { ReactNode } from "react";

type Props = {
  plots: readonly Plot[];
  /** How far the lines have come. */
  distance: number;
};

/** The heaviest line that leaves a narrow strip visible. */
const HEAVIEST = 3;

/** The border of what is left of every plot, as long as anything is. */
export function InnerLines({ plots, distance }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  return (
    <g>
      {plots.map(({ id, box }) => {
        const inner = getInnerBox({ box, distance });
        return inner ? (
          <SteadyRect
            key={id}
            data-envelope={id}
            {...inner}
            fill="none"
            stroke={color.accentAlt}
            strokeWidth={strokeWidth}
          />
        ) : undefined;
      })}
    </g>
  );
}

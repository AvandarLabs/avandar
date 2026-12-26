import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEndX } from "../getEndX";
import { RULER_Y, ZERO_X } from "../measurementLayout.constants";
import type { ReactNode } from "react";

type Props = {
  /** The last whole number on the ruler. */
  last: number;
};

/** How far a tick reaches over and under the ruler's line. */
const TICK = 4;

/** The ruler's line with a tick for every whole number up to the last. */
export function RulerLine({ last }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const quiet = useQuietLineColor({ accent: color.text, on: "ground" });
  const ticks = Array.from({ length: last + 1 }, (_, index) => {
    return `M${getEndX(index)} ${RULER_Y - TICK} V${RULER_Y + TICK}`;
  });
  return (
    <g data-ruler="">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${ZERO_X} ${RULER_Y} H${getEndX(last)} ${ticks.join(" ")}`,
        }}
        profile={sketch.shape}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}

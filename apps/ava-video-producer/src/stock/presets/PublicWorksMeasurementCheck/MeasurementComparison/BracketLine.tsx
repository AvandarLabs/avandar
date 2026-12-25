import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BRACKET_Y, MARK_TOP } from "../measurementLayout.constants";
import type { Measurement } from "../useMeasurement";
import type { ComparisonPlaces } from "./getComparisonPlaces";
import type { ReactNode } from "react";

type Props = { measurement: Measurement; places: ComparisonPlaces };

/** The line of `DifferenceBracket`, whose legs go to the true ends. */
export function BracketLine({
  measurement: { observedX, promisedX },
  places: { left, right },
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const from = Math.min(observedX, promisedX);
  const to = Math.max(observedX, promisedX);
  return (
    <g data-difference-bracket="">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${from} ${MARK_TOP} L${left} ${BRACKET_Y} H${right} L${to} ${MARK_TOP}`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}

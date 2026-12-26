import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REGISTRATION_CUES } from "../registrationCues.constants";
import {
  AXES,
  GRID,
  TICKS,
  type GridName,
} from "../registrationPlaces.constants";
import { GridLine } from "./GridLine";
import type { ReactNode } from "react";

type Props = { grid: GridName; frame: number };

/** The frames the lines take to come up, unless their cue ends it sooner. */
const LINES_FRAMES = 27;

/** The square of a grid with a line for every twenty units. */
export function RegistrationGrid({ grid, frame }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("hairline");
  const { top, size } = GRID;
  const left = GRID.left[grid];
  const { gridLines, gridLinesWhole } = REGISTRATION_CUES;
  const opacity = getSteadyProgress({
    frame,
    from: gridLines,
    to: Math.min(gridLinesWhole, gridLines + motion.scale(LINES_FRAMES)),
    easing: motion.reveal.easing,
  });
  return (
    <g data-grid-ground={grid}>
      <SteadyRect
        x={left}
        y={top}
        width={size}
        height={size}
        fill="none"
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <g data-grid-line="" opacity={opacity}>
        {TICKS.slice(1, -1).flatMap((tick) => {
          return AXES.map((axis) => {
            return (
              <GridLine
                key={`${axis}:${tick}`}
                {...{ grid, axis }}
                at={tick}
                color={color.line}
              />
            );
          });
        })}
      </g>
    </g>
  );
}

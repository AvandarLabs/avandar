import { Motion } from "../../../../motion";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { StockRect } from "../../../primitives/StockRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENTRANCE, FLOOR } from "../classroomRoom.constants";
import type { SketchShape } from "../../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { ReactNode } from "react";

type Props = {
  /** How far the entrance is open, from 0 to 1. */
  progress: number;
  accent: string;
};

const TINT = 0.04;
/** The corner of the floor ends before the entrance starts. */
const MOST_CORNER = ENTRANCE.left - FLOOR.left;
const ENTRANCE_CENTER = (ENTRANCE.left + ENTRANCE.right) / 2;

/** The line around the floor, from one side of the entrance to the other. */
function _getOutlinePath(radius: number): string {
  const { left, top, right, bottom } = FLOOR;
  return [
    `M${ENTRANCE.right} ${top}`,
    `H${right - radius} Q${right} ${top} ${right} ${top + radius}`,
    `V${bottom - radius} Q${right} ${bottom} ${right - radius} ${bottom}`,
    `H${left + radius} Q${left} ${bottom} ${left} ${bottom - radius}`,
    `V${top + radius} Q${left} ${top} ${left + radius} ${top}`,
    `H${ENTRANCE.left}`,
  ].join(" ");
}

/** The line across the entrance, which draws back to both sides. */
function _getThresholds(progress: number): SketchShape[] {
  return [ENTRANCE.left, ENTRANCE.right].map((side) => {
    return {
      kind: "line",
      x1: side,
      y1: FLOOR.top,
      x2: Motion.mix({ t: progress, from: ENTRANCE_CENTER, to: side }),
      y2: FLOOR.top,
    };
  });
}

/**
 * The floor of the common activity. It lies under everything else, closed and
 * faint, until the line at its entrance draws back to both sides.
 */
export function ActivityFloor({
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const { alpha, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = Math.min(scales.corner(corner.panel), MOST_CORNER);
  const strokeWidth = useCappedStroke("hairline");
  const outline = { kind: "path", d: _getOutlinePath(radius) } as const;
  const lines = [outline, ...(progress < 1 ? _getThresholds(progress) : [])];
  const { left, top, right, bottom } = FLOOR;
  return (
    <g data-common-activity="true">
      <StockRect
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        rx={radius}
        fill={accent}
        fillOpacity={scales.wash(TINT)}
      />
      <g opacity={Motion.mix({ t: progress, from: alpha.ghost, to: 1 })}>
        {lines.map((shape) => {
          return (
            <SteadyShape
              key={shape.kind === "line" ? shape.x1 : shape.kind}
              {...{ shape, strokeWidth }}
              profile={sketch.shape}
              stroke={accent}
            />
          );
        })}
      </g>
    </g>
  );
}

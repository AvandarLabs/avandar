import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress";
import { getRoutePointFromProgress } from "../../primitives/RoutePath/getRoutePointFromProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWinnerPort } from "./getPickerBoardFromInput";
import { PICKER_CUES } from "./pickerCues.constants";
import { PICKER_RESULT_BOX } from "./PickerDerivedResult/PickerDerivedResult.constants";
import type { PickerValueGroup } from "./getPickerGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  groups: readonly PickerValueGroup[];
  frame: number;
  accent: string;
};
type Point = { x: number; y: number };

/** The free strip between the records and the groups. */
const STRIP_Y = 311;
const CANVAS = { width: 960, height: 600 };
/** The arrowhead at the field: half its width and its length. */
const HEAD = { reach: 6, length: 9 };

function _sum(total: number, length: number): number {
  return total + length;
}

/** The part of a route that is drawn at some progress. */
function _getDrawnRoute({
  points,
  progress,
}: Readonly<{ points: readonly Point[]; progress: number }>): Point[] {
  const tip = getRoutePointFromProgress({
    progress,
    points: points.map(({ x, y }) => {
      return { x: x / CANVAS.width, y: y / CANVAS.height };
    }),
  });
  const lengths = points.slice(1).map((point, index) => {
    return Math.hypot(point.x - points[index].x, point.y - points[index].y);
  });
  const total = lengths.reduce(_sum, 0);
  const passed = points.filter((_point, index) => {
    const covered = lengths.slice(0, index).reduce(_sum, 0);
    return index === 0 || covered < progress * total;
  });
  return [...passed, { x: tip.x * CANVAS.width, y: tip.y * CANVAS.height }];
}

/** The path from point to point. */
function _getPath(points: readonly Point[]): string {
  return points
    .map(({ x, y }, index) => {
      return `${index ? "L" : "M"}${x} ${y}`;
    })
    .join(" ");
}

/** Leads from the winning group to the field that takes its value. */
export function PickerWinnerLine({
  groups,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { drawOn } = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  if (frame < PICKER_CUES.trace) {
    return null;
  }
  const { left, top, width } = PICKER_RESULT_BOX;
  const port = getWinnerPort(groups);
  const { x, y } = { x: left + width / 2, y: top - strokeWidth };
  const progress = getCueProgress({
    frame,
    cue: PICKER_CUES.trace,
    frames: drawOn.duration,
    last: PICKER_CUES.traceEnd,
    easing: drawOn.easing,
  });
  const route = _getDrawnRoute({
    progress,
    points: [port, { x: port.x, y: STRIP_Y }, { x, y: STRIP_Y }, { x, y }],
  });
  const head = [-HEAD.reach, 0, HEAD.reach].map((reach) => {
    return { x: x + reach, y: reach ? y - HEAD.length : y };
  });
  return (
    <g data-winner-line={progress}>
      {[route, ...(progress === 1 ? [head] : [])].map((points) => {
        return (
          <SteadyShape
            key={points === head ? "head" : "route"}
            profile={sketch.shape}
            stroke={accent}
            strokeWidth={strokeWidth}
            shape={{ kind: "path", d: _getPath(points) }}
            strokeLinejoin="round"
          />
        );
      })}
    </g>
  );
}

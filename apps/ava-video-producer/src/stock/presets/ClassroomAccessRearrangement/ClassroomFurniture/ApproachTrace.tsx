import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPathFromRoute } from "../classroomRoutes/classroomRouteHelpers";
import { ApproachMask } from "./ApproachMask";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { Route } from "../classroomRoutes/classroomRouteHelpers";
import type { ReactNode } from "react";

type Props = {
  /** Unique on the page. */
  id: string;
  /** The way of the learner the approach is shown for. */
  route: Route;
  /** Where the learners are, in the order of the roster. */
  places: readonly Point[];
  /** How much of the line is drawn, from 0 to 1. */
  progress: number;
  accent: string;
};

/** The line starts under the feet of the learner and ends at the seat. */
const FEET = 30;
const SEAT = 22;

/**
 * The line of the approach, along the very way one learner takes. It is drawn
 * from where they wait to their seat, and leaves out every number that passes
 * it.
 */
export function ApproachTrace({
  id,
  route,
  places,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { boundary } = GraphicThemeHooks.useGraphicTheme().atomic.dash;
  const strokeWidth = useCappedStroke("default");
  const path = getPathFromRoute({
    ...route,
    start: { x: route.start.x, y: route.start.y + FEET },
    end: { x: route.end.x - SEAT, y: route.end.y },
  });
  return (
    <g mask={`url(#${id})`}>
      <defs>
        <ApproachMask {...{ id, path, places, progress }} />
      </defs>
      <g data-approach-trace="true">
        <SteadyShape
          shape={{ kind: "path", d: path }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokeWidth}
          strokeDasharray={boundary.join(" ")}
        />
      </g>
    </g>
  );
}

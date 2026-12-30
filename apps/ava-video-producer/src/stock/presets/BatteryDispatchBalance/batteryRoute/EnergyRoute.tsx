import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getRouteShapeFromPoints,
  type RoutePoint,
} from "./getRouteShapeFromPoints/getRouteShapeFromPoints";
import { RouteLine } from "./RouteLine";
import type { BatteryLeg } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { ReactNode } from "react";

type Props = {
  graphicId: string;
  leg: BatteryLeg;
  points: readonly RoutePoint[];
  color: string;
  strokeWidth: number;
};

/**
 * One way energy moves. The whole route shows quietly once its window opens,
 * and a bright line runs along it as far as the energy has come. When the
 * window closes only the quiet route stays.
 */
export function EnergyRoute({
  graphicId,
  leg: { key, progress, state },
  points,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const whole = getRouteShapeFromPoints({ points, strokeWidth, progress: 1 });
  const reached = getRouteShapeFromPoints({ points, strokeWidth, progress });
  return (
    <g>
      {state === "waiting" ? undefined : (
        <g data-route-track={key} opacity={alpha.dimmed}>
          <SteadyShape
            shape={{
              kind: "path",
              d: sketch.shape.roughness === 0 ? whole.line : whole.strokes,
            }}
            profile={sketch.shape}
            stroke={color}
            strokeWidth={strokeWidth}
          />
          <path d={whole.head} fill={color} />
        </g>
      )}
      {state === "done" ? undefined : (
        <g data-active-route={key}>
          <RouteLine
            id={`${graphicId}-${key}-route`}
            legKey={key}
            shape={reached}
            {...{ color, strokeWidth }}
          />
          {reached.head ? <path d={reached.head} fill={color} /> : undefined}
        </g>
      )}
    </g>
  );
}

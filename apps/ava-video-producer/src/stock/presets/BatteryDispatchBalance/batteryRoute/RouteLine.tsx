import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { BatteryLegKey } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { RouteShape } from "./getRouteShapeFromPoints/getRouteShapeFromPoints";
import type { ReactNode } from "react";

type Props = {
  /** Names the clip of a hand-drawn line, unique to this line. */
  id: string;
  legKey: BatteryLegKey;
  shape: RouteShape;
  color: string;
  strokeWidth: number;
};

/**
 * A smooth line draws on as one dash over a path normalized to this length,
 * so it is geometry, not a theme dash.
 */
const DRAW_ON_LENGTH = 1;

/** How each leg's bright line is named in the drawing. */
const LEG_MARKERS = {
  charge: { "data-charge-path": "true" },
  chargeLoss: { "data-loss-channel": "charge" },
  delivery: { "data-delivery-path": "true" },
  dischargeLoss: { "data-loss-channel": "discharge" },
} as const satisfies Record<BatteryLegKey, Record<string, string>>;

/** The bright line of a route, drawn from its start to where energy is. */
export function RouteLine({
  id,
  legKey,
  shape: { line, strokes, lineShare, drawnBoxes },
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const stroke = {
    profile,
    fill: "none",
    stroke: color,
    strokeWidth,
    ...LEG_MARKERS[legKey],
  } as const;
  if (profile.roughness === 0) {
    return (
      <SteadyShape
        {...stroke}
        shape={{ kind: "path", d: line }}
        pathLength={DRAW_ON_LENGTH}
        strokeDasharray={DRAW_ON_LENGTH}
        strokeDashoffset={DRAW_ON_LENGTH * (1 - lineShare)}
      />
    );
  }
  if (drawnBoxes.length === 0) {
    return undefined;
  }
  // A hand-drawn line is many strokes and a dash starts over on each of them,
  // so it is cut to the part it has reached instead.
  return (
    <>
      <clipPath id={id}>
        {drawnBoxes.map((box, index) => {
          return <rect key={index} {...box} />;
        })}
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <SteadyShape {...stroke} shape={{ kind: "path", d: strokes }} />
      </g>
    </>
  );
}

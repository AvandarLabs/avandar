import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FULL_HEIGHT } from "../batteryLedger/getBatteryLedgerFromFrame";
import {
  TERMINAL,
  VESSEL,
  VESSEL_INSET,
} from "../batteryScene/batteryScene.constants";
import { FullLevel } from "./FullLevel";
import type { RoutePoint } from "../batteryRoute/getRouteShapeFromPoints/getRouteShapeFromPoints";
import type { ReactNode } from "react";

type Props = {
  /** The top left corner of the casing. */
  position: RoutePoint;
  /** Height of the energy stored in it. */
  fillHeight: number;
  accent: string;
};

/** The battery, filled as high as the energy it holds. */
export function BatteryVessel({
  position: { x, y },
  fillHeight,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const left = x + VESSEL_INSET;
  const right = x + VESSEL.width - VESSEL_INSET;
  const bottom = y + VESSEL.height - VESSEL_INSET;
  return (
    <g>
      <rect
        x={x + (VESSEL.width - TERMINAL.width) / 2}
        y={y - TERMINAL.height}
        width={TERMINAL.width}
        height={TERMINAL.height}
        fill={tokens.color.line}
      />
      <SteadyRect
        data-battery-casing="true"
        {...{ x, y, ...VESSEL }}
        rx={scales.corner(tokens.corner.card)}
        fill={tokens.color.surface}
        stroke={tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <FullLevel {...{ left, right }} y={bottom - FULL_HEIGHT} />
      <rect
        data-battery-fill="true"
        x={left}
        y={bottom - fillHeight}
        width={right - left}
        height={fillHeight}
        fill={accent}
        fillOpacity={atomic.opacity["65"]}
      />
    </g>
  );
}

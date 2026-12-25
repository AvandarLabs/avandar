import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  MARKER_HALF,
  PLACE_RADIUS,
} from "../coordinationPlan/coordinationPlan.constants";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = {
  placeId: string;
  color: string;

  /** The middle of the place that lights up. */
  center: StagePoint;

  /** The free corner of it that is reserved for the marker. */
  slot: StagePoint;
  look: CoordinationLook;

  /** From 0 for dark to 1 for fully lit. */
  light: number;
};

/** Lights up the place that was asked for, and the spot kept free in it. */
export function DockLight({
  placeId,
  color,
  center,
  slot,
  look,
  light,
}: Readonly<Props>): ReactNode {
  const { sketch, alpha } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return light > 0 ? (
    <g data-prompt-light={placeId} opacity={light}>
      <circle
        cx={center.x}
        cy={center.y}
        r={PLACE_RADIUS}
        fill={color}
        fillOpacity={scales.wash(alpha.tint)}
      />
      <SteadyShape
        shape={{ kind: "circle", cx: center.x, cy: center.y, r: PLACE_RADIUS }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={look.lines.lit}
      />
      <SteadyShape
        shape={{
          kind: "rect",
          x: slot.x - MARKER_HALF.width,
          y: slot.y - MARKER_HALF.height,
          width: MARKER_HALF.width * 2,
          height: MARKER_HALF.height * 2,
        }}
        profile={sketch.shape}
        fill={look.surface}
        stroke={color}
        strokeWidth={look.lines.thin}
      />
    </g>
  ) : null;
}

import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GrantEmptyDisc } from "./GrantEmptyDisc";
import type { ExclusionReason } from "../getExclusionReasons";
import type { PermissionGrant } from "../getPermissionPlanFromInput";
import type { ReactNode } from "react";

type Props = {
  candidate: PermissionGrant;
  y: number;
  accent: string;
};

/** The heaviest line that keeps the shape of a sign clear. */
const HEAVIEST = 3;

/** A closed gate on the way to the result, or a cross through the grant. */
const SHAPES: Record<ExclusionReason, string> = {
  restricted: "M19 -16 V16",
  ineligible: "M-4.5 -4.5 L4.5 4.5 M-4.5 4.5 L4.5 -4.5",
};
const TICK = "M-5 0 L-1.5 4 L5 -4";

/**
 * Tells by shape whether a grant counts: a tick on a full disc, or an empty
 * and quieter disc with a sign for each reason.
 */
export function GrantSign({
  candidate: { grant, x, reasons },
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch, stroke, alpha } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = {
    profile: sketch.shape,
    strokeWidth: Math.min(scales.stroke(stroke.default), HEAVIEST),
  };
  const quiet = { ...line, stroke: accent, strokeOpacity: alpha.guide };
  return (
    <g data-grant-token={grant.id} transform={`translate(${x} ${y})`}>
      {reasons.length === 0 ? (
        <g data-grant-sign="counts">
          <SteadyShape
            {...line}
            shape={{ kind: "path", d: TICK }}
            stroke={color.ground}
          />
        </g>
      ) : (
        <GrantEmptyDisc accent={accent} strokeWidth={line.strokeWidth} />
      )}
      {reasons.map((reason) => {
        return (
          <g key={reason} data-grant-sign={reason}>
            <SteadyShape
              {...quiet}
              shape={{ kind: "path", d: SHAPES[reason] }}
            />
          </g>
        );
      })}
    </g>
  );
}

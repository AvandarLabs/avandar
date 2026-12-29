import { match } from "ts-pattern";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReferralState } from "../getReferralLaneStateFromFrame";
import type { ReactNode } from "react";

type Props = { state: ReferralState; x: number; y: number; accent: string };

const RADIUS = 6;

/** A check mark in the middle of the ring. */
function _getCheckPath({ x, y }: Readonly<Pick<Props, "x" | "y">>): string {
  return `M${x - 3} ${y} L${x - 0.75} ${y + 2.5} L${x + 3} ${y - 2.5}`;
}

/**
 * A state as a shape: an empty ring while the person is awaited, a dot in the
 * ring once they attended, and a checked disc when the message is back. Rows
 * and ledger draw the same shapes, so the ledger is also their key.
 */
export function ReferralStateMarker({
  state,
  x,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(scales.stroke(stroke.guide), 2.5);
  const line = { profile: sketch.shape, strokeWidth };
  const ring = {
    ...line,
    shape: { kind: "circle" as const, cx: x, cy: y, r: RADIUS },
  };
  return (
    <g data-state-marker={state}>
      {match(state)
        .with("waiting", () => {
          return <SteadyShape {...ring} stroke={color.inactive} />;
        })
        .with("attendedOpen", () => {
          return (
            <>
              <SteadyShape {...ring} stroke={color.highlight} />
              <circle cx={x} cy={y} r={RADIUS / 2} fill={color.highlight} />
            </>
          );
        })
        .with("closed", () => {
          return (
            <>
              <SteadyShape {...ring} fill={accent} stroke={accent} />
              <SteadyShape
                {...line}
                shape={{ kind: "path", d: _getCheckPath({ x, y }) }}
                stroke={color.ground}
              />
            </>
          );
        })
        .exhaustive()}
    </g>
  );
}

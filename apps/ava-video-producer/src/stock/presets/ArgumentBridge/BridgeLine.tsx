import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** An SVG ID no other line has. */
  id: string;
  accent: string;
  from: Readonly<{ x: number; y: number }>;
  to: Readonly<{ x: number; y: number }>;
  width: number;
  /** How much of it shows. */
  shown: Readonly<{ x: number; y: number; width: number; height: number }>;
  /** Whether it only suggests: then it is dashed. */
  isSuggested: boolean;
  /** Where along the line a dash has its middle. */
  dashCenter?: number;
};

/** The dash offset that puts the middle of a dash at a point of the line. */
function _getDashOffset({
  dash,
  dashCenter,
}: Readonly<{ dash: readonly number[]; dashCenter: number }>):
  | number
  | undefined {
  const period = dash.reduce((sum, length) => {
    return sum + length;
  }, 0);
  return period > 0 ? dash[0] / 2 - (dashCenter % period) : undefined;
}

/**
 * One straight line of the bridge. The whole line is always the same drawing
 * and a clip uncovers it, so neither its dashes nor a hand-drawn wobble move
 * while it grows.
 */
export function BridgeLine({
  id,
  accent,
  from,
  to,
  width,
  shown,
  isSuggested,
  dashCenter = 0,
}: Readonly<Props>): ReactNode {
  const { atomic, semantic } = GraphicThemeHooks.useGraphicTheme();
  const dash = isSuggested ? atomic.dash.long : [];
  return (
    <>
      <clipPath id={id}>
        <rect {...shown} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <SteadyShape
          shape={{ kind: "line", x1: from.x, y1: from.y, x2: to.x, y2: to.y }}
          profile={semantic.sketch.shape}
          stroke={accent}
          strokeWidth={width}
          strokeDasharray={dash.length > 0 ? dash.join(" ") : undefined}
          strokeDashoffset={_getDashOffset({ dash, dashCenter })}
        />
      </g>
    </>
  );
}

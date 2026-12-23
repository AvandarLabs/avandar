import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  x: number;
  y: number;
  accent: string;
  isConfirmed: boolean;
};

/**
 * One stamped geometric mark per entry position, in a 16-unit box. Four
 * shapes told apart by outline and direction, never by digits or color
 * alone. The same path is stamped on the row and on its drawer impression.
 */
const MARK_PATHS = [
  "M8 1 L15 8 L8 15 L1 8 Z",
  "M8 1 L15 15 L1 15 Z",
  "M1 1 H15 V15 H1 Z",
  "M1 1 H15 L8 15 Z",
] as const;

/** The mark shape owned by one entry position. */
function _getLedgerMarkPath(index: number): string {
  return MARK_PATHS[index % MARK_PATHS.length];
}

/**
 * An entry's mark. Before its confirmation cue it is an outline; at the cue
 * its fill lands, which is also the only confirmation shown when drawer
 * impressions are off.
 */
export function LedgerMark({
  index,
  x,
  y,
  accent,
  isConfirmed,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g
      data-ledger-mark={index}
      data-mark-confirmed={isConfirmed ? "true" : "false"}
      transform={`translate(${x} ${y})`}
    >
      <SketchedShape
        shape={{ kind: "path", d: _getLedgerMarkPath(index) }}
        profile={tokens.sketch.shape}
        fill={accent}
        fillOpacity={isConfirmed ? atomic.opacity["85"] : 0}
        stroke={accent}
        strokeOpacity={isConfirmed ? 1 : atomic.opacity["45"]}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </g>
  );
}

import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PUSHDOWN_SOURCE } from "../pushdownPlaces.constants";
import { usePushdownStyle } from "../usePushdownStyle";
import type { ReactNode } from "react";

type Props = { rowId: string; isMatch: boolean; y: number; color: string };

const x = PUSHDOWN_SOURCE.markX;
/** Half the size of a verdict, and its heaviest line. */
const REACH = 5;
const HEAVIEST = 1.75;

/** A check for a row that fits, and a ring with a bar for one that stays. */
export function VerdictMark({
  rowId,
  isMatch,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const { strokeWidth: usual } = usePushdownStyle().verdict;
  const line = {
    ...{ profile, stroke: color, strokeWidth: Math.min(usual, HEAVIEST) },
    strokeLinecap: "round",
  } as const;
  const check = `M${x - REACH} ${y} L${x - 1} ${y + 4} L${x + REACH} ${y - 4}`;
  const reach = REACH * Math.SQRT1_2;
  const bar = `M${x - reach} ${y + reach} L${x + reach} ${y - reach}`;
  return isMatch ? (
    <g data-pass={rowId}>
      <SteadyShape {...line} shape={{ kind: "path", d: check }} />
    </g>
  ) : (
    <g data-gate={rowId}>
      <SteadyShape
        {...line}
        shape={{ kind: "circle", cx: x, cy: y, r: REACH }}
      />
      <SteadyShape {...line} shape={{ kind: "path", d: bar }} />
    </g>
  );
}

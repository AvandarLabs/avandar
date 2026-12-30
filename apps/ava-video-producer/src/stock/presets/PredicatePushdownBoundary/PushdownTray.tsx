import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PUSHDOWN_CUES } from "./pushdownCues.constants";
import { PUSHDOWN_TRAY } from "./pushdownPlaces.constants";
import { usePushdownStyle } from "./usePushdownStyle";
import type { PushdownLayout } from "./usePushdownLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  numMatches: number;
  numRows: number;
  layout: PushdownLayout;
};

/** From the last place in the tray to its lower edge. */
const ROW_GAP = 4;

/** The place for the copies. It is dashed once it is known to stay empty. */
export function PushdownTray({
  frame,
  numMatches,
  numRows,
  layout: { rowsTop, pitch },
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { rx, strokeWidth } = usePushdownStyle().row;
  const isEmpty = numMatches === 0 && frame >= PUSHDOWN_CUES.land;
  return (
    <g data-tray="true" data-empty-tray={isEmpty ? true : undefined}>
      <SteadyRect
        {...{ rx, strokeWidth }}
        x={PUSHDOWN_TRAY.left}
        y={rowsTop}
        width={PUSHDOWN_TRAY.width}
        height={numRows * pitch - ROW_GAP}
        fill="none"
        stroke={isEmpty ? color.textMuted : color.line}
        strokeDasharray={isEmpty ? atomic.dash.long.join(" ") : undefined}
      />
    </g>
  );
}

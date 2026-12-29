import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PUSHDOWN_CUES } from "../pushdownCues.constants";
import { getJudgeCue, isPushdownMatch } from "../pushdownOutcomeHelpers";
import { PUSHDOWN_SOURCE } from "../pushdownPlaces.constants";
import { usePushdownStyle } from "../usePushdownStyle";
import { PushdownRowWords } from "./PushdownRowWords";
import { PushdownVerdict } from "./PushdownVerdict";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { PushdownRowType } from "./usePushdownRowType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  rowIndex: number;
  frame: number;
  accent: string;
  top: number;
  type: PushdownRowType;
};

const { left, width, key, value } = PUSHDOWN_SOURCE;

/**
 * An original row, which stays as it is. Its verdict appears beside it. Its
 * box is opaque, so that its copy comes out from under it.
 */
export function PushdownSourceRow({
  input,
  rowIndex,
  frame,
  accent,
  top,
  type: { fontSize, height, noteLeft },
}: Readonly<Props>): ReactNode {
  const { ground, surface, line } = GraphicThemeHooks.useGraphicTokens().color;
  const { rx, strokeWidth } = usePushdownStyle().row;
  const color = useCardInk("surface");
  const { rows, predicate } = input;
  const row = rows[rowIndex];
  const cue = getJudgeCue({ rowIndex, numRows: rows.length });
  const outline = { x: left, y: top, width, height, rx };
  const box = { left, top, width, height, radius: rx, stroke: strokeWidth / 2 };
  return (
    <g data-source-row={row.id} data-value={row.value}>
      <SteadyRect {...outline} fill={ground} />
      <SteadyRect
        {...{ ...outline, strokeWidth }}
        fill={surface}
        stroke={line}
      />
      <PushdownRowWords
        {...{ row, rowIndex, box, fontSize, color }}
        place="sourceRows"
        columns={{ key, value }}
      />
      <CueFadeIn
        frame={frame}
        cue={cue}
        last={PUSHDOWN_CUES.judged}
        step="press"
      >
        <PushdownVerdict
          {...{ box, rowId: row.id, rowIndex, accent, noteLeft }}
          isMatch={isPushdownMatch({ row, predicate })}
        />
      </CueFadeIn>
    </g>
  );
}

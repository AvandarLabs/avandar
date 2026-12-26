import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CleanupCells } from "./CleanupCells";
import { CleanupRowCopy } from "./CleanupRowCopy";
import { CLEANUP_ROW_GRID, getCleanupEditSpan } from "./getCleanupEditSpan";
import type { Input } from "./CellNormalization.schema";
import type { RowTextPlacement } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { ReactNode } from "react";

type Props = {
  row: Input["rows"][number];
  index: number;
  frame: number;
  input: Input;
  accent: string;
};
/** A row's corner before the corner style scales it. */
const ROW_CORNER = 3;
const ROW_RECT = { x: 64, y: 0, width: 832, height: CLEANUP_ROW_GRID.height };

function _getRowText({
  index,
  radius,
  strokeWidth,
}: Readonly<{
  index: number;
  radius: number;
  strokeWidth: number;
}>): RowTextPlacement {
  const { x: left, y: top, width, height } = ROW_RECT;
  return {
    index,
    container: { left, top, width, height, radius, stroke: strokeWidth / 2 },
    offset: { x: 0, y: CLEANUP_ROW_GRID.top + index * CLEANUP_ROW_GRID.pitch },
  };
}

function _getRowCues({
  input,
  row,
  index,
  frame,
}: Readonly<Omit<Props, "accent">>) {
  const changed = row.before !== row.after;
  const changedCount = input.rows.filter((item) => {
    return item.before !== item.after;
  }).length;
  const changedIndex = input.rows.slice(0, index).filter((item) => {
    return item.before !== item.after;
  }).length;
  const { from, to } = getCleanupEditSpan(
    changedIndex,
    Math.max(1, changedCount),
  );
  const replaced = changed && frame >= to;
  return { replaced, marking: changed && frame >= from && !replaced };
}

function _getEntranceOpacity({
  frame,
  index,
  rowCount,
  motion,
}: Readonly<{
  frame: number;
  index: number;
  rowCount: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): number {
  const stagger = Number.isFinite(motion.stagger.list)
    ? motion.stagger.list
    : 0;
  // Leave eight frames for the last row before the retained values reveal.
  const from = 11 + index * Math.min(stagger, (43 - 8 - 11) / (rowCount - 1));
  return getSteadyProgress({
    frame,
    from,
    to: Math.min(43, from + 1 + motion.word),
    easing: motion.reveal.easing,
  });
}

/** An anchored row marks changes before switching its full value. */
export function CleanupRow({
  row,
  index,
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { replaced, marking } = _getRowCues({ input, row, index, frame });
  const strokeWidth = Math.min(3, scales.stroke(tokens.stroke.hairline));
  const rowText = _getRowText({
    index,
    radius: scales.corner(ROW_CORNER),
    strokeWidth,
  });
  return (
    <g
      data-cleanup-row={row.id}
      transform={`translate(0 ${rowText.offset.y})`}
      opacity={_getEntranceOpacity({
        frame,
        index,
        rowCount: input.rows.length,
        motion,
      })}
    >
      <SteadyRect
        {...ROW_RECT}
        rx={rowText.container.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      <CleanupCells
        {...{ row, marking, replaced, rowText, accent }}
        showWhitespace={input.showWhitespace}
      />
      <CleanupRowCopy row={row} input={input} frame={frame} rowText={rowText} />
    </g>
  );
}

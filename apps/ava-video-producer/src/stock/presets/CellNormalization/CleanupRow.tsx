import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CleanupCells } from "./CleanupCells";
import { CleanupRowCopy } from "./CleanupRowCopy";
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
/** Frames a changed cell takes to cross-fade to its replacement. */
const EDIT_FRAMES = 64;
/** A row's corner before the corner style scales it. */
const ROW_CORNER = 3;
const ROW_BOX = { left: 64, top: 0, width: 832, height: 82 };

function _getRowEdit({
  changed,
  frame,
  index,
  motion,
}: Readonly<{
  changed: boolean;
  frame: number;
  index: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): number {
  return changed
    ? Motion.ramp({
        frame,
        at: 40 + index * motion.stagger.list,
        dur: motion.scale(EDIT_FRAMES),
        easing: motion.travel.easing,
      })
    : 0;
}

/** Each row remains anchored while only its changed data crossfades. */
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
  const edit = _getRowEdit({
    changed: row.before !== row.after,
    frame,
    index,
    motion,
  });
  const rowText: RowTextPlacement = {
    index,
    container: { ...ROW_BOX, radius: scales.corner(ROW_CORNER), stroke: 0.5 },
    offset: { x: 0, y: 142 + index * 88 },
  };
  return (
    <g
      data-cleanup-row={row.id}
      transform={`translate(0 ${rowText.offset.y})`}
      opacity={motion.reveal(frame, 12 + index * motion.stagger.list)}
    >
      <StockRect
        x={ROW_BOX.left}
        y={ROW_BOX.top}
        width={ROW_BOX.width}
        height={ROW_BOX.height}
        rx={rowText.container.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <CleanupCells
        {...{ row, edit, rowText, accent }}
        showWhitespace={input.showWhitespace}
      />
      <CleanupRowCopy row={row} input={input} frame={frame} rowText={rowText} />
    </g>
  );
}

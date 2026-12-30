import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCellState } from "../getCellState";
import { LitBox } from "../LitBox";
import { CellValue } from "./CellValue";
import { TableCard } from "./TableCard";
import type { Room, TableLayout } from "../layout/layout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  layout: TableLayout;
  accent: string;
  blockIndex: number;
  fieldIndex: number;
};

/** Between the edge of a cell and the mark that lights it up. */
const LIT_INSET = 3;

/** The part of a cell that lights up, clear of the cell's own lines. */
function _getLitRoom({ x, width, top, bottom }: Readonly<Room>): Room {
  return {
    x: x + LIT_INSET,
    width: width - 2 * LIT_INSET,
    top: top + LIT_INSET,
    bottom: bottom - LIT_INSET,
  };
}

/** The cell of one section and one field. It is empty until its value comes. */
export function RowCell({ frame, ...props }: Readonly<Props>): ReactNode {
  const { input, layout, accent, blockIndex, fieldIndex } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { left, nameWidth, columnWidth } = layout.table;
  const { top, bottom } = layout.rows[blockIndex];
  const { id } = input.fields[fieldIndex];
  const state = getCellState({
    ...{ frame, motion, blockIndex, fieldIndex },
    numBlocks: input.blocks.length,
    numFields: input.fields.length,
    isTraveling: layout.isTraveling,
  });
  const key = `${input.blocks[blockIndex].id}:${id}`;
  const card = {
    x: left + nameWidth + fieldIndex * columnWidth,
    width: columnWidth,
    ...{ top, bottom },
  };
  return (
    <>
      <TableCard
        data-output-cell={key}
        tone="surface"
        {...{ ...card, accent }}
      />
      {state.isLit ? (
        <LitBox
          data-lit-cell={key}
          room={_getLitRoom(card)}
          {...{ blockIndex, accent }}
        />
      ) : undefined}
      {state.opacity > 0 ? (
        <CellValue {...props} opacity={state.opacity} />
      ) : undefined}
    </>
  );
}

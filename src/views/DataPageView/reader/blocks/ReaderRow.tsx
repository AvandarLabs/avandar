import cx from "clsx";
import { EmptySpots } from "$/models/DataPage/reader/EmptySpots/EmptySpots";
import { getNumberPlaces } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces";
import rowClasses from "../../blocks/RowBlock.module.css";
import classes from "../Reader.module.css";
import { getReaderBlockProps } from "./getReaderBlockProps";
import { ReaderBlocks } from "./ReaderBlocks";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { CSSProperties, ReactNode } from "react";

type Props = { row: DataPageDocument.RowBlock; isOnPage?: boolean };

function _isBlankLine(block: DataPageDocument.Block): boolean {
  return (
    (block.type === "list" && EmptySpots.isBlankList(block.list)) ||
    ((block.type === "paragraph" ||
      block.type === "heading" ||
      (block.type === "quote" && !block.cite?.trim())) &&
      EmptySpots.isBlankLine(block.content))
  );
}

type RowColumn = DataPageDocument.RowBlock["columns"][number] & {
  isBlank: boolean;
};

function _getRowNumberPlaces(
  columns: readonly RowColumn[],
): ReturnType<typeof getNumberPlaces> {
  return getNumberPlaces(
    columns
      .filter(({ isBlank }) => {
        // Blank columns keep their width until the row stacks.
        return !isBlank;
      })
      .flatMap(({ blocks }) => {
        return blocks.flatMap((block) => {
          return block.type === "unknown"
            ? []
            : [
                {
                  id: block.id,
                  isNumber: block.type === "gadget" && block.kind === "number",
                },
              ];
        });
      }),
  );
}

/** Draws the columns of a row and places their numbers for a narrow page. */
export function ReaderRow({ row, isOnPage }: Readonly<Props>): ReactNode {
  const columns = row.columns.map((column) => {
    return { ...column, isBlank: column.blocks.every(_isBlankLine) };
  });
  const numberPlaces = _getRowNumberPlaces(columns);
  return (
    <div
      {...getReaderBlockProps({
        block: row,
        isOnPage,
        className: cx(rowClasses.rowBlock, classes.row),
      })}
      data-page-row=""
    >
      {columns.map(({ id, width, blocks, isBlank }) => {
        return (
          <div
            key={id}
            className={cx(rowClasses.rowBlockColumn, classes.column)}
            style={{ "--column-width": width } as CSSProperties}
            data-tile-id={id}
            data-blank={isBlank ? "" : undefined}
          >
            <div className={cx(rowClasses.rowBlockStack, classes.columnStack)}>
              <ReaderBlocks blocks={blocks} numberPlaces={numberPlaces} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

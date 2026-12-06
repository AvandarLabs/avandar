import { prop } from "@avandar/utils";
import { CacheLiteral } from "./CacheLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  columnId: string;
  rowIndex: number;
  columnIndex?: number;
  gridStroke?: number;
  table?: TextFitContainer;
  x: number;
  y: number;
};
const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});
/** Exact raw cells wrap once at eight whole graphemes without adding data. */
export function CacheCell(props: Readonly<Props>): ReactNode {
  const { value, columnId, rowIndex, columnIndex, table, x, y } = props;
  const segments = Array.from(GRAPHEMES.segment(value), prop("segment"));
  const lines = [
    segments.slice(0, 8).join(""),
    ...(segments.length > 8 ? [segments.slice(8).join("")] : []),
  ];
  const bounds = _getCellBounds(props);
  const column = columnIndex ?? columnId;
  return (
    <g
      data-cache-cell={columnId}
      data-row-index={rowIndex}
      data-raw-cell={value}
      aria-label={value}
    >
      {lines.map((line, index) => {
        const fit = {
          slotId: `columns.${column}.cells.${rowIndex}.${index}`,
          fieldPath: ["columns", column, "cells", rowIndex],
          bounds,
          container: table,
        };
        return (
          // prettier-ignore
          // The literal cell has fixed first-eight-grapheme and
          // remainder line slots. Duplicate text has no
          // independent identity.
          // react-doctor-disable-next-line no-array-index-as-key
          <CacheLiteral
            fit={fit}
            key={index}
            value={line}
            x={x}
            y={y + index * 17}
          />
        );
      })}
    </g>
  );
}

function _getCellBounds({
  x,
  y,
  gridStroke,
}: Readonly<Pick<Props, "x" | "y" | "gridStroke">>) {
  if (gridStroke === undefined) {
    return undefined;
  }
  return {
    x: x - 10 + gridStroke,
    y: y - 17 + gridStroke,
    width: 168 - 2 * gridStroke,
    height: 44 - 2 * gridStroke,
  };
}

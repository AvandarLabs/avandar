import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { CacheCellLine } from "./CacheCellLine";
import { splitCacheCellLines } from "./QueryColumnCacheGrowthTextGeometry";
import type { ReactNode } from "react";

type Props = {
  value: string;
  columnId: string;
  columnIndex?: number;
  rowIndex: number;
  x: number;
  y: number;
};
/** Exact raw cells wrap once at eight whole graphemes without adding data. */
export function CacheCell({
  value,
  columnId,
  columnIndex,
  rowIndex,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const lines = splitCacheCellLines(value);
  return (
    <g
      data-cache-cell={columnId}
      data-row-index={rowIndex}
      data-raw-cell={value}
      aria-label={value}
    >
      {lines.map((line, index) => {
        const lineY = y + index * 17;
        if (columnIndex === undefined) {
          return (
            // prettier-ignore
            // Standalone unit tests render CacheCell directly without a table
            // column context.
            // react-doctor-disable-next-line no-array-index-as-key
            <LiteralDataText key={index} value={line} x={x} y={lineY} />
          );
        }
        const slotId = `columns.${columnIndex}.cells.${rowIndex}.${index}`;
        return (
          <CacheCellLine
            // The literal cell has fixed first-eight-grapheme and
            // remainder line slots. Duplicate text has no
            // independent identity.
            // react-doctor-disable-next-line no-array-index-as-key
            key={index}
            slotId={slotId}
            line={line}
            x={x}
            y={lineY}
          />
        );
      })}
    </g>
  );
}

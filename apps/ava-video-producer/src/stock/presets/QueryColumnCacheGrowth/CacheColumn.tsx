import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheCell } from "./CacheCell";
import { CacheColumnLabel } from "./CacheColumnLabel";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  column: Input["columns"][number];
  index: number;
  columnIndex: number;
  table: TextFitContainer;
  rowCount: number;
  isAdded: boolean;
  accent: string;
};

/** One complete column: its heading and every row's own value. */
export function CacheColumn(props: Readonly<Props>): ReactNode {
  const { column, index, columnIndex, table } = props;
  const { rowCount, isAdded, accent } = props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = scales.stroke(style.gridStrokeWidth);
  const gridStroke = strokeWidth / 2;
  return (
    <g data-cache-column={column.id}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${60 + index * 168} 260 V${334 + rowCount * 44}`,
        }}
        profile={sketch.shape}
        stroke={isAdded ? accent : color.line}
        strokeWidth={strokeWidth}
      />
      <CacheColumnLabel
        text={column.label}
        {...{ index, columnIndex, gridStroke, table }}
      />
      {column.cells.map((value, rowIndex) => {
        return (
          <CacheCell
            key={rowIndex}
            value={value}
            columnId={column.id}
            columnIndex={columnIndex}
            gridStroke={gridStroke}
            table={table}
            rowIndex={rowIndex}
            x={70 + index * 168}
            y={351 + rowIndex * 44}
          />
        );
      })}
    </g>
  );
}

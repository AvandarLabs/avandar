import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheCell } from "./CacheCell";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  column: Input["columns"][number];
  index: number;
  columnIndex: number;
  rowCount: number;
  isAdded: boolean;
  growth: number;
  accent: string;
};
/** Each complete column carries all of its original row-indexed cell values. */
export function CacheColumn(props: Readonly<Props>): ReactNode {
  const { column, index, columnIndex, rowCount, isAdded, growth, accent } =
    props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const gridStroke = scales.stroke(style.gridStrokeWidth) / 2;
  return (
    <g data-cache-column={column.id} opacity={isAdded ? growth : 1}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${60 + index * 168} 260 V${334 + rowCount * 44}`,
        }}
        profile={sketch.shape}
        stroke={isAdded ? accent : color.line}
        strokeWidth={scales.stroke(style.gridStrokeWidth)}
      />
      <LabelSlots
        fits={_getColumnHeaderFits(index, columnIndex, gridStroke)}
        labels={[[column.label, 70 + index * 168, 280, 148, 14, 4]]}
      />
      {column.cells.map((value, rowIndex) => {
        return (
          <CacheCell
            key={rowIndex}
            value={value}
            columnId={column.id}
            columnIndex={columnIndex}
            gridStroke={gridStroke}
            rowIndex={rowIndex}
            x={70 + index * 168}
            y={351 + rowIndex * 44}
          />
        );
      })}
    </g>
  );
}

function _getColumnHeaderFits(
  index: number,
  columnIndex: number,
  gridStroke: number,
) {
  // Column labels hold still while the table widens beneath them.
  const labelBounds = {
    x: 60 + index * 168 + gridStroke,
    y: 260 + gridStroke,
    width: 168 - 2 * gridStroke,
    height: 74 - 2 * gridStroke,
  };
  return [
    {
      slotId: `columns.${columnIndex}.label`,
      fieldPath: ["columns", columnIndex, "label"],
      bounds: labelBounds,
    },
  ];
}

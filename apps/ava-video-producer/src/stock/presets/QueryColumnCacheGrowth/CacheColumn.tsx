import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CacheCell } from "./CacheCell";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  column: Input["columns"][number];
  index: number;
  rowCount: number;
  isAdded: boolean;
  growth: number;
  accent: string;
};
/** Each complete column carries all of its original row-indexed cell values. */
export function CacheColumn(props: Readonly<Props>): ReactNode {
  const { column, index, rowCount, isAdded, growth, accent } = props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const labelSlot = useStockWrappedTextSlot(`columns.${index}.label`);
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
        labels={[[column.label, 70 + index * 168, 280, 148, 14, 4]]}
        slotContexts={[labelSlot]}
      />
      {column.cells.map((value, rowIndex) => {
        return (
          <CacheCell
            // react-doctor-disable-next-line no-array-index-as-key
            key={rowIndex}
            value={value}
            columnId={column.id}
            columnIndex={index}
            rowIndex={rowIndex}
            x={70 + index * 168}
            y={351 + rowIndex * 44}
          />
        );
      })}
    </g>
  );
}

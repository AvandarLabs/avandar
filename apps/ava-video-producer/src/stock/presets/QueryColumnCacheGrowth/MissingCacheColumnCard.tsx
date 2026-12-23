import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  column: Input["columns"][number];
  index: number;
  columnIndex: number;
};

function _getMissingColumnFits({
  index,
  columnIndex,
  stroke,
}: Readonly<{ index: number; columnIndex: number; stroke: number }>) {
  const container = {
    left: 60 + index * 168,
    top: 191,
    width: 158,
    height: 60,
    radius: 0,
    stroke: stroke,
  };
  return [
    {
      slotId: `missingColumns.${columnIndex}.label`,
      fieldPath: ["columns", columnIndex, "label"],
      container,
    },
  ];
}

/** Paints a missing-column label in its outlined request card. */
export function MissingCacheColumnCard({
  column,
  index,
  columnIndex,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-missing-column={column.id}>
      <StockRect
        x={60 + index * 168}
        y={191}
        width={158}
        height={60}
        fill="none"
        stroke={color.highlight}
        strokeDasharray={style.missingDash.join(" ")}
        strokeWidth={scales.stroke(style.missingStrokeWidth)}
      />
      <LabelSlots
        fits={_getMissingColumnFits({
          index,
          columnIndex,
          stroke: scales.stroke(style.missingStrokeWidth) / 2,
        })}
        labels={[[column.label, 70 + index * 168, 210, 138, 14, 3]]}
      />
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${198 + index * 168} 238 h10 m-5 -5 v10`,
        }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={scales.stroke(style.missingStrokeWidth)}
      />
    </g>
  );
}

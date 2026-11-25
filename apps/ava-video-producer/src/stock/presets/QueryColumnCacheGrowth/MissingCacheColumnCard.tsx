import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  id: string;
  label: string;
  index: number;
};

/** Renders one missing-column dashed box, checked label, and plus mark. */
export function MissingCacheColumnCard({
  id,
  label,
  index,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const labelSlot = useStockWrappedTextSlot(`missingColumns.${index}.label`);
  return (
    <g data-missing-column={id}>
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
        labels={[[label, 70 + index * 168, 210, 138, 14, 3]]}
        slotContexts={[labelSlot]}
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

import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { translateWrappedPushdownSlot } from "../PredicatePushdownBoundaryTextGeometry";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = Readonly<{
  x: number;
  input: Input;
  accent: string;
}>;
function usePredicateBadgeSlots(
  x: number,
): [
  ReturnType<typeof translateWrappedPushdownSlot>,
  ReturnType<typeof translateWrappedPushdownSlot>,
  ReturnType<typeof translateWrappedPushdownSlot>,
] {
  return [
    translateWrappedPushdownSlot(
      useStockWrappedTextSlot("predicate.label"),
      x,
      109,
    ),
    translateWrappedPushdownSlot(
      useStockWrappedTextSlot("predicate.expression"),
      x,
      139,
    ),
    translateWrappedPushdownSlot(
      useStockWrappedTextSlot("predicate.unit"),
      x + 174,
      139,
    ),
  ];
}

/** The predicate's outlined badge: its metric, comparison, and unit. */
export function PredicateBadge({ x, input, accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "PredicatePushdownBoundary",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const slotContexts = usePredicateBadgeSlots(x);
  const expression = `${input.predicate.operator} ${input.predicate.threshold}`;
  return (
    <>
      <StockRect
        x={x - 8}
        y={92}
        width={364}
        height={82}
        rx={scales.corner(style.predicateRadius)}
        fill={color.elevated}
        stroke={accent}
        strokeWidth={scales.stroke(style.predicateStrokeWidth)}
      />
      <LabelSlots
        labels={[
          [input.metric.label, x, 109, 346, 12, 2],
          [expression, x, 139, 160, 12, 3],
          [input.metric.unit, x + 174, 139, 172, 12, 3],
        ]}
        slotContexts={slotContexts}
      />
    </>
  );
}

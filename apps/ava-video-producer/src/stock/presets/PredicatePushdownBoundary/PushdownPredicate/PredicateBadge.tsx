import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = Readonly<{
  x: number;
  input: Input;
  accent: string;
}>;
/** The predicate's outlined badge: its metric, comparison, and unit. */
export function PredicateBadge({ x, input, accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "PredicatePushdownBoundary",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const container = {
    left: x - 8,
    top: 92,
    width: 364,
    height: 82,
    radius: scales.corner(style.predicateRadius),
    stroke: scales.stroke(style.predicateStrokeWidth) / 2,
  };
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
        fits={_getBadgeFits(container)}
        labels={[
          [input.metric.label, x, 109, 346, 12, 2],
          [
            `${input.predicate.operator} ${input.predicate.threshold}`,
            x,
            139,
            160,
            12,
            3,
          ],
          [input.metric.unit, x + 174, 139, 172, 12, 3],
        ]}
      />
    </>
  );
}

function _getBadgeFits(container: TextFitContainer) {
  return [
    { slotId: "metric.label", fieldPath: ["metric", "label"], container },
    {
      slotId: "predicate.comparison",
      fieldPath: ["predicate", "threshold"],
      container,
    },
    { slotId: "metric.unit", fieldPath: ["metric", "unit"], container },
  ];
}

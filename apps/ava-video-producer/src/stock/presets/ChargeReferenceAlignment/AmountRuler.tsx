import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { getComparisonFromInput } from "./getComparisonFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  total: number;
  index: number;
  comparison: ReturnType<typeof getComparisonFromInput>;
  progress: number;
  width: number;
  precision: number;
  accent: string;
};
/**
 * Matched rulers stack on one shared scale with labels to their left;
 * unmatched ones sit side by side with labels below.
 */
function _getRulerPlacement({
  comparison,
  index,
}: Readonly<{ comparison: Props["comparison"]; index: number }>) {
  const x = comparison.isMatched ? 290 : 290 + index * 320;
  const y = comparison.isMatched ? 425 + index * 39 : 425;
  return {
    x,
    y,
    labelX: comparison.isMatched ? 60 : x,
    labelY: comparison.isMatched ? y + 5 : y + 44,
  };
}

function _getAmountLabelFits(
  index: number,
): Parameters<typeof LabelSlots>[0]["fits"] {
  return [
    {
      slotId: index === 0 ? "invoice.amount" : "reference.amount",
      fieldPath: [index === 0 ? "invoice" : "reference", "unitPriceMinor"],
    },
  ];
}

/** A monetary total uses exact minor units and a common eligible ruler. */
export function AmountRuler({
  input,
  total,
  index,
  comparison,
  progress,
  width,
  precision,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y, labelX, labelY } = _getRulerPlacement({ comparison, index });
  const amountLabel = (total / input.money.minorUnitsPerUnit).toFixed(
    precision,
  );
  const visibleProgress = comparison.isMatched ? progress : 1;
  const barWidth = (total / comparison.domain) * width * visibleProgress;
  return (
    <g data-total-minor={total} data-currency-scale={comparison.domain}>
      <SketchedShape
        shape={{ kind: "path", d: `M${x} ${y - 9} v28 h${width}` }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
      />
      <rect
        data-amount-ruler={index}
        x={x}
        y={y}
        height={8}
        width={barWidth}
        fill={index === 0 ? accent : tokens.color.accentAlt}
        fillOpacity={input.focus === "amounts" ? 1 : atomic.opacity["70"]}
      />
      <LabelSlots
        labels={[[amountLabel, labelX, labelY, 200, 14, 1]]}
        fits={_getAmountLabelFits(index)}
      />
    </g>
  );
}

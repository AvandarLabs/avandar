import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChargeCheckedLabel } from "./ChargeCheckedLabel";
import { getChargeRulerPlacement } from "./ChargeReferenceAlignmentTextGeometry";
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
  accent: string;
};

/** A monetary total uses exact minor units and a common eligible ruler. */
export function AmountRuler({
  input,
  total,
  index,
  comparison,
  progress,
  width,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y } = getChargeRulerPlacement(comparison.isMatched, index);
  return (
    <g
      key={index}
      data-total-minor={total}
      data-currency-scale={comparison.domain}
    >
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
        width={
          (total / comparison.domain) *
          width *
          (comparison.isMatched ? progress : 1)
        }
        fill={index === 0 ? accent : tokens.color.accentAlt}
        fillOpacity={input.focus === "amounts" ? 1 : atomic.opacity["70"]}
      />
      <g>
        <ChargeCheckedLabel slotId={`rulers.${index}.amount`} />
      </g>
    </g>
  );
}

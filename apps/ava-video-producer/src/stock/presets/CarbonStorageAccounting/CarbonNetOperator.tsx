import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  operator: "=" | "−";
  bounds: StockTextRectangle;
};

/** Paints an arithmetic sign inside the net accounting bracket. */
export function CarbonNetOperator({
  tokens,
  operator,
  bounds,
}: Readonly<Props>): ReactNode {
  const isSubtraction = operator === "−";
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{
        slotId: isSubtraction ? "net.subtractionMark" : "net.equalsMark",
        fieldPath: [isSubtraction ? "operatingEmissions" : "capture"],
        bounds,
      }}
    >
      <text
        x={isSubtraction ? 658 : 793}
        y={515}
        fill={tokens.color.text}
        fontFamily={tokens.text.graphic.secondary.fontFamily}
        fontWeight={tokens.text.graphic.secondary.fontWeight}
        fontSize={tokens.text.graphic.secondary.fontSize}
      >
        {operator}
      </text>
    </MeasuredSvgText>
  );
}

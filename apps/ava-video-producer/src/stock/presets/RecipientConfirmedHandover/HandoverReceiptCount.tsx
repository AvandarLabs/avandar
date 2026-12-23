import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  index: number;
  received: number;
  selectedUnits: number;
  container: TextFitContainer;
  accent: string;
};

/** Checks every count a receipt can show as selected goods arrive. */
export function HandoverReceiptCount(props: Readonly<Props>): ReactNode {
  const { index, received, selectedUnits, container, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="secondary"
      fit={{
        slotId: `receipt.rows.${index}.received`,
        fieldPath: ["contents", index, "selectedUnits"],
        container,
        envelopeTexts: Array.from({ length: selectedUnits + 1 }, (_, count) => {
          return String(count);
        }),
      }}
    >
      <text
        x={908}
        y={224 + index * 80}
        textAnchor="end"
        fontSize={tokens.text.graphic.secondary.fontSize}
        fontFamily={tokens.text.graphic.secondary.fontFamily}
        fontWeight={tokens.text.graphic.secondary.fontWeight}
        fill={accent}
      >
        {received}
      </text>
    </MeasuredSvgText>
  );
}

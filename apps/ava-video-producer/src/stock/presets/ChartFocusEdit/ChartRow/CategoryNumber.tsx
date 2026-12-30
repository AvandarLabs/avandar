import { getLetterSpacingFromTypeStyle } from "../../../graphics-common/getLetterSpacingFromTypeStyle";
import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIGURE_HEIGHT } from "../getChartLayoutFromInput";
import type { Input } from "../ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  /** The left edge of the number. */
  x: number;
  /** The middle of its bar. */
  centerY: number;
  size: number;
};

/** A category's value as it was authored, level with its bar. */
export function CategoryNumber({
  category,
  index,
  x,
  centerY,
  size,
}: Readonly<Props>): ReactNode {
  const { value } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const letterSpacing = getLetterSpacingFromTypeStyle({
    style: value,
    fontSize: size,
  });
  return (
    <MeasuredSvgText
      role="value"
      fit={{
        slotId: `categories.${index}.value`,
        fieldPath: ["categories", index, "value"],
      }}
      nativePresentation={{ letterSpacing }}
    >
      <text
        data-value-label={category.id}
        x={x}
        y={centerY + (FIGURE_HEIGHT * size) / 2}
        fill={value.color}
        fontSize={size}
        fontFamily={value.fontFamily}
        fontWeight={value.fontWeight}
        letterSpacing={letterSpacing}
        textAnchor="start"
      >
        {category.value}
      </text>
    </MeasuredSvgText>
  );
}

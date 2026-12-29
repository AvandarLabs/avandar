import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  /** The place of the case in the list. Its number is the one after it. */
  index: number;
  /** Which of its marks the number stands in. */
  mark: "pin" | "unit" | "key";
  /** The box around the mark. The number stands in its middle. */
  bounds: StockTextRectangle;
  color: string;
};

/** The largest type in which two figures fit a pin and a block of twelve. */
const LARGEST_TYPE = 12.5;
/** From a baseline to the middle of figures, as a share of the type size. */
const FIGURE_MIDDLE = 0.36;

/** The number of a case, the same on the map, in the chart and in the list. */
export function CaseNumber({
  index,
  mark,
  bounds,
  color,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const fontSize = Math.min(themeSize, LARGEST_TYPE);
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        slotId: `cases.${index}.${mark}`,
        fieldPath: ["cases", index],
        bounds,
      }}
    >
      <text
        x={bounds.x + bounds.width / 2}
        y={bounds.y + bounds.height / 2 + FIGURE_MIDDLE * fontSize}
        fontFamily={data.fontFamily}
        fontWeight={data.fontWeight}
        fontSize={fontSize}
        fill={color}
        textAnchor="middle"
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}

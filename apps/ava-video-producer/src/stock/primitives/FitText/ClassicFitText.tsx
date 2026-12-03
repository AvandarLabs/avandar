import { getLetterSpacingFromTypeStyle } from "../../graphics-common/getLetterSpacingFromTypeStyle";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  fitted: StockTextLayout & { profile: "classic" };
  color: string;
};

/** Paints classic fitted labels with their frozen SVG structure and spacing. */
export function ClassicFitText({ fitted, color }: Readonly<Props>): ReactNode {
  const { slot, lines } = fitted;
  const { x, y, fontSize, text, normalizeWhitespace, anchor = "start" } = slot;
  const data = slot.role;
  const lineHeight = data.lineHeight ?? 1.3;
  return (
    <text
      aria-label={normalizeWhitespace ? text : undefined}
      x={x}
      y={y}
      fill={color}
      fontSize={fontSize}
      fontWeight={data.fontWeight}
      fontFamily={data.fontFamily}
      letterSpacing={getLetterSpacingFromTypeStyle({ style: data, fontSize })}
      textAnchor={anchor}
    >
      {lines.map((line, index) => {
        return (
          <tspan key={index} x={x} dy={index ? fontSize * lineHeight : 0}>
            {line}
          </tspan>
        );
      })}
    </text>
  );
}

import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARK_PLACE } from "./conflictLayout.constants";
import type { ReactNode } from "react";

/** The letters of `QuestionMark`, at the theme's own size. */
export function QuestionMarkText({
  opacity,
}: Readonly<{ opacity: number }>): ReactNode {
  const mark = GraphicThemeHooks.useGraphicTokens().text.graphic.mark;
  return (
    <MeasuredSvgText
      role="mark"
      fit={{
        slotId: "mark",
        fieldPath: ["mark"],
        bounds: STOCK_TEXT_CANVAS,
        classicValidation: { policy: "target", text: "" },
      }}
    >
      <text
        {...MARK_PLACE}
        fill={mark.color}
        fontSize={mark.fontSize}
        fontFamily={mark.fontFamily}
        fontWeight={mark.fontWeight}
        textAnchor="middle"
        opacity={opacity}
        aria-hidden="true"
      >
        ?
      </text>
    </MeasuredSvgText>
  );
}

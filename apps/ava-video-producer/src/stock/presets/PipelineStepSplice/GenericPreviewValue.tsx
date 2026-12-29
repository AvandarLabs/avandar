import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPreviewDisplayFromValue } from "./getPreviewDisplayFromValue";
import { PREVIEW_VALUE_X } from "./SplicePreview/SplicePreview.constants";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  y: number;
  color: string;
  fitted: Extract<StockTextLayout, { profile: "generic" }>;
};

/** For every character of the value, whether a mark is painted for it. */
function _getMarkedPlaces(value: string): boolean[] {
  return getPreviewDisplayFromValue(value).flatMap(({ text, isMark }) => {
    return Array.from({ length: text.length }, () => {
      return isMark;
    });
  });
}

/** The value in a font whose glyphs each have a measured place. */
export function GenericPreviewValue({
  value,
  y,
  color,
  fitted,
}: Readonly<Props>): ReactNode {
  const { textMuted } = GraphicThemeHooks.useGraphicTokens().color;
  const { attributes, spans } = getTextPresentationFromRun({
    style: fitted.style,
    run: fitted.layout.lines[0]?.run,
  });
  const markedPlaces = _getMarkedPlaces(value);
  return (
    <text
      style={attributes}
      aria-label={value}
      data-literal-value={value}
      data-text-slot={fitted.slot.slotId}
      xmlSpace="preserve"
      fill={color}
    >
      {spans.map((span) => {
        return (
          <tspan
            key={`${span.start}:${span.end}:${span.x}`}
            x={PREVIEW_VALUE_X + span.x}
            y={y + span.y}
            fontFamily={span.fontFamily}
            fontWeight={span.fontWeight}
            letterSpacing={span.letterSpacing}
            fill={markedPlaces[span.start] ? textMuted : undefined}
          >
            {span.text}
          </tspan>
        );
      })}
    </text>
  );
}

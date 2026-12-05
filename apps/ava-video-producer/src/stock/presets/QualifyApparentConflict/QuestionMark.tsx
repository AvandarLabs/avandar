import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** Fades the decorative question mark as the authored qualifier appears. */
export function QuestionMark({
  opacity,
}: Readonly<{ opacity: number }>): ReactNode {
  const mark = GraphicThemeHooks.useGraphicTokens().text.graphic.mark;
  const text = (
    <MeasuredSvgText
      role="mark"
      fit={{ slotId: "mark", fieldPath: ["mark"], bounds: STOCK_TEXT_CANVAS }}
    >
      <text
        x={480}
        y={270}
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
  // Apply the native effects to a parent of the curated SVG text.
  return VIDEO_FONT_REGISTRY[mark.fontId].source === "curated" ? (
    <g opacity={opacity} aria-hidden="true">
      {text}
    </g>
  ) : (
    text
  );
}

import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { MeasuredSvgTextFit } from "../../graphics-common/MeasuredSvgText";
import type { RowTextPlacement } from "./CellNormalizationShared/CellNormalizationShared.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  fit: MeasuredSvgTextFit;
  offset: RowTextPlacement["offset"];
  x: number;
  y: number;
  showWhitespace: boolean;
  color?: string;
  opacity?: number;
  letterSpacing?: number;
};
function _valuePresentation({
  value,
  showWhitespace,
}: {
  value: string;
  showWhitespace: boolean;
}): string {
  return showWhitespace
    ? value.replace(/[ \t\n\r]/g, (character) => {
        return (
          { " ": "·", "\t": "⇥", "\n": "↵", "\r": "␍" }[character] ?? character
        );
      })
    : value;
}
function _getLiteralFit({
  fit,
  hasRoughBox,
}: Readonly<{
  fit: MeasuredSvgTextFit;
  hasRoughBox: boolean;
}>): MeasuredSvgTextFit {
  return {
    ...fit,
    unsupportedGeometry: hasRoughBox ? "rough-box" : fit.unsupportedGeometry,
    classicValidation: { policy: "unbounded", allowParagraphs: true },
  };
}

/**
 * Whitespace substitution is presentation-only. Aria retains the exact data.
 */
export function CellLiteralValue({
  value,
  fit,
  offset,
  x,
  y,
  showWhitespace,
  color,
  opacity = 1,
  letterSpacing = 0,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <MeasuredSvgText
      role="value"
      fit={_getLiteralFit({
        fit,
        hasRoughBox: Boolean(tokens.sketch.box.roughness),
      })}
      offset={offset}
      nativePresentation={{
        "aria-label": value,
        xmlSpace: "preserve",
        opacity,
        letterSpacing,
      }}
    >
      <text
        aria-label={value}
        x={x}
        y={y}
        fontSize={tokens.text.graphic.value.fontSize}
        fontFamily={tokens.text.graphic.value.fontFamily}
        fontWeight={tokens.text.graphic.value.fontWeight}
        xmlSpace="preserve"
        fill={color ?? tokens.text.graphic.value.color}
        opacity={opacity}
        letterSpacing={letterSpacing}
      >
        {_valuePresentation({ value, showWhitespace })}
      </text>
    </MeasuredSvgText>
  );
}

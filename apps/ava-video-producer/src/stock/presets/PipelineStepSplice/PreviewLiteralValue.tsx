import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  isOutput: boolean;
  y: number;
  color: string;
  container: TextFitContainer;
};

/** Measures preview data while preserving its raw SVG copy. */
export function PreviewLiteralValue({
  value,
  isOutput,
  y,
  color,
  container,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const valueStyle = tokens.text.graphic.value;
  const field = isOutput ? "outputValue" : "inputValue";
  return (
    <MeasuredSvgText
      role="value"
      fit={{
        slotId: `preview.${field}`,
        fieldPath: ["preview", field],
        container,
        unsupportedGeometry: tokens.sketch.box.roughness
          ? "rough-box"
          : undefined,
        classicValidation: { policy: "unbounded", allowParagraphs: true },
      }}
      nativePresentation={{ "aria-label": value, xmlSpace: "preserve" }}
    >
      <text
        data-preview-input={isOutput ? undefined : value}
        data-preview-output={isOutput ? value : undefined}
        aria-label={value}
        x={88}
        y={y}
        fontFamily={valueStyle.fontFamily}
        fontWeight={valueStyle.fontWeight}
        fontSize={valueStyle.fontSize}
        xmlSpace="preserve"
        fill={color}
      >
        {value}
      </text>
    </MeasuredSvgText>
  );
}

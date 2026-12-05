import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PreviewLiteralValue } from "./PreviewLiteralValue";
import { PREVIEW_PANEL } from "./SplicePreview/splicePreviewPanel";
import type { ReactNode } from "react";

type Props = {
  label: string;
  value: string;
  isOutput: boolean;
  accent: string;
};
/** One literal value occupies a single bounded whitespace-preserving lane. */
export function PreviewValue({
  label,
  value,
  isOutput,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { corner, ...panel } = PREVIEW_PANEL;
  const container = { ...panel, radius: scales.corner(corner), stroke: 0.5 };
  const y = isOutput ? 516 : 441;
  const field = isOutput ? "outputLabel" : "inputLabel";
  const valueStyle = tokens.text.graphic.value;
  const color = isOutput ? accent : valueStyle.color;
  return (
    <g>
      <FitText
        text={label}
        fit={{
          slotId: `preview.${field}`,
          fieldPath: ["preview", field],
          container,
        }}
        x={88}
        y={y}
        width={784}
        fontSize={14}
        maxLines={1}
        breakLongWords
        normalizeWhitespace
        color={isOutput ? accent : tokens.color.textMuted}
      />
      <PreviewLiteralValue
        {...{ value, isOutput, color, container }}
        y={y + 27}
      />
    </g>
  );
}

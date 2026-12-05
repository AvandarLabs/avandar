import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PreviewLiteralValue } from "./PreviewLiteralValue";
import { PREVIEW_PANEL } from "./SplicePreview/SplicePreview.constants";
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
  /**
   * The fixed preview lanes fade in before the unfolding backdrop reaches
   * them. They use the settled, stroke-inset panel throughout this reveal.
   * A label that travels with its box uses the box at its painted pose.
   */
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
          unsupportedGeometry: tokens.sketch.box.roughness
            ? "rough-box"
            : undefined,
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

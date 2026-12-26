import { Motion } from "../../../../motion";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { PreviewValue } from "../PreviewValue";
import { PREVIEW_PANEL } from "./SplicePreview.constants";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../PipelineStepSplice.schema";
import type { ReactNode } from "react";

type ParentProps = {
  preview: Input["preview"];
  frame: number;
  accent: string;
};

type Props = {
  preview: Readonly<ParentProps>["preview"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  unfolding: number;
};

/** Renders the unfolding preview panel in authored paint order. */
export function UnfoldingPreviewPanel(options: Readonly<Props>): ReactNode {
  return (
    <>
      <StockRect
        x={PREVIEW_PANEL.left}
        y={PREVIEW_PANEL.top}
        width={PREVIEW_PANEL.width}
        height={Motion.mix({
          t: options.unfolding,
          from: 12,
          to: PREVIEW_PANEL.height,
        })}
        rx={options.scales.corner(PREVIEW_PANEL.corner)}
        fill={options.tokens.color.surface}
        stroke={options.tokens.color.line}
      />
      <PreviewValue
        label={options.preview.inputLabel}
        value={options.preview.inputValue}
        isOutput={false}
        accent={options.accent}
      />
      <SketchedShape
        shape={{ kind: "path", d: "M88 488H872" }}
        profile={options.tokens.sketch.shape}
        stroke={options.tokens.color.line}
      />
    </>
  );
}

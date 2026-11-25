import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPipelineStepSpliceTextSlots } from "./getPipelineStepSpliceTextSlots/getPipelineStepSpliceTextSlots";
import { PipelineStrip } from "./PipelineStrip/PipelineStrip";
import { SpliceHeadings } from "./SpliceHeadings";
import { SplicePreview } from "./SplicePreview/SplicePreview";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PipelineStepSplice.schema";
import type { ReactNode } from "react";

/** Complete splice props. The shared renderer owns the loop envelope. */
export type Props = GraphicProps & { input: Input };

/** Fit a single authored operation into the requested middle gap. */
export function PipelineStepSplice({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getPipelineStepSpliceTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <SpliceHeadings input={input} frame={frame} />
        <PipelineStrip input={input} frame={frame} accent={accent} />
        {input.showPreview ? (
          <SplicePreview
            preview={input.preview}
            frame={frame}
            accent={accent}
          />
        ) : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}

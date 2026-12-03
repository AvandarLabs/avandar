import { StockRect } from "../../primitives/StockRect";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RESULT_CUE } from "./getEvidenceFromFrame";
import { getPdfGridTextSlots } from "./getPdfGridTextSlots/getPdfGridTextSlots";
import { GridEvidence } from "./GridEvidence";
import { GridSceneHeadings } from "./GridSceneHeadings/GridSceneHeadings";
import { GridSourceLinks } from "./GridSourceLinks";
import { ReconstructionGrid } from "./ReconstructionGrid/ReconstructionGrid";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PdfGridReconstruction.schema";
import type { ReactNode } from "react";
/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };
/**
 * Page evidence registers literal cells before their adjacent reconstruction.
 */
export function PdfGridReconstruction(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getPdfGridTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <GridSceneHeadings input={input} />
        <StockRect
          data-source-page="true"
          x={40}
          y={192}
          width={424}
          height={372}
          rx={scales.corner(tokens.corner.chip)}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
        />
        <GridSourceLinks input={input} frame={frame} accent={accent} />
        <GridEvidence input={input} frame={frame} accent={accent} />
        <ReconstructionGrid
          input={input}
          frame={frame}
          accent={accent}
          isResult={false}
        />
        {frame >= RESULT_CUE ? (
          <ReconstructionGrid
            input={input}
            frame={frame}
            accent={accent}
            isResult
          />
        ) : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}

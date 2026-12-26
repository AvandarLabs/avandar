import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GridEvidence } from "./GridEvidence/GridEvidence";
import { PAGE } from "./gridLayout.constants";
import { GridSceneHeadings } from "./GridSceneHeadings";
import { GridSourceLinks } from "./GridSourceLinks";
import { ReconstructionGrid } from "./ReconstructionGrid/ReconstructionGrid";
import { SetupFadeIn } from "./SetupFadeIn";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PdfGridReconstruction.schema";
import type { ReactNode } from "react";

/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };

/**
 * A page shows by its own lines, tags or gaps where its cells are. That
 * evidence is traced, and then the same words stand beside it as a table.
 */
export function PdfGridReconstruction({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const scene = { input, frame, accent };
  return (
    <g>
      <GridSceneHeadings {...{ input, frame }} />
      <SteadyRect
        data-source-page="true"
        {...PAGE}
        rx={scales.corner(corner.chip)}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <GridSourceLinks {...scene} />
      <GridEvidence {...scene} />
      <SetupFadeIn frame={frame}>
        <ReconstructionGrid {...scene} region="source" />
      </SetupFadeIn>
      <ReconstructionGrid {...scene} region="result" />
    </g>
  );
}

import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReportPagePaper } from "../reportPaperGeometry";
import type { ReactNode } from "react";

type Props = {
  sectionId: string;
  margins: number;
};
/** The paper growing its margins around the section. */
export function PagePaper({ sectionId, margins }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <StockRect
      data-page-paper={sectionId}
      {...getReportPagePaper(margins)}
      rx={scales.corner(tokens.corner.chip)}
      fill={tokens.color.surface}
      stroke={tokens.color.line}
    />
  );
}

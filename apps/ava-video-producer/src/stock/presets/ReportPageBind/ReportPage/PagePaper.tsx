import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLEARANCE, PAPER_INSET } from "../reportScene/reportScene.constants";
import type { ReportPagePose } from "../reportScene/getReportSceneFromLayout";
import type { ReactNode } from "react";

type Props = {
  id: string;
  pose: ReportPagePose;
  height: number;
  accent: string;
};
/** One page's sheet and the accent line that marks it as bound. */
export function PagePaper({
  id,
  pose,
  height,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  // The line stops above the strip a lip or the next page may cover.
  const lineBottom = height - PAPER_INSET.y * 2 - CLEARANCE - PAPER_INSET.y / 2;
  return (
    <>
      <StockRect
        data-page-paper={id}
        x={-PAPER_INSET.x}
        y={-PAPER_INSET.y}
        width={pose.paperWidth}
        height={height}
        rx={scales.corner(tokens.corner.chip)}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
      />
      <SketchedShape
        shape={{ kind: "path", d: `M0 ${CLEARANCE}V${lineBottom}` }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        opacity={pose.binding}
      />
    </>
  );
}

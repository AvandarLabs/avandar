import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReportPaper } from "../ReportPaper";
import { getPageRoomBottom } from "../reportScene/getPageRoomBottom";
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
  return (
    <>
      <ReportPaper
        marker={{ "data-page-paper": id }}
        box={{
          x: -PAPER_INSET.x,
          y: -PAPER_INSET.y,
          width: pose.paperWidth,
          height,
        }}
        radius={scales.corner(tokens.corner.chip)}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M0 ${CLEARANCE}V${getPageRoomBottom(height) - PAPER_INSET.y / 2}`,
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        opacity={pose.binding}
      />
    </>
  );
}

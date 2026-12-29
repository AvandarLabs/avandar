import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAPER_INSET, PAPER_WIDTH } from "../reportScene/reportScene.constants";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReactNode } from "react";

type Props = { layout: ReportLayout; opacity: number; accent: string };
/** The part of the lip's edge that lights as the last page touches it. */
export function ContactEdge({
  layout,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (opacity === 0) {
    return null;
  }
  const lastPage = layout.pages[layout.pages.length - 1];
  const left = lastPage.bound.x - PAPER_INSET.x;
  return (
    <g data-contact-edge="lit" opacity={opacity}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${layout.tray.lipTop}H${left + PAPER_WIDTH.bound}`,
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </g>
  );
}
